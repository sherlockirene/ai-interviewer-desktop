// 中文：提供有界分块共用的字符计数、边界和章节前缀工具。
import type { KnowledgeDocumentUnit } from './knowledgeDocumentStructureTypes';

/** 中文：切分时优先保留的原文边界。 */
export type BoundaryPreference = 'sentence' | 'line';

/** 中文：待切原文片段在页面正文中的准确范围。 */
export interface SourceSlice {
  /** 中文：页面正文中的起始 UTF-16 偏移。 */
  start: number;
  /** 中文：页面正文中的结束 UTF-16 偏移，不包含此处字符。 */
  end: number;
}

/** 中文：按 Unicode 码点计算字符数，避免切开代理项。 */
export const characterCount = (
  /** 中文：需要计数的 Provider 输入文字。 */
  text: string
): number => Array.from(text).length;

/** 中文：缩短展示前缀时优先留下更具体的末级章节。 */
export const prefixForPath = (
  /** 中文：从文档标题到当前分块的章节路径。 */
  sectionPath: string[],
  /** 中文：前缀允许占用的字符预算。 */
  maxCharacters: number
): string => {
  if (sectionPath.length === 0 || maxCharacters < 2) return '';
  let prefix = `章节：${sectionPath.join(' / ')}\n`;
  if (characterCount(prefix) <= maxCharacters) return prefix;
  const characters = Array.from(prefix);
  prefix = `…${characters.slice(-(maxCharacters - 1)).join('')}`;
  return prefix;
};

const nextCodePointBoundary = (
  /** 中文：页面原文。 */
  text: string,
  /** 中文：当前 UTF-16 起始偏移。 */
  offset: number
): number => {
  const codePoint = text.codePointAt(offset);
  return offset + (codePoint !== undefined && codePoint > 0xffff ? 2 : 1);
};

const chooseBoundary = (
  /** 中文：包含待切来源范围的完整页正文。 */
  text: string,
  /** 中文：当前输出块的起始偏移。 */
  start: number,
  /** 中文：字符数硬上限对应的最大原文结束偏移。 */
  hardEnd: number,
  /** 中文：优先寻找句末或行末的边界策略。 */
  preference: BoundaryPreference
): number => {
  let cursor = start;
  let lineEnd: number | undefined;
  let sentenceEnd: number | undefined;
  let whitespaceEnd: number | undefined;
  while (cursor < hardEnd) {
    const boundary = nextCodePointBoundary(text, cursor);
    const previous = text.slice(cursor, boundary);
    if (previous === '\n') lineEnd = boundary;
    if (/[。！？.!?；;]/.test(previous)) sentenceEnd = boundary;
    if (/\s/.test(previous)) whitespaceEnd = boundary;
    cursor = boundary;
  }
  if (preference === 'line' && lineEnd !== undefined && lineEnd > start) {
    return lineEnd;
  }
  if (
    preference === 'sentence' &&
    sentenceEnd !== undefined &&
    sentenceEnd > start
  ) {
    return sentenceEnd;
  }
  if (whitespaceEnd !== undefined && whitespaceEnd > start)
    return whitespaceEnd;
  return hardEnd;
};

/** 中文：在字符预算内选取自然边界，不丢失来源文字。 */
export const splitSourceRange = (
  /** 中文：包含原文的完整来源页。 */
  text: string,
  /** 中文：需要拆分的来源页字符范围。 */
  range: SourceSlice,
  /** 中文：分块正文最多占用的字符数。 */
  maxCharacters: number,
  /** 中文：按句子或代码行优先查找的边界。 */
  preference: BoundaryPreference
): SourceSlice[] => {
  const slices: SourceSlice[] = [];
  let start = range.start;
  while (start < range.end) {
    let cursor = start;
    let count = 0;
    while (cursor < range.end && count < maxCharacters) {
      cursor = nextCodePointBoundary(text, cursor);
      count += 1;
    }
    const end =
      cursor < range.end
        ? chooseBoundary(text, start, cursor, preference)
        : range.end;
    slices.push({ start, end });
    start = end;
  }
  return slices;
};

/** 中文：仅合并相邻且同属一章节的短正文段落。 */
export const mergeSmallProseUnits = (
  /** 中文：格式解析后顺序排列的结构单元。 */
  units: KnowledgeDocumentUnit[],
  /** 中文：本页完整正文，供来源范围精确切片。 */
  pageText: string,
  /** 中文：最终向量正文的字符上限。 */
  maxCharacters: number
): KnowledgeDocumentUnit[] => {
  const merged: KnowledgeDocumentUnit[] = [];
  for (const unit of units) {
    const previous = merged[merged.length - 1];
    if (
      previous?.contentKind === 'prose' &&
      unit.contentKind === 'prose' &&
      /^\s*$/.test(pageText.slice(previous.sourceEnd, unit.sourceStart)) &&
      previous.sourceMethod === unit.sourceMethod &&
      previous.sectionPath.join('\0') === unit.sectionPath.join('\0')
    ) {
      const combinedText = pageText.slice(previous.sourceStart, unit.sourceEnd);
      const prefix = prefixForPath(unit.sectionPath, maxCharacters);
      if (characterCount(prefix + combinedText) <= maxCharacters) {
        merged[merged.length - 1] = {
          ...previous,
          text: combinedText,
          sourceEnd: unit.sourceEnd,
        };
        continue;
      }
    }
    merged.push(unit);
  }
  return merged;
};
