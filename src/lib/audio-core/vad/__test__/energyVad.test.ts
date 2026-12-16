import { describe, expect, it } from 'vitest';
import { detectEnergyVadSegments } from '../providers/energy/energyVadDetector';

describe('detectEnergyVadSegments', () => {
  it('ignores transient spike and finds sustained speech start', () => {
    const leadingNoise = new Int16Array(3200).fill(0);
    leadingNoise[0] = 1500;
    const speech = new Int16Array(2400).fill(1800);
    const samples = new Int16Array(leadingNoise.length + speech.length);
    samples.set(leadingNoise, 0);
    samples.set(speech, leadingNoise.length);

    const result = detectEnergyVadSegments(samples, {
      sampleRate: 16000,
      channels: 1,
      windowMs: 10,
      minSpeechWindows: 2,
      minNoiseFloor: 80,
      enterMultiplier: 3.2,
      exitMultiplier: 2.3,
    });

    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.segments[0]?.startMs).toBeGreaterThanOrEqual(200);
  });

  it('returns no speech when energy remains below threshold', () => {
    const samples = new Int16Array(6400).fill(40);

    const result = detectEnergyVadSegments(samples, {
      sampleRate: 16000,
      channels: 1,
      windowMs: 10,
      minSpeechWindows: 2,
      minNoiseFloor: 80,
      enterMultiplier: 3.2,
      exitMultiplier: 2.3,
    });

    expect(result.segments).toEqual([]);
    expect(result.enterThreshold).toBe(256);
  });
});
