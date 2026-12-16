// 中文：生成保留章节关系、代码围栏和表格表头的分块正文。
import type { KnowledgeDocumentUnit } from './knowledgeDocumentStructureTypes';
import {
  type SourceSlice,
  characterCount,
  prefixForPath,
  splitSourceRange,
} from './knowledgeImportChunkText';

/** 中文：内容分块交给稳定清单创建器的最小接口。 */
export interface AddKnowledgeChunk {
  /** 中文：包含原始结构和来源范围的内容单元。 */
  unit: KnowledgeDocumentUnit;
  /** 中文：最终进入向量检索的正文文字。 */
  text: string;
  /** 中文：本页原文中与该分块对应的起始偏移。 */
  sourceStart: number;
  /** 中文：本页原文中与该分块对应的结束偏移。 */
  sourceEnd: number;
}

/** 中文：结构内容生成器依赖的纯数据及输出回调。 */
export interface KnowledgeImportChunkContentDependencies {
  /** 中文：当前页完整正文，用于范围切片和上下文恢复。 */
  pageText: string;
  /** 中文：冻结的最终向量正文字符上限。 */
  maxChunkCharacters: number;
  /** 中文：将生成内容加入具有稳定 ID 的清单。 */
  addChunk: (input: AddKnowledgeChunk) => void;
}

/**
 * 中文：按内容类别生成有界向量正文；不接触 Provider 和持久化。
 * @param dependencies 当前来源页、冻结上限及分块清单回调。
 */
