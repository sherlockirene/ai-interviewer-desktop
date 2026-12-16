// Unit tests for debug refine stable-prefix extraction helpers.
import { describe, expect, it } from 'vitest';
import { createTestWavPcm16 } from '../testkit/batchController.testkit';
import { resolveDebugStableRefineSlice } from '../../refine/refineDebugSlice';

describe('refineDebugSlice', () => {
  it('returns empty_audio for missing or undecodable snapshot', () => {
    const missing = resolveDebugStableRefineSlice({
      snapshot: null,
      stablePrefixEndMs: 1000,
      sampleRate: 16_000,
    });
    const undecodable = resolveDebugStableRefineSlice({
      snapshot: {
        audio: new Uint8Array([1, 2, 3]),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'system',
      },
      stablePrefixEndMs: 1000,
      sampleRate: 16_000,
    });

    expect(missing).toEqual({ ok: false, reason: 'empty_audio' });
    expect(undecodable).toEqual({ ok: false, reason: 'empty_audio' });
  });

  it('returns no_stable_audio when stable prefix is empty', () => {
    const result = resolveDebugStableRefineSlice({
      snapshot: {
        audio: createTestWavPcm16(new Int16Array(16_000)),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'system',
      },
      stablePrefixEndMs: 0,
      sampleRate: 16_000,
    });

    expect(result).toEqual({ ok: false, reason: 'no_stable_audio' });
  });

  it('returns stable prefix pcm clipped by available duration', () => {
    const samples = new Int16Array(16_000 * 2);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = i % 1024;
    }
    const result = resolveDebugStableRefineSlice({
      snapshot: {
        audio: createTestWavPcm16(samples),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'system',
      },
      stablePrefixEndMs: 1_500,
      sampleRate: 16_000,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('Expected stable slice');
    }
    expect(result.stableEndMs).toBe(1_500);
    expect(result.stablePcm.length).toBe(24_000);
    expect(result.stablePcm[0]).toBe(samples[0]);
  });
});
