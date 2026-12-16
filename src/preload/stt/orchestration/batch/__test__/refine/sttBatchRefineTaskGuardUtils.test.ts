// Tests for stable-prefix guard applied to refine tasks.
import { describe, expect, it } from 'vitest';
import { applyStablePrefixGuard } from '../../refine/refineTaskGuard';

describe('refineTaskGuard', () => {
  it('keeps task unchanged when guard is bypassed', () => {
    const result = applyStablePrefixGuard({
      taskStartMs: 100,
      taskEndMs: 200,
      taskPcm: new Int16Array([1, 2, 3, 4]),
      stablePrefixEndMs: 180,
      sampleRate: 16_000,
      bypassGuard: true,
    });
    expect(result.skip).toBe(false);
    if (!result.skip) {
      expect(result.taskStartMs).toBe(100);
      expect(Array.from(result.taskPcm)).toEqual([1, 2, 3, 4]);
    }
  });

  it('skips task when fully inside stable prefix', () => {
    const result = applyStablePrefixGuard({
      taskStartMs: 100,
      taskEndMs: 150,
      taskPcm: new Int16Array([1, 2, 3, 4]),
      stablePrefixEndMs: 180,
      sampleRate: 16_000,
      bypassGuard: false,
    });
    expect(result.skip).toBe(true);
  });

  it('trims pcm when task overlaps stable prefix boundary', () => {
    const source = new Int16Array(16_000);
    const result = applyStablePrefixGuard({
      taskStartMs: 0,
      taskEndMs: 1000,
      taskPcm: source,
      stablePrefixEndMs: 500,
      sampleRate: 16_000,
      bypassGuard: false,
    });
    expect(result.skip).toBe(false);
    if (!result.skip) {
      expect(result.taskStartMs).toBe(500);
      expect(result.taskPcm.length).toBe(8_000);
    }
  });
});
