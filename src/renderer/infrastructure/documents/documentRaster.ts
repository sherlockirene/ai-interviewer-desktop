// 中文：文档图片使用统一有界位图，方向校正交给浏览器解码器。
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import type { OcrImageInput } from 'shared/ocr/types';

/** 中文：归一化用的可释放位图。 */
interface RasterBitmap {
  /** 中文：已校正方向的宽度。 */ width: number;
  /** 中文：已校正方向的高度。 */ height: number;
  /** 中文：释放解码内存。 */ close(): void;
}
/** 中文：可替换的浏览器图像 IO。 */
interface RasterDependencies {
  /** 中文：按 EXIF 方向解码。 */ decode: (
    blob: Blob,
    options: ImageBitmapOptions
  ) => Promise<RasterBitmap>;
  /** 中文：创建离屏画布。 */ canvas: (
    width: number,
    height: number
  ) => {
    getContext: (kind: '2d') => {
      drawImage: (
        image: RasterBitmap,
        x: number,
        y: number,
        width: number,
        height: number
      ) => void;
    } | null;
    convertToBlob: (options: { type: string }) => Promise<Blob>;
  };
}
/** 中文：由原始页尺寸计算有界 OCR 输出尺寸，不放大小图片。 */
export const documentRasterSize = (
  /** 中文：原始像素宽度。 */ width: number,
  /** 中文：原始像素高度。 */ height: number
) => {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    throw Object.assign(new Error('document_corrupted'), {
      reason: 'document_corrupted',
    });
  const scale = Math.min(
    1,
    DOCUMENT_IMPORT_POLICY.maxImageEdge / Math.max(width, height),
    Math.sqrt(DOCUMENT_IMPORT_POLICY.maxImagePixels / (width * height))
  );
  return {
    width: Math.max(1, Math.floor(width * scale + 1e-8)),
    height: Math.max(1, Math.floor(height * scale + 1e-8)),
  };
};
/** 中文：方向校正并压缩图像后交给现有 OCR，所有路径均释放位图。 */
export const normalizeDocumentImage = async (
  /** 中文：原始图像文件字节。 */ bytes: Uint8Array,
  /** 中文：已校验的图像格式。 */ mimeType: string,
  /** 中文：生产默认浏览器解码与离屏画布；测试仅替换 IO。 */ dependencies: RasterDependencies = {
    decode: (blob, options) => createImageBitmap(blob, options),
    canvas: (width, height) =>
      new OffscreenCanvas(width, height) as unknown as ReturnType<
        RasterDependencies['canvas']
      >,
  }
): Promise<OcrImageInput> => {
  const bitmap = await dependencies.decode(
    new Blob([bytes.slice().buffer], { type: mimeType }),
    { imageOrientation: 'from-image' }
  );
  try {
    const { width, height } = documentRasterSize(bitmap.width, bitmap.height);
    const canvas = dependencies.canvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('document_corrupted');
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return {
      image: new Uint8Array(await blob.arrayBuffer()),
      format: 'image/png',
      width,
      height,
      source: 'file',
    };
  } finally {
    bitmap.close();
  }
};
