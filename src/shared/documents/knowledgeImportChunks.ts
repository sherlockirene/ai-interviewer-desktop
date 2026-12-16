// 中文：规范化文档到稳定知识分块的纯函数，不执行 Provider 或持久化 IO。
import { v5 as uuidV5 } from '@langchain/core/utils/uuid';
import {
  parseMarkdownKnowledgeUnits,
  parsePlainKnowledgeUnits,
} from './knowledgeDocumentStructure';
import {
  type AddKnowledgeChunk,
  createKnowledgeImportChunkContent,
} from './knowledgeImportChunkContent';
import {
  characterCount,
  mergeSmallProseUnits,
  prefixForPath,
} from './knowledgeImportChunkText';
import type { KnowledgeImportChunk } from './knowledgeImportTypes';
import type {
  DocumentExtraction,
  DocumentPage,
  DocumentTextBlock,
} from './types';

/** 中文：分块身份算法 v2 的固定命名空间，不能复用旧版身份格式。 */
const CHUNK_NAMESPACE = '88258d4a-4d37-58d9-8436-610923997fcf';

const sourceBlockAt = (
  /** 中文：当前页解析得到的文本块。 */
  page: DocumentPage,
  /** 中文：完整页面正文，文本块在此正文中保持原顺序。 */
  pageText: string,
  /** 中文：当前来源片段在页面正文中的起始偏移。 */
  sourceStart: number
): DocumentTextBlock | undefined => {
  let cursor = 0;
  for (const block of page.blocks) {
    if (!block.text) continue;
    const index = pageText.indexOf(block.text, cursor);
    if (index < 0) continue;
    if (sourceStart >= index && sourceStart < index + block.text.length) {
      return block;
    }
    cursor = index + block.text.length;
  }
  return undefined;
};

/** 中文：文本块在页正文中的实际范围，供保留混合提取来源使用。 */
interface PositionedSourceBlock {
  /** 中文：原始解析块元数据。 */
  block: DocumentTextBlock;
  /** 中文：解析块正文在本页中的起始 UTF-16 偏移。 */
  start: number;
  /** 中文：解析块正文在本页中的结束 UTF-16 偏移。 */
  end: number;
}

/** 中文：按连续提取方法分组解析文本，避免合并 PDF 与 OCR 来源。 */
const parsePlainPageUnits = (
  /** 中文：解析器提供的有序文本块及每块提取方法。 */
  page: DocumentPage,
  /** 中文：格式解析后的完整页正文。 */
  pageText: string
): ReturnType<typeof parsePlainKnowledgeUnits> => {
  if (page.blocks.length === 0) return parsePlainKnowledgeUnits(pageText);

  const positionedBlocks: PositionedSourceBlock[] = [];
  let cursor = 0;
  for (const block of page.blocks) {
    if (!block.text) continue;
    const start = pageText.indexOf(block.text, cursor);
    if (start < 0) return parsePlainKnowledgeUnits(pageText);
    const end = start + block.text.length;
    positionedBlocks.push({ block, start, end });
    cursor = end;
  }
  if (positionedBlocks.length === 0) return parsePlainKnowledgeUnits(pageText);

  const units: ReturnType<typeof parsePlainKnowledgeUnits> = [];
  for (let index = 0; index < positionedBlocks.length; ) {
    const first = positionedBlocks[index];
    if (!first) break;
    let last = first;
    let lastIndex = index;
    while (
      positionedBlocks[lastIndex + 1]?.block.method === first.block.method
    ) {
      lastIndex += 1;
      const next = positionedBlocks[lastIndex];
      if (next) last = next;
    }
    const segmentStart = first.start;
    const segment = pageText.slice(segmentStart, last.end);
    for (const unit of parsePlainKnowledgeUnits(segment)) {
      units.push({
        ...unit,
        sourceStart: segmentStart + unit.sourceStart,
        sourceEnd: segmentStart + unit.sourceEnd,
        sourceMethod: first.block.method,
      });
    }
    index = lastIndex + 1;
  }
  return units;
};

/**
 * 中文：按页、结构单元、原文边界生成可恢复的有界分块清单。
 * @param input 目标知识库、已解析正文和其冻结的字符上限。
 */
