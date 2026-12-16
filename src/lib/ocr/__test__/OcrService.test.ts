// Unit tests for OCR service normalization and provider wiring.
import { describe, expect, it, vi } from 'vitest';

import type {
  OcrImageInput,
  OcrProvider,
  OcrProviderResult,
} from 'shared/ocr/types';

import { OcrService } from '../OcrService';

const baseInput: OcrImageInput = {
  image: new Uint8Array([1, 2, 3]),
  format: 'image/png',
  width: 1280,
  height: 720,
  source: 'system',
};

describe('OcrService', () => {
  it('normalizes missing fields from provider output', async () => {
    const provider: OcrProvider = {
      async recognize() {
        const result: OcrProviderResult = {
          blocks: [
            { text: 'First line', confidence: 0.9 },
            { text: 'Second line', confidence: 0.8 },
          ],
          language: 'en',
        };

        return result;
      },
    };
    const service = new OcrService(provider);
    const now = vi.spyOn(Date, 'now').mockReturnValue(456789);

    const output = await service.recognize(baseInput);

    expect(output.text).toBe('First line\nSecond line');
    expect(output.blocks).toHaveLength(2);
    expect(output.language).toBe('en');
    expect(output.createdAt).toBe(456789);
    expect(output.source).toBe('system');

    now.mockRestore();
  });

  it('passes through provider text and metadata', async () => {
    const provider: OcrProvider = {
      async recognize() {
        return {
          text: 'Provider text',
          blocks: [{ text: 'Ignored block' }],
          createdAt: 222,
          source: 'window',
        };
      },
    };
    const service = new OcrService(provider);

    const output = await service.recognize(baseInput);

    expect(output.text).toBe('Provider text');
    expect(output.blocks).toHaveLength(1);
    expect(output.createdAt).toBe(222);
    expect(output.source).toBe('window');
  });

  it('invokes provider with image input', async () => {
    const recognize = vi.fn<OcrProvider['recognize']>().mockResolvedValue({
      text: '',
      blocks: [],
    });
    const provider: OcrProvider = { recognize };
    const service = new OcrService(provider);

    await service.recognize(baseInput);

    expect(recognize).toHaveBeenCalledOnce();
    expect(recognize).toHaveBeenCalledWith(baseInput);
  });
});
