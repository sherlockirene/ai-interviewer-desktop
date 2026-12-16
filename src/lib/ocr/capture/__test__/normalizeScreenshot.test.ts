// Unit tests for screenshot normalization helpers.
import { describe, expect, it } from 'vitest';

import { normalizeScreenshotInput } from '../normalizeScreenshot';

describe('normalizeScreenshotInput', () => {
  it('defaults source to system when missing', () => {
    const result = normalizeScreenshotInput({
      buffer: new Uint8Array([1, 2, 3]),
      format: 'image/png',
      width: 10,
      height: 20,
    });

    expect(result).toEqual({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png',
      width: 10,
      height: 20,
      source: 'system',
    });
  });

  it('preserves provided source', () => {
    const result = normalizeScreenshotInput({
      buffer: new Uint8Array([9, 8, 7]),
      format: 'image/jpeg',
      width: 1,
      height: 2,
      source: 'window',
    });

    expect(result.source).toBe('window');
  });
});
