import { describe, expect, it } from 'vitest';
import {
  classifyRefineReplacePatchKind,
  resolveRefineCloudRangeMs,
  resolveStablePrefixBoundaryMs,
  toMsFromSamples,
} from '../../shared/math';

describe('math', () => {
  it('classifies unchanged for equal arrays', () => {
    const samples = new Int16Array([1, 2, 3, 4]);
    expect(
      classifyRefineReplacePatchKind({
        inputSamples: samples,
        outputSamples: new Int16Array([1, 2, 3, 4]),
        sampleRate: 16_000,
      })
    ).toBe('unchanged');
  });

  it('classifies drop for significant shrink', () => {
    expect(
      classifyRefineReplacePatchKind({
        inputSamples: new Int16Array(16_000),
        outputSamples: new Int16Array(800),
        sampleRate: 16_000,
      })
    ).toBe('drop');
  });

  it('resolves cloud range from before/after samples', () => {
    expect(
      resolveRefineCloudRangeMs({
        beforeTotalSamples: 32_000,
        afterTotalSamples: 33_600,
        segmentSamples: 1_600,
        sampleRate: 16_000,
      })
    ).toEqual({
      startMs: 2_000,
      endMs: 2_100,
    });
  });

  it('resolves stable boundary for replace and drop', () => {
    expect(
      resolveStablePrefixBoundaryMs(
        {
          kind: 'replace',
          startMs: 1_000,
          endMs: 2_000,
          samples: new Int16Array(8_000),
        },
        16_000
      )
    ).toBe(1_500);
    expect(
      resolveStablePrefixBoundaryMs(
        {
          kind: 'drop',
          startMs: 1_000,
          endMs: 2_000,
        },
        16_000
      )
    ).toBe(1_000);
  });

  it('converts samples to ms', () => {
    expect(toMsFromSamples(16_000, 16_000)).toBe(1_000);
  });
});
