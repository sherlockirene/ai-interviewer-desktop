// Unit tests for batchController runtime utilities.
import { describe, expect, it } from 'vitest';
import {
  applySentenceVadConfig,
  isChunkSpeechActive,
  normalizeChunkLevel,
  resolveMinSpeechMs,
  resolveWindowSeconds,
} from '../../capture/runtimeConfig';

describe('runtimeConfig', () => {
  it('resolves window seconds with defaults and clamping', () => {
    expect(resolveWindowSeconds(undefined)).toBe(60);
    expect(resolveWindowSeconds(5)).toBe(10);
    expect(resolveWindowSeconds(120)).toBe(60);
    expect(resolveWindowSeconds(33.7)).toBe(33);
    expect(resolveWindowSeconds(Number.NaN)).toBe(60);
  });

  it('resolves min speech ms with defaults and clamping', () => {
    expect(resolveMinSpeechMs(undefined)).toBe(300);
    expect(resolveMinSpeechMs(1)).toBe(100);
    expect(resolveMinSpeechMs(99_999)).toBe(10_000);
    expect(resolveMinSpeechMs(1200.6)).toBe(1200);
    expect(resolveMinSpeechMs(Number.NaN)).toBe(300);
  });

  it('applies sentence vad config to process environment keys', () => {
    applySentenceVadConfig({
      engine: 'silero',
      compactEnabled: false,
    });
    expect(process.env.AUDIO_VAD_ENGINE).toBe('silero');
    expect(process.env['audio.vad.engine']).toBe('silero');
    expect(process.env.AUDIO_VAD_COMPACT_ENABLED).toBe('false');
    expect(process.env['audio.vad.compact']).toBe('false');

    applySentenceVadConfig({
      engine: 'energy',
      compactEnabled: true,
    });
    expect(process.env.AUDIO_VAD_ENGINE).toBe('energy');
    expect(process.env['audio.vad.engine']).toBe('energy');
    expect(process.env.AUDIO_VAD_COMPACT_ENABLED).toBe('true');
    expect(process.env['audio.vad.compact']).toBe('true');
  });

  it('normalizes chunk levels into [0, 1]', () => {
    expect(
      normalizeChunkLevel({
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        data: new Int16Array(),
        timestamp: 0,
        source: 'system',
      })
    ).toBe(0);

    const lowLevel = normalizeChunkLevel({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      data: new Int16Array([100, -100, 80, -80]),
      timestamp: 0,
      source: 'system',
    });
    const highLevel = normalizeChunkLevel({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      data: new Int16Array([20_000, -20_000, 18_000, -18_000]),
      timestamp: 0,
      source: 'system',
    });

    expect(lowLevel).toBeGreaterThanOrEqual(0);
    expect(highLevel).toBeLessThanOrEqual(1);
    expect(highLevel).toBeGreaterThan(lowLevel);
  });

  it('classifies speech activity by configured threshold', () => {
    expect(isChunkSpeechActive(0.0599)).toBe(false);
    expect(isChunkSpeechActive(0.06)).toBe(true);
    expect(isChunkSpeechActive(0.5)).toBe(true);
  });
});
