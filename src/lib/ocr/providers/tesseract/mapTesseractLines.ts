// Maps Tesseract OCR line output into shared OCR blocks.
import type { OcrBlock } from 'shared/ocr/types';

export type TesseractLine = {
  text: string;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
  confidence?: number;
};

/**
 * Maps Tesseract line output into OCR blocks while preserving geometry.
 */
export const mapTesseractLinesToBlocks = (
  lines?: TesseractLine[],
): OcrBlock[] => {
  if (!lines?.length) {
    return [];
  }

  return lines.map((line) => {
    const bbox = line.bbox
      ? {
          x: line.bbox.x0,
          y: line.bbox.y0,
          width: Math.max(0, line.bbox.x1 - line.bbox.x0),
          height: Math.max(0, line.bbox.y1 - line.bbox.y0),
        }
      : undefined;

    return {
      text: line.text,
      boundingBox: bbox,
      confidence: line.confidence,
    };
  });
};
