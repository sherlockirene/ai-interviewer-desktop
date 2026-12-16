// Unit tests for Tesseract OCR provider helpers.
import { describe, expect, it } from 'vitest';

import { mapTesseractLinesToBlocks } from '../tesseract/mapTesseractLines';

describe('mapTesseractLinesToBlocks', () => {
  it('maps line bounding boxes into OCR blocks', () => {
    const blocks = mapTesseractLinesToBlocks([
      {
        text: 'Hello',
        bbox: { x0: 10, y0: 20, x1: 110, y1: 60 },
        confidence: 0.92,
      },
    ]);

    expect(blocks).toEqual([
      {
        text: 'Hello',
        boundingBox: { x: 10, y: 20, width: 100, height: 40 },
        confidence: 0.92,
      },
    ]);
  });

  it('handles missing lines', () => {
    expect(mapTesseractLinesToBlocks()).toEqual([]);
  });
});
