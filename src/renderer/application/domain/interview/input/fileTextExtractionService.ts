// File text extraction routing for interview input attachments.

export type ExtractionFile = {
  filename: string;
  mime: string;
  buffer: Uint8Array;
};

export type ExtractionDeps = {
  parsePdf: (buffer: Uint8Array) => Promise<string>;
  parseDocx: (buffer: Uint8Array) => Promise<string>;
  ocrImage: (buffer: Uint8Array, mime: string) => Promise<string>;
  timeoutMs?: number;
};

export type ExtractionResult = {
  text: string;
};

export type ExtractionError = Error & {
  code: 'input_unsupported_format' | 'input_extraction_timeout';
};

/**
 * Extracts text from supported interview input files using extension and MIME routing.
 */
export const extractFileText = async (
  file: ExtractionFile,
  deps: ExtractionDeps
): Promise<ExtractionResult> => {
  const task = routeExtraction(file, deps);
  const text = await withTimeout(task, deps.timeoutMs);
  return { text };
};

const routeExtraction = async (
  file: ExtractionFile,
  deps: ExtractionDeps
): Promise<string> => {
  if (isTextFile(file)) {
    return new TextDecoder().decode(file.buffer);
  }
  if (isPdfFile(file)) {
    return deps.parsePdf(file.buffer);
  }
  if (isDocxFile(file)) {
    return deps.parseDocx(file.buffer);
  }
  if (isImageFile(file)) {
    return deps.ocrImage(file.buffer, file.mime);
  }
  throw createExtractionError(
    'input_unsupported_format',
    `Unsupported file format: ${file.filename}`
  );
};

const withTimeout = async (
  task: Promise<string>,
  timeoutMs?: number
): Promise<string> => {
  if (timeoutMs === undefined) {
    return task;
  }

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<string>((_resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(
        createExtractionError(
          'input_extraction_timeout',
          `File text extraction timed out after ${timeoutMs}ms`
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([task, timeout]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
};

const isTextFile = (file: ExtractionFile): boolean => {
  const extension = getFileExtension(file.filename);
  const mime = normalizeMime(file.mime);
  return (
    extension === 'txt' ||
    extension === 'md' ||
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    mime === 'application/markdown'
  );
};

const isPdfFile = (file: ExtractionFile): boolean => {
  const extension = getFileExtension(file.filename);
  const mime = normalizeMime(file.mime);
  return extension === 'pdf' || mime === 'application/pdf';
};

const isDocxFile = (file: ExtractionFile): boolean => {
  const extension = getFileExtension(file.filename);
  const mime = normalizeMime(file.mime);
  return (
    extension === 'docx' ||
    mime.includes('wordprocessingml.document') ||
    mime ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
};

const isImageFile = (file: ExtractionFile): boolean => {
  const extension = getFileExtension(file.filename);
  const mime = normalizeMime(file.mime);
  return (
    extension === 'png' ||
    extension === 'jpg' ||
    extension === 'jpeg' ||
    mime.startsWith('image/')
  );
};

const getFileExtension = (fileName: string): string => {
  const trimmed = fileName.trim().toLowerCase();
  const lastDotIndex = trimmed.lastIndexOf('.');
  if (lastDotIndex < 0 || lastDotIndex === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(lastDotIndex + 1);
};

const normalizeMime = (mime: string): string => {
  return mime.trim().toLowerCase();
};

const createExtractionError = (
  code: ExtractionError['code'],
  message: string
): ExtractionError => {
  const error = new Error(message) as ExtractionError;
  error.code = code;
  return error;
};

// 中文：新业务共用中立解析入口，旧注入式路由仅保留已有调用兼容。
export { extractDocument } from 'lib/file/documentExtraction';
