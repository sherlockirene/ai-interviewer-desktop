// Normalizes screenshot capture output for OCR input pipelines.
import type { OcrImageInput } from 'shared/ocr/types';

type ScreenshotPayload = {
  buffer: Uint8Array;
  format: OcrImageInput['format'];
  width: number;
  height: number;
  source?: OcrImageInput['source'];
};

/**
 * Ensures screenshot bytes are shaped as a normalized OCR image input.
 */
export const normalizeScreenshotInput = (
  payload: ScreenshotPayload,
): OcrImageInput => {
  return {
    image: payload.buffer,
    format: payload.format,
    width: payload.width,
    height: payload.height,
    source: payload.source ?? 'system',
  };
};
