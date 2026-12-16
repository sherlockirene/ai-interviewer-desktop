// 中文：合并 PDF 文字层与整页 OCR，保守保留来源并标记顺序可能不准确。
import { createDocumentPage } from 'lib/file/documentExtraction/pages';
import type { DocumentPage, DocumentTextBlock } from 'shared/documents/types';
import type { OcrBlock } from 'shared/ocr/types';

/** 中文：OCR 结果的图像尺寸和像素坐标，用于与 PDF 坐标对齐。 */
interface DocumentOcrGeometry {
  /** 中文：送入 OCR 的页面图像宽度，单位为像素。 */
  width: number;
  /** 中文：送入 OCR 的页面图像高度，单位为像素。 */
  height: number;
  /** 中文：Provider 返回的文本块及可选像素坐标。 */
  blocks: OcrBlock[];
}

/** 中文：仅文字和位置均可靠重叠时去除重复项。 */
export const mergeDocumentOcrPage = (
  /** 中文：原始文档的稳定身份。 */ documentId: string,
  /** 中文：尚待 OCR 的页面，可能包含既有文字层。 */ page: DocumentPage,
  /** 中文：统一 OCR 输出的整页文字。 */ ocrText: string,
  /** 中文：识别图尺寸和可选文字块坐标。 */ geometry?: DocumentOcrGeometry
): { page: DocumentPage; approximate: boolean } => {
  const original = page.blocks.filter(block => block.method !== 'ocr');
  if (original.length === 0 && page.method !== 'ocr' && page.text.trim()) {
    original.push(
      ...createDocumentPage(documentId, page.pageNumber, page.text, page.method)
        .blocks
    );
  }
  if (original.length === 0) {
    if (!ocrText.trim()) throw new Error('document_empty');
    return {
      page: createDocumentPage(
        documentId,
        page.pageNumber,
        ocrText.trim(),
        'ocr',
        'text'
      ),
      approximate: false,
    };
  }

  const normalize = (text: string) =>
    text.normalize('NFKC').replace(/\s+/g, '').trim();
  const hasValidBox = (box: DocumentTextBlock['boundingBox']) =>
    Boolean(
      box &&
        [box.x, box.y, box.width, box.height].every(Number.isFinite) &&
        box.x >= 0 &&
        box.y >= 0 &&
        box.width > 0 &&
        box.height > 0 &&
        box.x + box.width <= 1.01 &&
        box.y + box.height <= 1.01
    );
  const geometries =
    geometry && geometry.width > 0 && geometry.height > 0
      ? geometry.blocks
          .map(block => ({
            text: block.text.trim(),
            boundingBox: block.boundingBox
              ? {
                  x: block.boundingBox.x / geometry.width,
                  y: block.boundingBox.y / geometry.height,
                  width: block.boundingBox.width / geometry.width,
                  height: block.boundingBox.height / geometry.height,
                }
              : undefined,
          }))
          .filter(block => block.text)
      : [];
  const reliable =
    original.every(block => hasValidBox(block.boundingBox)) &&
    original.every((block, index) => {
      const currentY = block.boundingBox?.y;
      const previousY = original[index - 1]?.boundingBox?.y;
      return (
        index === 0 ||
        (currentY !== undefined &&
          previousY !== undefined &&
          currentY + 0.01 >= previousY)
      );
    }) &&
    geometries.length > 0 &&
    geometries.every(block => hasValidBox(block.boundingBox)) &&
    normalize(geometries.map(block => block.text).join('')) ===
      normalize(ocrText);
  const overlaps = (
    a: NonNullable<DocumentTextBlock['boundingBox']>,
    b: NonNullable<DocumentTextBlock['boundingBox']>
  ) => {
    const width = Math.max(
      0,
      Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
    );
    const height = Math.max(
      0,
      Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
    );
    return (
      width * height >= Math.min(a.width * a.height, b.width * b.height) * 0.6
    );
  };
  const candidates = reliable
    ? geometries
    : ocrText
        .split(/\n+/)
        .map(text => ({ text: text.trim(), boundingBox: undefined }))
        .filter(block => block.text);
  const additions: DocumentTextBlock[] = candidates
    .filter(
      candidate =>
        !reliable ||
        !original.some(
          block =>
            normalize(block.text) === normalize(candidate.text) &&
            block.boundingBox !== undefined &&
            candidate.boundingBox !== undefined &&
            overlaps(block.boundingBox, candidate.boundingBox)
        )
    )
    .map((candidate, index) => ({
      id: `${documentId}:${page.pageNumber}:ocr:${index + 1}`,
      pageNumber: page.pageNumber,
      text: candidate.text,
      method: 'ocr',
      ...(candidate.boundingBox ? { boundingBox: candidate.boundingBox } : {}),
    }));
  const blocks = [...original, ...additions];
  if (reliable)
    blocks.sort(
      (a, b) =>
        (a.boundingBox?.y ?? 0) - (b.boundingBox?.y ?? 0) ||
        (a.boundingBox?.x ?? 0) - (b.boundingBox?.x ?? 0)
    );
  return {
    page: {
      ...page,
      status: 'text',
      blocks,
      text: blocks.map(block => block.text).join('\n'),
    },
    approximate: true,
  };
};
