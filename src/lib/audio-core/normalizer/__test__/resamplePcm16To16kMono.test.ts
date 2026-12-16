import { describe, expect, it } from 'vitest';
import { resamplePcm16To16kMono } from '../resamplePcm16To16kMono';

describe('resamplePcm16To16kMono', () => {
  it('keeps mono 16k shape while preserving format contract', () => {
    const chunk = {
      data: new Int16Array([0, 1000, -1000, 2000]),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
      timestamp: 1,
      source: 'system' as const,
    };

    const result = resamplePcm16To16kMono(chunk);
    expect(result.chunk.format).toEqual({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
    });
    expect(Array.from(result.chunk.data)).toEqual(Array.from(chunk.data));
    expect(result.inputFrames).toBe(4);
    expect(result.outputFrames).toBe(4);
    expect(result.droppedFrames).toBe(0);
  });

  it('downsamples 32k stereo to 16k mono', () => {
    const chunk = {
      data: new Int16Array([
        1000,
        3000,
        3000,
        5000,
        5000,
        7000,
        7000,
        9000,
      ]),
      format: { sampleRate: 32_000, channels: 2, bitDepth: 16 as const },
      timestamp: 1,
      source: 'device' as const,
    };

    const result = resamplePcm16To16kMono(chunk);
    expect(result.chunk.format).toEqual({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
    });
    expect(result.inputFrames).toBe(4);
    expect(result.outputFrames).toBe(2);
    expect(result.droppedFrames).toBe(2);
    expect(result.chunk.data.length).toBe(2);
    expect(result.chunk.data[0]).toBe(2000);
  });
});
