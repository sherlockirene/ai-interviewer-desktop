/** 中文：PP-OCRv6 检测框评分、扩框和透视裁剪，临时 WASM 对象均显式释放。 */
import { createRequire } from 'node:module';
import type * as OpenCv from '@techstark/opencv-js';
import type { OcrBoundingBox } from 'shared/ocr/types';
/** 中文：保留旋转四边形供识别裁剪，同时提供领域边框。 */
export interface TextBox extends OcrBoundingBox {
  /** 中文：左上、右上、右下、左下的原图坐标。 */ points: number[];
}
let ready: Promise<{ cv: typeof OpenCv }> | undefined;
const getCv = (): Promise<{ cv: typeof OpenCv }> =>
  (ready ??= new Promise(resolve => {
    const runtime = createRequire(import.meta.url)('@techstark/opencv-js');
    // 中文：Emscripten thenable 会回传自身，必须包装以避免 Promise 同化死循环。
    runtime.then((cv: typeof OpenCv) => resolve({ cv }));
  }));
/** 中文：使用官方阈值提取文本区域；仅处理单张检测概率图。 */
export const detectBoxes = async (
  /** 中文：检测概率平面。 */ data: Float32Array,
  /** 中文：概率平面宽度。 */ width: number,
  /** 中文：概率平面高度。 */ height: number,
  /** 中文：原始截图宽度。 */ originalWidth: number,
  /** 中文：原始截图高度。 */ originalHeight: number
): Promise<TextBox[]> => {
  if (data.length !== width * height || data.some(v => !Number.isFinite(v)))
    throw new Error('ocr_output_invalid');
  const { cv } = await getCv();
  const probability = cv.matFromArray(height, width, cv.CV_32FC1, data);
  const mask = cv.matFromArray(
    height,
    width,
    cv.CV_8UC1,
    Array.from(data, v => (v > 0.2 ? 255 : 0))
  );
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const boxes: TextBox[] = [];
  try {
    cv.findContours(
      mask,
      contours,
      hierarchy,
      cv.RETR_LIST,
      cv.CHAIN_APPROX_SIMPLE
    );
    for (let i = 0; i < Math.min(contours.size(), 3000); i++) {
      const contour = contours.get(i);
      const areaMask = cv.Mat.zeros(height, width, cv.CV_8UC1);
      const polygon = new cv.MatVector();
      try {
        const rect = cv.minAreaRect(contour);
        if (Math.min(rect.size.width, rect.size.height) < 3) continue;
        polygon.push_back(contour);
        cv.fillPoly(areaMask, polygon, new cv.Scalar(255));
        if (cv.mean(probability, areaMask)[0] < 0.45) continue;
        // 中文：对最小矩形按面积/周长扩张，保留倾斜方向和文字边缘。
        const distance =
          (rect.size.width * rect.size.height * 1.4) /
          (2 * (rect.size.width + rect.size.height));
        rect.size.width += 2 * distance;
        rect.size.height += 2 * distance;
        const vertices = cv.RotatedRect.points(rect).sort((a, b) => a.x - b.x);
        const left = vertices.slice(0, 2).sort((a, b) => a.y - b.y);
        const right = vertices.slice(2).sort((a, b) => a.y - b.y);
        const points = [left[0], right[0], right[1], left[1]].flatMap(point => [
          Math.max(
            0,
            Math.min(originalWidth - 1, (point.x / width) * originalWidth)
          ),
          Math.max(
            0,
            Math.min(originalHeight - 1, (point.y / height) * originalHeight)
          ),
        ]);
        const xs = points.filter((_, i) => i % 2 === 0);
        const ys = points.filter((_, i) => i % 2 === 1);
        boxes.push({
          points,
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
        });
      } finally {
        polygon.delete();
        areaMask.delete();
        contour.delete();
      }
    }
  } finally {
    probability.delete();
    mask.delete();
    contours.delete();
    hierarchy.delete();
  }
  // 中文：同一行从左到右，其他行从上到下，维持截图自然阅读顺序。
  return boxes.sort((a, b) =>
    Math.abs(a.y - b.y) < Math.min(a.height, b.height) / 2
      ? a.x - b.x
      : a.y - b.y
  );
};
/** 中文：将原始 RGB 截图按旋转框透视展开为单行像素。 */
export const cropTextBox = async (
  /** 中文：原始 RGB 字节。 */ pixels: Uint8Array,
  /** 中文：原图宽度。 */ width: number,
  /** 中文：原图高度。 */ height: number,
  /** 中文：检测阶段生成的四点框。 */ box: TextBox
): Promise<{ pixels: Uint8Array; width: number; height: number }> => {
  const { cv } = await getCv();
  const p = box.points;
  const distance = (a: number, b: number) =>
    Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1]);
  const w = Math.max(1, Math.round(Math.max(distance(0, 2), distance(6, 4))));
  const h = Math.max(1, Math.round(Math.max(distance(0, 6), distance(2, 4))));
  const src = cv.matFromArray(height, width, cv.CV_8UC3, pixels);
  const from = cv.matFromArray(4, 1, cv.CV_32FC2, p);
  const to = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0,
    0,
    w - 1,
    0,
    w - 1,
    h - 1,
    0,
    h - 1,
  ]);
  const transform = cv.getPerspectiveTransform(from, to);
  const dst = new cv.Mat();
  try {
    cv.warpPerspective(
      src,
      dst,
      transform,
      new cv.Size(w, h),
      cv.INTER_CUBIC,
      cv.BORDER_REPLICATE
    );
    return { pixels: Uint8Array.from(dst.data), width: w, height: h };
  } finally {
    src.delete();
    from.delete();
    to.delete();
    transform.delete();
    dst.delete();
  }
};
