// 中文：严格文本解码，不把无效 UTF-8 静默替换为乱码。
import { DocumentParseError } from 'shared/documents/errors';
import type { DocumentParseOptions } from 'shared/documents/types';

/**
 * 中文：统一换行和空白边界，保留正文中的段落分隔。
 * @param text 已完成解码的原始文字。
 */
export const normalizeDocumentText = (text: string): string =>
  text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\0')
    .join('')
    .trim();

/**
 * 中文：默认严格 UTF-8；用户显式选择时才采用 GB18030。
 * @param bytes 已确认文本格式的原始字节。
 * @param options 用户显式指定的编码，缺省采用 UTF-8。
 */
export const decodeDocumentText = (
  bytes: Uint8Array,
  options: DocumentParseOptions
): string => {
  try {
    return normalizeDocumentText(
      new TextDecoder(options.encoding ?? 'utf-8', { fatal: true }).decode(
        bytes
      )
    );
  } catch {
    throw new DocumentParseError('document_encoding_required');
  }
};
