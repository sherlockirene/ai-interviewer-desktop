import { describe, expect, it } from 'vitest';
import { compactSpeechSegments } from '../compactSpeechSegments';

describe('compactSpeechSegments', () => {
  it('removes long middle silence and keeps speech islands', () => {
    const speechA = new Int16Array(3200).fill(1600);
    const silence = new Int16Array(6400).fill(0);
    const speechB = new Int16Array(3200).fill(1700);
    const samples = new Int16Array(
      speechA.length + silence.length + speechB.length
    );
    samples.set(speechA, 0);
    samples.set(silence, speechA.length);
    samples.set(speechB, speechA.length + silence.length);

    const result = compactSpeechSegments(samples, {
      sampleRate: 16_000,
      channels: 1,
      windowMs: 10,
      minSpeechWindows: 2,
      minNoiseFloor: 80,
      enterMultiplier: 3.2,
      exitMultiplier: 2.3,
      paddingMs: 80,
    });

    expect(result.samples.length).toBeLessThan(samples.length);
    expect(result.stats.speechSegmentsCount).toBeGreaterThan(0);
    expect(result.stats.removedSilenceMs).toBeGreaterThan(0);
  });

  it('returns original samples when no speech segment detected', () => {
    const samples = new Int16Array(6400).fill(20);
    const result = compactSpeechSegments(samples, {
      sampleRate: 16_000,
      channels: 1,
      windowMs: 10,
      minSpeechWindows: 2,
      minNoiseFloor: 80,
      enterMultiplier: 3.2,
      exitMultiplier: 2.3,
      paddingMs: 80,
    });

    expect(result.samples.length).toBe(samples.length);
    expect(result.stats.speechSegmentsCount).toBe(0);
    expect(result.stats.removedSilenceMs).toBe(0);
  });
});
