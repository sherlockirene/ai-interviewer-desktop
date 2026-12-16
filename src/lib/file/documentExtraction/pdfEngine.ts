// 中文：PDF.js 与其 Worker 都在应用内运行，避免内联 Worker 依赖相对 file URL。
import * as pdfEngine from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerDataUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url&inline';

/** 中文：当前解析线程持有的 PDF.js Worker Blob 地址，随解析线程一起释放。 */
let pdfWorkerObjectUrl: string | undefined;

/** 中文：Node.js 使用 PDF.js 自带的 Node Worker，不设置浏览器 Blob 地址。 */
const isNodeRuntime = (): boolean =>
  typeof process !== 'undefined' &&
  Boolean(process.versions?.node) &&
  typeof self === 'undefined';

/** 中文：把随包内联的 PDF.js Worker 源码转换成同源 Blob Worker 地址。 */
const resolvePdfWorkerObjectUrl = async (): Promise<string | undefined> => {
  if (isNodeRuntime()) return undefined;
  if (pdfWorkerObjectUrl) return pdfWorkerObjectUrl;
  const response = await fetch(pdfWorkerDataUrl);
  if (!response.ok) throw new Error('pdf_worker_source_unavailable');
  const source = await response.text();
  pdfWorkerObjectUrl = URL.createObjectURL(
    new Blob([source], { type: 'text/javascript' })
  );
  return pdfWorkerObjectUrl;
};

/** 中文：返回 PDF.js 引擎，并设置同源 Blob Worker，避免跨文件响应头限制。 */
export const loadDocumentPdfEngine = async () => {
  const workerUrl = await resolvePdfWorkerObjectUrl();
  if (workerUrl) pdfEngine.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfEngine;
};
