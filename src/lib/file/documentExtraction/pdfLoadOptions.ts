// 中文：正文与扫描页共用 PDF.js 环境适配，隔离 Worker 不依赖 DOM 自动探测。
import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';
import type { DocumentParseOptions } from 'shared/documents/types';
/** 中文：统一构造离线加载参数，Node 保持本机读取，Worker 明确由自身读取资源。 */
export const createPdfLoadOptions = (
  /** 中文：已校验的 PDF 原始字节，复制以保护调用方缓冲区。 */ bytes: Uint8Array,
  /** 中文：由基础设施提供的本地资源基址。 */ options: DocumentParseOptions
): DocumentInitParameters => ({
  data: new Uint8Array(bytes),
  isEvalSupported: false,
  disableFontFace: true,
  useSystemFonts: false,
  // 中文：PDF.js 默认分支读取 document.baseURI；DedicatedWorker 没有 document。
  useWorkerFetch: typeof document === 'undefined' && typeof self !== 'undefined',
  ...(options.assetBaseUrl ? {
    cMapUrl: new URL('cmaps/', options.assetBaseUrl).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', options.assetBaseUrl).href,
    wasmUrl: new URL('wasm/', options.assetBaseUrl).href,
  } : {}),
});
