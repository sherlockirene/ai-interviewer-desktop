// 中文：简历、岗位和知识文件共用的业务中立解析入口。
import {
  DocumentParseError,
  throwIfDocumentCancelled,
} from 'shared/documents/errors';
import type {
  DocumentExtraction,
  DocumentInput,
  DocumentPage,
  DocumentParseOptions,
} from 'shared/documents/types';
import { extractDocxText } from './docx';
import { validateDocumentFormat } from './format';
import { createDocumentPage } from './pages';
import { extractPdfPages } from './pdf';
import { decodeDocumentText } from './text';

export type {
  DocumentExtraction,
  DocumentInput,
  DocumentParseOptions,
} from 'shared/documents/types';

/**
 * 中文：校验原文件并生成内容身份、有序正文与完整性；图片留待共用 OCR。
 * @param input 原始文件名、MIME 声明和实际文件字节。
 * @param options 文本编码、页数上限和任务取消信号。
 */
export const extractDocument = async (
  input: DocumentInput,
  options: DocumentParseOptions = {}
): Promise<DocumentExtraction> => {
  throwIfDocumentCancelled(options.signal);
  const format = validateDocumentFormat(input);
  const bytes = new Uint8Array(input.bytes);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  throwIfDocumentCancelled(options.signal);
  const id = Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  let pages: DocumentPage[];
  try {
    if (format === 'pdf') {
      pages = await extractPdfPages(bytes, id, options);
    } else if (format === 'docx') {
      const text = await extractDocxText(bytes);
      pages = [createDocumentPage(id, 1, text, 'docx')];
    } else if (format === 'png' || format === 'jpeg') {
      pages = [createDocumentPage(id, 1, '', 'ocr', 'needs_ocr')];
    } else {
      pages = [
        createDocumentPage(id, 1, decodeDocumentText(bytes, options), 'text'),
      ];
    }
  } catch (error) {
    throwIfDocumentCancelled(options.signal);
    if (error instanceof DocumentParseError) throw error;
    throw new DocumentParseError('document_corrupted');
  }
  throwIfDocumentCancelled(options.signal);
  return {
    id,
    text: pages
      .map(page => page.text)
      .filter(Boolean)
      .join('\n\n'),
    pages,
    source: {
      name: input.name,
      mimeType: input.mimeType?.trim().toLowerCase() ?? '',
      format,
      byteLength: bytes.byteLength,
    },
    warnings: [],
    completeness: pages.some(page => page.status === 'needs_ocr')
      ? 'needs_ocr'
      : 'complete',
  };
};
