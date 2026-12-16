import { describe, expect, it } from 'vitest';
import { computeWaveformBinsFromPcm } from '../../shared/waveformBins';

describe('computeWaveformBinsFromPcm', () => {
  it('returns all-zero bins when pcm is empty', () => {
    const bins = computeWaveformBinsFromPcm({
      pcm: new Int16Array(),
      sampleRate: 16000,
      channels: 1,
      windowSeconds: 60,
      binCount: 48,
    });
    expect(bins).toHaveLength(48);
    expect(bins.every(value => value === 0)).toBe(true);
  });

  it('maps short buffered audio to left-side bins', () => {
    const pcm = new Int16Array(16000);
    pcm.fill(12000);
    const bins = computeWaveformBinsFromPcm({
      pcm,
      sampleRate: 16000,
      channels: 1,
      windowSeconds: 60,
      binCount: 48,
    });
    const leftEnergy = bins.slice(0, 8).some(value => value > 0);
    const rightEnergy = bins.slice(10).some(value => value > 0);
    expect(leftEnergy).toBe(true);
    expect(rightEnergy).toBe(false);
  });

  it('keeps non-zero bin when pcm has audible samples in overlap range', () => {
    const pcm = new Int16Array(4000);
    for (let index = 0; index < pcm.length; index += 1) {
      pcm[index] = index % 2 === 0 ? 9000 : -9000;
    }
    const bins = computeWaveformBinsFromPcm({
      pcm,
      sampleRate: 16000,
      channels: 1,
      windowSeconds: 60,
      binCount: 48,
    });
    expect(bins.some(value => value > 0)).toBe(true);
  });
});
