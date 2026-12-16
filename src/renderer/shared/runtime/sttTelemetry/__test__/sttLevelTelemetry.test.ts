import { describe, expect, it } from 'vitest';
import {
  buildSttLevelSignature,
  quantizeSttLevel,
  resolveSpeechActive,
} from '../sttLevelTelemetry';

describe('sttLevelTelemetry', () => {
  it('quantizes level to two decimals and clamps into [0, 1]', () => {
    expect(quantizeSttLevel(0.123)).toBe(0.12);
    expect(quantizeSttLevel(0.129)).toBe(0.13);
    expect(quantizeSttLevel(-2)).toBe(0);
    expect(quantizeSttLevel(2)).toBe(1);
  });

  it('resolves speech activity from payload value first', () => {
    expect(resolveSpeechActive({ speechActive: true, level: 0 })).toBe(true);
    expect(resolveSpeechActive({ speechActive: false, level: 1 })).toBe(false);
  });

  it('falls back to level threshold when speechActive is missing', () => {
    expect(resolveSpeechActive({ level: 0.14 })).toBe(false);
    expect(resolveSpeechActive({ level: 0.15 })).toBe(true);
  });

  it('builds stable signatures with and without bufferedSeconds', () => {
    expect(
      buildSttLevelSignature({
        level: 0.32,
        speechActive: true,
      })
    ).toBe('0.32|none|1|idle:none');
    expect(
      buildSttLevelSignature({
        level: 0.32,
        speechActive: true,
        bufferedSeconds: 5.4,
      })
    ).toBe('0.32|5.4|none|1|idle:none');
  });

  it('includes refine patch in signature when present', () => {
    expect(
      buildSttLevelSignature({
        level: 0.4,
        speechActive: true,
        bufferedSeconds: 8,
        cloudBufferedSeconds: 7.5,
        stableBufferedSeconds: 6.2,
        refineState: 'patched',
        refinePatch: {
          kind: 'tighten',
          startMs: 1200,
          endMs: 2400,
        },
      })
    ).toBe('0.4|8|7.5|6.2|0|none|1|patched:tighten:1200:2400');
  });

  it('includes refine patch seq in signature when present', () => {
    expect(
      buildSttLevelSignature({
        level: 0.4,
        speechActive: true,
        bufferedSeconds: 8,
        cloudBufferedSeconds: 7.5,
        stableBufferedSeconds: 6.2,
        refineState: 'patched',
        refinePatch: {
          kind: 'tighten',
          startMs: 1200,
          endMs: 2400,
          seq: 7,
        },
      })
    ).toBe('0.4|8|7.5|6.2|0|none|1|patched:tighten:1200:2400:7');
  });

  it('includes waveform bins in signature', () => {
    expect(
      buildSttLevelSignature({
        level: 0.4,
        speechActive: true,
        bufferedSeconds: 8,
        cloudBufferedSeconds: 7.5,
        stableBufferedSeconds: 6.2,
        waveformBins: [0, 0.1234, 0.8],
      })
    ).toBe('0.4|8|7.5|6.2|0|0,0.12,0.8|1|idle:none');
  });
});
