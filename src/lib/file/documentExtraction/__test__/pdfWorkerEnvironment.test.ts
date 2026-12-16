// 中文：PDF.js 在隔离 Worker 中没有 document，必须明确声明资源抓取策略。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractPdfPages } from '../pdf';
import { createDocumentPageRenderer } from 'renderer/infrastructure/documents/documentPageRenderer';
const mocks = vi.hoisted(() => {
  const page = { view: [0, 0, 100, 200], rotate: 0, getTextContent: async () => ({ items: [] }), getOperatorList: async () => ({ fnArray: [], argsArray: [] }), cleanup: vi.fn(), getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 200 * scale }), render: () => ({ promise: Promise.resolve() }) };
  return {
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: vi.fn(() => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => page, destroy: async () => undefined }), destroy: async () => undefined })),
  };
});
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  GlobalWorkerOptions: mocks.GlobalWorkerOptions,
  getDocument: mocks.getDocument,
  OPS: {},
}));
afterEach(() => { vi.unstubAllGlobals(); mocks.getDocument.mockClear(); });
const workerEnvironment = () => {
  vi.stubGlobal('self', {}); vi.stubGlobal('document', undefined);
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => 'self.onmessage = null;' })));
  vi.stubGlobal('OffscreenCanvas', class {
    width: number; height: number;
    constructor(width: number, height: number) { this.width = width; this.height = height; }
    getContext() { return {}; }
    async convertToBlob() { return new Blob([new Uint8Array([1])]); }
  });
};
describe('PDF 隔离 Worker 环境', () => {
  it('正文解析明确让 Worker 抓取本地资源，不走 DOM 自动探测', async () => {
    workerEnvironment();
    await extractPdfPages(new Uint8Array([1]), 'digest', { assetBaseUrl: 'file:///app/document-parser-assets/' });
    expect(mocks.getDocument).toHaveBeenCalledWith(expect.objectContaining({ useWorkerFetch: true, disableFontFace: true }));
    expect(mocks.GlobalWorkerOptions.workerSrc).toMatch(/^blob:/);
  });
  it('扫描页渲染沿用同一无 DOM 策略', async () => {
    workerEnvironment();
    const renderer = createDocumentPageRenderer();
    await renderer.setInput({ name: 'scan.pdf', bytes: new Uint8Array([1]) }, { assetBaseUrl: 'file:///app/document-parser-assets/' });
    await renderer.renderPage(1);
    expect(mocks.getDocument).toHaveBeenCalledWith(expect.objectContaining({ useWorkerFetch: true, disableFontFace: true }));
    await renderer.dispose();
  });
});
