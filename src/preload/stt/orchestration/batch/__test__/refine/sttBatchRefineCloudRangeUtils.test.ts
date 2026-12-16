// Tests for cloud range resolution used by refine enqueue.
import { describe, expect, it, vi } from 'vitest';
import { resolveRefineCloudRange } from '../../refine/refineCloudRange';

describe('refineCloudRange', () => {
  it('uses explicit range when provided', () => {
    const appendSegment = vi.fn();
    const result = resolveRefineCloudRange({
      inputRange: { startMs: 10.2, endMs: 20.9 },
      appendToCloud: false,
      inputPcmLength: 100,
      sampleRate: 16_000,
      stablePrefixEndMs: 50,
      getCloudTotalSamples: () => 10_000,
      appendSegment,
    });

    expect(result.cloudRangeMs).toEqual({ startMs: 10, endMs: 20 });
    expect(result.nextStablePrefixEndMs).toBe(50);
    expect(appendSegment).not.toHaveBeenCalled();
  });

  it('appends to cloud and adjusts stable prefix when samples are dropped', () => {
    const appendSegment = vi.fn();
    const totals = [1000, 1400];
    const result = resolveRefineCloudRange({
      appendToCloud: true,
      inputPcmLength: 800,
      sampleRate: 1000,
      stablePrefixEndMs: 500,
      getCloudTotalSamples: () => totals.shift() ?? 0,
      appendSegment,
    });

    expect(appendSegment).toHaveBeenCalledTimes(1);
    expect(result.cloudRangeMs).toEqual({ startMs: 1000, endMs: 1400 });
    expect(result.nextStablePrefixEndMs).toBe(100);
  });

  it('uses track totals when append mode is disabled', () => {
    const appendSegment = vi.fn();
    const result = resolveRefineCloudRange({
      appendToCloud: false,
      inputPcmLength: 500,
      sampleRate: 1000,
      stablePrefixEndMs: 0,
      getCloudTotalSamples: () => 1500,
      appendSegment,
    });

    expect(result.cloudRangeMs).toEqual({ startMs: 1000, endMs: 1500 });
    expect(result.nextStablePrefixEndMs).toBe(0);
    expect(appendSegment).not.toHaveBeenCalled();
  });
});
