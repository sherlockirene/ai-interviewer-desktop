// 中文：PDF.js 逐页提取正文，保留扫描页/空白页并及时释放解析资源。
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import {
  DocumentParseError,
  throwIfDocumentCancelled,
} from 'shared/documents/errors';
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import type {
  DocumentPage,
  DocumentParseOptions,
} from 'shared/documents/types';
import { createDocumentPage } from './pages';
import { loadDocumentPdfEngine } from './pdfEngine';
import { orderPdfTextLines } from './pdfLayout';
import { createPdfLoadOptions } from './pdfLoadOptions';
import { attachPdfTextBoxes } from './pdfTextBoxes';

/**
 * 中文：读取真实 PDF 页；扫描页及同时含文字和图片的页需要 OCR。
 * @param bytes 经过格式校验的原始 PDF 字节。
 * @param documentId 原始内容摘要，用于生成稳定文本块身份。
 * @param options 页数上限和解析期间的取消信号。
 */
export const extractPdfPages = async (
  bytes: Uint8Array,
  documentId: string,
  options: DocumentParseOptions
): Promise<DocumentPage[]> => {
  const { getDocument, OPS } = await loadDocumentPdfEngine();
  throwIfDocumentCancelled(options.signal);
  const task = getDocument(createPdfLoadOptions(bytes, options));
  const cancel = (): void => {
    void task.destroy().catch(() => undefined);
  };
  options.signal?.addEventListener('abort', cancel, { once: true });
  try {
    const document = await task.promise;
    throwIfDocumentCancelled(options.signal);
    const requestedLimit = options.maxPages ?? DOCUMENT_IMPORT_POLICY.maxPages;
    const limit = Math.min(DOCUMENT_IMPORT_POLICY.maxPages, requestedLimit);
    if (document.numPages > limit) {
      throw new DocumentParseError('document_page_limit_exceeded');
    }
    const pages: DocumentPage[] = [];
    const imageOperations = new Set([
      OPS.paintImageXObject,
      OPS.paintImageXObjectRepeat,
      OPS.paintInlineImageXObject,
      OPS.paintInlineImageXObjectGroup,
      OPS.paintImageMaskXObject,
      OPS.paintImageMaskXObjectGroup,
      OPS.paintImageMaskXObjectRepeat,
    ]);
    const visibleOperations = new Set([
      OPS.stroke,
      OPS.closeStroke,
      OPS.fill,
      OPS.eoFill,
      OPS.fillStroke,
      OPS.eoFillStroke,
      OPS.closeFillStroke,
      OPS.closeEOFillStroke,
      OPS.shadingFill,
      OPS.paintImageXObject,
      OPS.paintImageXObjectRepeat,
      OPS.paintInlineImageXObject,
      OPS.paintInlineImageXObjectGroup,
      OPS.paintImageMaskXObject,
      OPS.paintImageMaskXObjectGroup,
      OPS.paintImageMaskXObjectRepeat,
      OPS.paintSolidColorImageMask,
    ]);
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      throwIfDocumentCancelled(options.signal);
      const page = await document.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        throwIfDocumentCancelled(options.signal);
        const items = content.items.filter(
          (item): item is TextItem => 'str' in item
        );
        const text = orderPdfTextLines(items).join('\n').trim();
        let status: DocumentPage['status'] = 'text';
        const operations = await page.getOperatorList();
        throwIfDocumentCancelled(options.signal);
        if (
          text &&
          operations.fnArray.some(operation => imageOperations.has(operation))
        ) {
          status = 'needs_ocr';
        } else if (!text) {
          const visible = operations.fnArray.some(
            (operation, index) =>
              visibleOperations.has(operation) ||
              (operation === OPS.constructPath &&
                visibleOperations.has(operations.argsArray[index][0] as number))
          );
          status = visible ? 'needs_ocr' : 'blank';
        }
        pages.push(
          attachPdfTextBoxes(
            createDocumentPage(documentId, pageNumber, text, 'pdf', status),
            items,
            { bounds: page.view, rotation: page.rotate }
          )
        );
      } finally {
        page.cleanup();
      }
    }
    return pages;
  } catch (error) {
    throwIfDocumentCancelled(options.signal);
    if (error instanceof DocumentParseError) throw error;
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new DocumentParseError('document_encrypted');
    }
    throw new DocumentParseError('document_corrupted');
  } finally {
    options.signal?.removeEventListener('abort', cancel);
    await task.destroy().catch(() => undefined);
  }
};
