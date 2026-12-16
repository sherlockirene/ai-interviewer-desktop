// 中文：仅为可唯一匹配的水平 PDF 文字项附加归一化位置。
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import type { DocumentPage } from 'shared/documents/types';

/** 中文：用于判断文字坐标能否映射到页面图像的 PDF 页面信息。 */
interface PdfPageView {
  /** 中文：PDF 视图裁剪边界，依次为左、下、右、上。 */
  bounds: number[];
  /** 中文：页面顺时针旋转角度，非零时保守放弃位置映射。 */
  rotation: number;
}

/** 中文：位置不确定时不输出坐标，避免误删同文异位内容。 */
export const attachPdfTextBoxes = (
  /** 中文：按原始 PDF 阅读顺序提取出的页面。 */ page: DocumentPage,
  /** 中文：PDF.js 原始文字项。 */ items: TextItem[],
  /** 中文：页面视图边界及旋转角度。 */ view: PdfPageView
): DocumentPage => {
  const [left, bottom, right, top] = view.bounds;
  const width = right - left;
  const height = top - bottom;
  if (view.rotation % 360 !== 0 || width <= 0 || height <= 0) return page;
  const blocks = page.blocks.map(block => {
    const matches = items.filter(item => item.str.trim() === block.text.trim());
    if (matches.length !== 1) return block;
    const item = matches[0];
    const [a, b, c, d, x, y] = item.transform;
    const itemHeight = item.height || Math.abs(d);
    if (
      ![a, b, c, d, x, y, item.width, itemHeight].every(Number.isFinite) ||
      Math.abs(b) > 0.01 ||
      Math.abs(c) > 0.01 ||
      item.width <= 0 ||
      itemHeight <= 0
    )
      return block;
    const box = {
      x: (x - left) / width,
      y: (top - y - itemHeight) / height,
      width: item.width / width,
      height: itemHeight / height,
    };
    if (
      box.x < 0 ||
      box.y < 0 ||
      box.x + box.width > 1.01 ||
      box.y + box.height > 1.01
    )
      return block;
    return { ...block, boundingBox: box };
  });
  return { ...page, blocks };
};
