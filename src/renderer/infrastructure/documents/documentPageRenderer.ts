import { loadDocumentPdfEngine } from 'lib/file/documentExtraction/pdfEngine';
import { createPdfLoadOptions } from 'lib/file/documentExtraction/pdfLoadOptions';
// 中文：一个解析会话只保留当前文件和一个延迟打开的 PDF，按需释放页面位图。
import type { PageViewport } from 'pdfjs-dist/types/src/display/display_utils';
import { DocumentParseError } from 'shared/documents/errors';
import type {
  DocumentInput,
  DocumentParseOptions,
} from 'shared/documents/types';
import type { OcrImageInput } from 'shared/ocr/types';
import { documentRasterSize, normalizeDocumentImage } from './documentRaster';

/** 中文：PDF.js 视口中用于计算有界位图的尺寸信息。 */
interface PageViewportSize {
  /** 中文：当前缩放下的页面宽度，单位为像素。 */
  width: number;
  /** 中文：当前缩放下的页面高度，单位为像素。 */
  height: number;
  /** 中文：相对 PDF 原始页尺寸的缩放倍数。 */
  scale: number;
}
/** 中文：生成单页位图所需的最小 PDF 页面 IO。 */
interface RenderablePdfPage {
  /** 中文：按给定缩放倍数取得页面视口。 */
  getViewport(options: {
    /** 中文：目标页面相对原始尺寸的缩放倍数。 */
    scale: number;
  }): PageViewportSize;
  /** 中文：将页面绘制到已创建的当前页画布。 */
  render(options: {
    /** 中文：当前页画布的实际二维上下文。 */
    canvasContext: unknown;
    /** 中文：已根据输出限制调整的视口。 */
    viewport: PageViewportSize;
  }): {
    /** 中文：绘制实际完成的异步确认。 */
    promise: Promise<unknown>;
  };
  /** 中文：绘制完成或失败后释放本页临时资源。 */
  cleanup(): unknown;
}
/** 中文：延迟打开的单个 PDF，不包含预生成的全部页面位图。 */
interface RenderablePdfDocument {
  /** 中文：真实总页数，用于拒绝越界渲染。 */
  numPages: number;
  /** 中文：按从 1 开始的页号读取页面代理。 */
  getPage(pageNumber: number): Promise<RenderablePdfPage>;
  /** 中文：关闭文档并释放 PDF.js 底层任务。 */
  destroy(): Promise<void>;
}
/** 中文：一页渲染期间持有的离屏画布 IO。 */
interface PageCanvas {
  /** 中文：有界输出宽度；释放时设置为 0。 */
  width: number;
  /** 中文：有界输出高度；释放时设置为 0。 */
  height: number;
  /** 中文：取得当前画布的二维绘制上下文。 */
  getContext(kind: '2d'): unknown | null;
  /** 中文：将已完成的页面绘制编码为指定格式。 */
  convertToBlob(options: { type: string }): Promise<Blob>;
}

/** 中文：页面渲染所需的可替换 IO；测试不需要浏览器 Canvas。 */
export interface DocumentPageRendererDependencies {
  /** 中文：延迟打开 PDF，调用方负责销毁返回的文档。 */
  loadPdf(
    /** 中文：经过解析校验的原始 PDF 字节。 */
    bytes: Uint8Array,
    /** 中文：包含本地资源基址的当前任务参数。 */
    options: DocumentParseOptions
  ): Promise<RenderablePdfDocument>;
  /** 中文：为当前页创建有界离屏画布。 */
  canvas(
    /** 中文：已经约束的输出像素宽度。 */
    width: number,
    /** 中文：已经约束的输出像素高度。 */
    height: number
  ): PageCanvas;
  /** 中文：复用方向校正和图像压缩入口。 */
  normalizeImage: typeof normalizeDocumentImage;
}

/** 中文：Worker 内的文件渲染 IO，不保存导入业务状态。 */
export interface DocumentPageRenderer {
  /** 中文：切换已校验文件，并释放旧 PDF。 */
  setInput(
    /** 中文：解析已成功的当前原始文件。 */
    input: DocumentInput,
    /** 中文：该文件解析阶段使用的本地资源等参数。 */
    options?: DocumentParseOptions
  ): Promise<void>;
  /** 中文：按从 1 开始的页号生成 OCR 输入。 */
  renderPage(
    /** 中文：从 1 开始的待识别页面号。 */
    pageNumber: number
  ): Promise<OcrImageInput>;
  /** 中文：释放缓存文档；线程终止也会回收全部资源。 */
  dispose(): Promise<void>;
}

