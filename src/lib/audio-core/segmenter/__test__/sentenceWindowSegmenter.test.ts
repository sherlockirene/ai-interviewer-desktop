import { describe, expect, it } from 'vitest';
import { segmentSentenceWindowSamples } from '../sentenceWindowSegmenter';

const format = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16 as const,
};

describe('segmentSentenceWindowSamples', () => {
  it('falls back to original samples when trim finds no speech', () => {
    const samples = new Int16Array(1600).fill(100);

    const result = segmentSentenceWindowSamples(samples, format, {
      trimLeadingSilence: true,
    });

    expect(result.samples).not.toBeNull();
    expect(result.samples?.length).toBe(samples.length);
  });

  it('returns null when minSpeech threshold is not met', () => {
    const samples = new Int16Array(1600).fill(1200);

    const result = segmentSentenceWindowSamples(samples, format, {
      trimLeadingSilence: true,
      minSpeechMs: 300,
    });

    expect(result.samples).toBeNull();
  });

  it('emits vad stats when compact mode can remove middle silence', () => {
    process.env.AUDIO_VAD_COMPACT_ENABLED = 'true';

    const speechA = new Int16Array(3200).fill(1500);
    const silence = new Int16Array(8000).fill(0);
    const speechB = new Int16Array(3200).fill(1600);
    const merged = new Int16Array(
      speechA.length + silence.length + speechB.length
    );
    merged.set(speechA, 0);
    merged.set(silence, speechA.length);
    merged.set(speechB, speechA.length + silence.length);

    const result = segmentSentenceWindowSamples(merged, format, {
      trimLeadingSilence: true,
    });

    process.env.AUDIO_VAD_COMPACT_ENABLED = undefined;

    expect(result.samples).not.toBeNull();
    expect(result.samples?.length ?? 0).toBeLessThan(merged.length);
    expect(result.vadStats?.speechSegmentsCount ?? 0).toBeGreaterThan(0);
  });
});