export const createKnowledgeImportChunkContent = (
  dependencies: KnowledgeImportChunkContentDependencies
) => {
  const { pageText, maxChunkCharacters, addChunk } = dependencies;

  /** 中文：按自然边界拆分普通正文或没有专用策略的结构块。 */
  const addBoundedRange = (
    /** 中文：用于保存内容类别和章节路径的来源单元。 */
    unit: KnowledgeDocumentUnit,
    /** 中文：来源页中需要写入向量的原文范围。 */
    range: SourceSlice,
    /** 中文：优先保留的句子或代码行边界。 */
    preference: 'sentence' | 'line'
  ): void => {
    let prefix = prefixForPath(unit.sectionPath, maxChunkCharacters);
    if (characterCount(prefix) >= maxChunkCharacters) {
      prefix = prefixForPath(unit.sectionPath, maxChunkCharacters - 1);
    }
    const capacity = Math.max(1, maxChunkCharacters - characterCount(prefix));
    const slices = splitSourceRange(pageText, range, capacity, preference);
    for (const slice of slices) {
      addChunk({
        unit,
        text: prefix + pageText.slice(slice.start, slice.end),
        sourceStart: slice.start,
        sourceEnd: slice.end,
      });
    }
  };

  /** 中文：保持可配对问答在同一向量块，长答案重复保留问句。 */
  const addQuestionAnswer = (
    /** 中文：含问题、紧随答案及其章节路径的结构单元。 */
    unit: KnowledgeDocumentUnit
  ): void => {
    const question = unit.questionText ?? '';
    const answerStart = unit.answerSourceStart ?? unit.sourceEnd;
    const prefix = prefixForPath(unit.sectionPath, maxChunkCharacters);
    const questionText = `${prefix}${question}\n`;
    const answerCapacity = maxChunkCharacters - characterCount(questionText);
    if (answerCapacity < 1) {
      const questionUnit: KnowledgeDocumentUnit = {
        ...unit,
        contentKind: 'prose',
      };
      addBoundedRange(
        questionUnit,
        { start: unit.sourceStart, end: answerStart },
        'sentence'
      );
      addBoundedRange(
        { ...unit, contentKind: 'prose' },
        { start: answerStart, end: unit.sourceEnd },
        'sentence'
      );
      return;
    }
    if (
      characterCount(
        questionText + pageText.slice(answerStart, unit.sourceEnd)
      ) <= maxChunkCharacters
    ) {
      addChunk({
        unit,
        text: questionText + pageText.slice(answerStart, unit.sourceEnd),
        sourceStart: unit.sourceStart,
        sourceEnd: unit.sourceEnd,
      });
      return;
    }
    const slices = splitSourceRange(
      pageText,
      { start: answerStart, end: unit.sourceEnd },
      answerCapacity,
      'sentence'
    );
    for (const [index, slice] of slices.entries()) {
      addChunk({
        unit,
        text: `${questionText}${pageText.slice(slice.start, slice.end)}`,
        sourceStart: index === 0 ? unit.sourceStart : slice.start,
        sourceEnd: slice.end,
      });
    }
  };

  /** 中文：将超长代码沿行或 Unicode 码点切分，并保留完整围栏。 */
  const addCode = (
    /** 中文：代码正文、语言标记、围栏及原始偏移。 */
    unit: KnowledgeDocumentUnit
  ): void => {
    const prefix = prefixForPath(unit.sectionPath, maxChunkCharacters);
    if (characterCount(prefix + unit.text) <= maxChunkCharacters) {
      addChunk({
        unit,
        text: prefix + unit.text,
        sourceStart: unit.sourceStart,
        sourceEnd: unit.sourceEnd,
      });
      return;
    }
    const bodyStart = unit.codeBodyStart ?? unit.sourceStart;
    const bodyEnd = unit.codeBodyEnd ?? unit.sourceEnd;
    const opening = unit.codeOpeningFence ?? '';
    const closing = unit.codeClosingFence ?? '';
    const sourceWrappers = opening && closing ? `${opening}\n\n${closing}` : '';
    const wrappers =
      characterCount(sourceWrappers) < maxChunkCharacters ? sourceWrappers : '';
    const renderedOpening = wrappers ? opening : '';
    const renderedClosing = wrappers ? closing : '';
    let codePrefix = prefixForPath(
      unit.sectionPath,
      Math.max(0, maxChunkCharacters - characterCount(wrappers) - 1)
    );
    let capacity =
      maxChunkCharacters -
      characterCount(codePrefix) -
      characterCount(wrappers);
    if (capacity < 1) {
      codePrefix = '';
      capacity = Math.max(1, maxChunkCharacters - characterCount(wrappers));
    }
    const slices = splitSourceRange(
      pageText,
      { start: bodyStart, end: bodyEnd },
      capacity,
      'line'
    );
    if (slices.length === 0) {
      addBoundedRange(
        { ...unit, text: pageText.slice(bodyStart, bodyEnd) },
        { start: bodyStart, end: bodyEnd },
        'line'
      );
      return;
    }
    for (const slice of slices) {
      const body = pageText.slice(slice.start, slice.end);
      const text = wrappers
        ? `${codePrefix}${renderedOpening}\n${body}\n${renderedClosing}`
        : `${codePrefix}${body}`;
      addChunk({ unit, text, sourceStart: slice.start, sourceEnd: slice.end });
    }
  };

  /** 中文：拆分 Markdown 表格时重复可靠的表头，维持列含义。 */
  const addTable = (
    /** 中文：表格行范围、已识别表头及所属章节。 */
    unit: KnowledgeDocumentUnit
  ): void => {
    const prefix = prefixForPath(unit.sectionPath, maxChunkCharacters);
    if (characterCount(prefix + unit.text) <= maxChunkCharacters) {
      addChunk({
        unit,
        text: prefix + unit.text,
        sourceStart: unit.sourceStart,
        sourceEnd: unit.sourceEnd,
      });
      return;
    }
    const header = unit.tableHeader;
    const rowsStart = unit.tableRowsStart;
    if (header === undefined || rowsStart === undefined) {
      addBoundedRange(
        unit,
        { start: unit.sourceStart, end: unit.sourceEnd },
        'line'
      );
      return;
    }
    const headerText = `${header}\n`;
    if (characterCount(prefix + headerText) >= maxChunkCharacters) {
      addBoundedRange(
        unit,
        { start: unit.sourceStart, end: unit.sourceEnd },
        'line'
      );
      return;
    }

    const rows: SourceSlice[] = [];
    let rowStart = rowsStart;
    while (rowStart < unit.sourceEnd) {
      const newline = pageText.indexOf('\n', rowStart);
      const rowEnd =
        newline < 0 || newline >= unit.sourceEnd ? unit.sourceEnd : newline + 1;
      rows.push({ start: rowStart, end: rowEnd });
      rowStart = rowEnd;
    }
    let group: SourceSlice[] = [];
    let firstGroup = true;
    const flushRows = (): void => {
      if (group.length === 0) return;
      const first = group[0];
      const last = group[group.length - 1];
      if (first && last) {
        const rowText = group
          .map(row => pageText.slice(row.start, row.end))
          .join('');
        addChunk({
          unit,
          text: prefix + headerText + rowText,
          sourceStart: firstGroup ? unit.sourceStart : first.start,
          sourceEnd: last.end,
        });
        firstGroup = false;
      }
      group = [];
    };
    for (const row of rows) {
      const currentRows = group
        .map(item => pageText.slice(item.start, item.end))
        .join('');
      const rowText = pageText.slice(row.start, row.end);
      const candidate = prefix + headerText + currentRows + rowText;
      if (characterCount(candidate) > maxChunkCharacters && group.length > 0) {
        flushRows();
      }
      const singleRow = prefix + headerText + rowText;
      if (characterCount(singleRow) > maxChunkCharacters) {
        flushRows();
        const rowCapacity = Math.max(
          1,
          maxChunkCharacters - characterCount(prefix + headerText)
        );
        for (const slice of splitSourceRange(
          pageText,
          row,
          rowCapacity,
          'line'
        )) {
          const rowSlice = pageText.slice(slice.start, slice.end);
          const text =
            characterCount(prefix + headerText + rowSlice) <= maxChunkCharacters
              ? prefix + headerText + rowSlice
              : prefix + rowSlice;
          addChunk({
            unit,
            text,
            sourceStart: slice.start,
            sourceEnd: slice.end,
          });
        }
        firstGroup = false;
        continue;
      }
      group.push(row);
    }
    flushRows();
  };

  return { addBoundedRange, addQuestionAnswer, addCode, addTable };
};