// 中文：PDF.js 的图像缩放/分组也必须使用离屏画布，Worker 中没有 DOM。
class DocumentOffscreenCanvasFactory {
  /** 中文：为 PDF.js 内部图像缩放或分组创建像素画布。 */
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(width, height);
    return { canvas, context: canvas.getContext('2d') };
  }
  /** 中文：复用内部画布时同步设置新的像素宽高。 */
  reset(target: { canvas: OffscreenCanvas }, width: number, height: number) {
    target.canvas.width = width;
    target.canvas.height = height;
  }
  /** 中文：清空内部画布像素并释放调用方对绘制上下文的引用。 */
  destroy(target: {
    canvas: OffscreenCanvas | null;
    context: OffscreenCanvasRenderingContext2D | null;
  }) {
    if (target.canvas) target.canvas.width = target.canvas.height = 0;
    target.canvas = null;
    target.context = null;
  }
}

/** 中文：通过本地 PDF.js 打开文档，并将浏览器依赖适配为渲染 IO。 */
const loadPdf: DocumentPageRendererDependencies['loadPdf'] = async (
  bytes,
  options
) => {
  const { getDocument } = await loadDocumentPdfEngine();
  const task = getDocument({
    ...createPdfLoadOptions(bytes, options),
    CanvasFactory: DocumentOffscreenCanvasFactory,
  });
  try {
    const document = await task.promise;
    return {
      numPages: document.numPages,
      getPage: async pageNumber => {
        const page = await document.getPage(pageNumber);
        return {
          getViewport: options => page.getViewport(options),
          render: options =>
            page.render({
              canvas: null,
              canvasContext: options.canvasContext as CanvasRenderingContext2D,
              viewport: options.viewport as PageViewport,
            }),
          cleanup: () => page.cleanup(),
        };
      },
      destroy: () => task.destroy(),
    };
  } catch {
    await task.destroy();
    throw new DocumentParseError('document_corrupted');
  }
};

/**
 * 中文：创建延迟 PDF 渲染器，图片沿用公共方向归一化。
 * @param dependencies 页面解码、画布创建和图片归一化 IO。
 */
export const createDocumentPageRenderer = (
  dependencies: DocumentPageRendererDependencies = {
    loadPdf,
    canvas: (width, height) => new OffscreenCanvas(width, height),
    normalizeImage: normalizeDocumentImage,
  }
): DocumentPageRenderer => {
  let input: DocumentInput | undefined;
  let options: DocumentParseOptions = {};
  let pdf: Promise<RenderablePdfDocument> | undefined;
  /** 中文：文件替换或会话销毁时释放至多一个缓存 PDF。 */
  const release = async (): Promise<void> => {
    const current = pdf;
    pdf = undefined;
    if (current)
      await current.then(document => document.destroy()).catch(() => undefined);
  };
  return {
    async setInput(next, nextOptions = {}) {
      await release();
      input = next;
      options = nextOptions;
    },
    async renderPage(pageNumber) {
      if (!input || !Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new DocumentParseError('document_page_limit_exceeded');
      }
      const isPdf = input.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        if (pageNumber !== 1)
          throw new DocumentParseError('document_page_limit_exceeded');
        const mime = input.name.toLowerCase().endsWith('.png')
          ? 'image/png'
          : 'image/jpeg';
        return dependencies.normalizeImage(input.bytes, mime);
      }
      try {
        if (!pdf) pdf = dependencies.loadPdf(input.bytes, options);
        const document = await pdf;
        if (pageNumber > document.numPages)
          throw new DocumentParseError('document_page_limit_exceeded');
        const page = await document.getPage(pageNumber);
        let canvas: PageCanvas | undefined;
        try {
          const original = page.getViewport({ scale: 2 });
          const size = documentRasterSize(original.width, original.height);
          const viewport = page.getViewport({
            scale: (2 * size.width) / original.width,
          });
          canvas = dependencies.canvas(size.width, size.height);
          const context = canvas.getContext('2d');
          if (!context) throw new DocumentParseError('document_corrupted');
          await page.render({ canvasContext: context, viewport }).promise;
          const blob = await canvas.convertToBlob({ type: 'image/png' });
          return {
            image: new Uint8Array(await blob.arrayBuffer()),
            format: 'image/png',
            ...size,
            source: 'document',
          };
        } finally {
          page.cleanup();
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
        }
      } catch (error) {
        if (error instanceof DocumentParseError) throw error;
        throw new DocumentParseError('document_corrupted');
      }
    },
    async dispose() {
      input = undefined;
      await release();
    },
  };
};
