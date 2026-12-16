// 中文：在解码前交叉校验文件扩展名、MIME 和实际字节签名。
import { DocumentParseError } from 'shared/documents/errors';
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import type { DocumentFormat, DocumentInput } from 'shared/documents/types';

const EXTENSIONS: Record<string, DocumentFormat> = {
  txt: 'txt',
  md: 'md',
  markdown: 'md',
  docx: 'docx',
  pdf: 'pdf',
  png: 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
};
const MIME_FORMATS: Record<string, DocumentFormat> = {
  'text/plain': 'txt',
  'text/markdown': 'md',
  'application/markdown': 'md',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'image/png': 'png',
  'image/jpeg': 'jpeg',
};

const startsWith = (bytes: Uint8Array, values: number[]): boolean =>
  values.every((value, index) => bytes[index] === value);

const signature = (
  bytes: Uint8Array
): DocumentFormat | 'binary' | undefined => {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])) return 'png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x50, 0x4b, 3, 4])) return 'docx';
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return 'binary';
  return undefined;
};

const isText = (format: DocumentFormat): boolean =>
  format === 'txt' || format === 'md';

/**
 * 中文：校验单文件限制和格式；任何声明冲突均在解析前拒绝。
 * @param input 包含文件名、MIME 声明和实际字节的原始文件。
 */
export const validateDocumentFormat = (
  input: DocumentInput
): DocumentFormat => {
  if (input.bytes.byteLength > DOCUMENT_IMPORT_POLICY.maxFileBytes) {
    throw new DocumentParseError('document_file_too_large');
  }
  const extension = input.name.trim().toLowerCase().split('.').at(-1) ?? '';
  const format = EXTENSIONS[extension];
  if (!format || extension === 'doc') {
    throw new DocumentParseError('document_format_unsupported');
  }
  const mime = input.mimeType?.split(';')[0].trim().toLowerCase() ?? '';
  if (mime && mime !== 'application/octet-stream') {
    const declared = MIME_FORMATS[mime];
    if (
      !declared ||
      (declared !== format && !(isText(declared) && isText(format)))
    ) {
      throw new DocumentParseError('document_format_mismatch');
    }
  }
  const actual = signature(input.bytes);
  if (actual && actual !== format) {
    throw new DocumentParseError('document_format_mismatch');
  }
  if (!isText(format) && !actual) {
    throw new DocumentParseError('document_corrupted');
  }
  return format;
};