export const createKnowledgeImportChunks = (input: {
  /** 中文：向量只能属于这个目标库。 */
  knowledgeBaseId: string;
  /** 中文：共用解析链已经生成的文档，不在这里重新读取原文件。 */
  document: DocumentExtraction;
  /** 中文：冻结的模型安全字符上限；未知能力也须提供保守有界值。 */
  maxChunkCharacters: number;
  /** 中文：部分结果必须由用户明确接受后才可分块。 */
  acceptedPartial?: boolean;
}): KnowledgeImportChunk[] => {
  if (input.document.completeness !== 'complete' && !input.acceptedPartial) {
    throw new Error('knowledge_partial_unaccepted');
  }
  if (
    !Number.isSafeInteger(input.maxChunkCharacters) ||
    input.maxChunkCharacters < 1 ||
    input.maxChunkCharacters > 10_000
  ) {
    throw new Error('knowledge_chunk_limit_invalid');
  }
  if (!input.document.text.trim()) throw new Error('knowledge_document_empty');

  const chunks: KnowledgeImportChunk[] = [];
  for (const page of input.document.pages) {
    const pageText =
      page.text || page.blocks.map(block => block.text).join('\n');
    if (!pageText.trim()) continue;
    const parsedUnits =
      page.contentFormat === 'markdown' || (page.contentFormat !== 'plain' && input.document.source.format === 'md')
        ? parseMarkdownKnowledgeUnits(pageText)
        : parsePlainPageUnits(page, pageText);
    const unitsWithMethod = parsedUnits.map(unit => ({
      ...unit,
      sourceMethod: sourceBlockAt(page, pageText, unit.sourceStart)?.method,
    }));
    const units = mergeSmallProseUnits(
      unitsWithMethod,
      pageText,
      input.maxChunkCharacters
    );

    const addChunk = (chunk: AddKnowledgeChunk): void => {
      const ordinal = chunks.length;
      const sourceBlock = sourceBlockAt(page, pageText, chunk.sourceStart);
      chunks.push({
        id: uuidV5(
          JSON.stringify([
            'v2',
            input.knowledgeBaseId,
            input.document.contentRevision ?? input.document.id,
            page.pageNumber,
            chunk.sourceStart,
            chunk.sourceEnd,
            chunk.unit.contentKind,
            chunk.unit.sectionPath,
            chunk.text,
          ]),
          CHUNK_NAMESPACE
        ),
        ordinal,
        text: chunk.text,
        pageNumber: page.pageNumber,
        sourceBlockId:
          sourceBlock?.id ?? `${input.document.id}:page:${page.pageNumber}`,
        sourceStart: chunk.sourceStart,
        sourceEnd: chunk.sourceEnd,
        sectionPath: [...chunk.unit.sectionPath],
        contentKind: chunk.unit.contentKind,
        ...(chunk.unit.codeLanguage
          ? { codeLanguage: chunk.unit.codeLanguage }
          : {}),
        method: chunk.unit.sourceMethod ?? sourceBlock?.method ?? page.method,
        status: 'pending',
        attempts: 0,
      });
    };
    const content = createKnowledgeImportChunkContent({
      pageText,
      maxChunkCharacters: input.maxChunkCharacters,
      addChunk,
    });

    for (const unit of units) {
      if (unit.contentKind === 'question_answer') {
        content.addQuestionAnswer(unit);
      } else if (unit.contentKind === 'code') {
        content.addCode(unit);
      } else if (unit.contentKind === 'table') {
        content.addTable(unit);
      } else if (
        characterCount(
          prefixForPath(unit.sectionPath, input.maxChunkCharacters) + unit.text
        ) <= input.maxChunkCharacters
      ) {
        const prefix = prefixForPath(
          unit.sectionPath,
          input.maxChunkCharacters - characterCount(unit.text)
        );
        addChunk({
          unit,
          text: prefix + unit.text,
          sourceStart: unit.sourceStart,
          sourceEnd: unit.sourceEnd,
        });
      } else {
        content.addBoundedRange(
          unit,
          { start: unit.sourceStart, end: unit.sourceEnd },
          'sentence'
        );
      }
    }
  }
  if (chunks.length === 0) throw new Error('knowledge_document_empty');
  return chunks;
};
