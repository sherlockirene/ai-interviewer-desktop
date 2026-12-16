// Unit tests for fallback refine slice selection.
import { describe, expect, it } from 'vitest';
import { resolveFallbackRefinePcm } from '../../refine/refineFallbackSlice';

describe('refineFallbackSlice', () => {
  it('returns null when buffered seconds is below minimum threshold', () => {
    const result = resolveFallbackRefinePcm({
      bufferedSeconds: 0.5,
      minUnrefinedSec: 1,
      tailPcm: new Int16Array([1, 2, 3]),
    });

    expect(result).toBeNull();
  });

  it('returns null when tail pcm is empty or missing', () => {
    const empty = resolveFallbackRefinePcm({
      bufferedSeconds: 2,
      minUnrefinedSec: 1,
      tailPcm: null,
    });
    const missing = resolveFallbackRefinePcm({
      bufferedSeconds: 2,
      minUnrefinedSec: 1,
      tailPcm: new Int16Array(),
    });

    expect(empty).toBeNull();
    expect(missing).toBeNull();
  });

  it('returns tail pcm directly when threshold is satisfied', () => {
    const tailPcm = new Int16Array([1, 2, 3, 4, 5]);
    const result = resolveFallbackRefinePcm({
      bufferedSeconds: 10,
      minUnrefinedSec: 1,
      tailPcm,
    });

    expect(result).not.toBeNull();
    expect(Array.from(result ?? [])).toEqual([1, 2, 3, 4, 5]);
  });
});
