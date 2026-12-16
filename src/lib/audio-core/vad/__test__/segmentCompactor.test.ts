import { describe, expect, it } from 'vitest';
import { compactSamplesBySegments } from '../postprocess/segmentCompactor';

describe('compactSamplesBySegments', () => {
  it('keeps only compacted segment ranges', () => {
    const samples = new Int16Array(1000);
    const result = compactSamplesBySegments({
      samples,
      sampleRate: 1000,
      channels: 1,
      segments: [
        { startMs: 100, endMs: 200 },
        { startMs: 300, endMs: 400 },
      ],
      trimLeadingSilence: true,
      compactEnabled: true,
    });

    expect(result.samples.length).toBe(200);
    expect(result.speechMs).toBe(200);
    expect(result.removedSilenceMs).toBe(800);
  });

  it('keeps full samples when trim is disabled', () => {
    const samples = new Int16Array(500);
    const result = compactSamplesBySegments({
      samples,
      sampleRate: 1000,
      channels: 1,
      segments: [{ startMs: 100, endMs: 200 }],
      trimLeadingSilence: false,
      compactEnabled: true,
    });

    expect(result.samples.length).toBe(500);
    expect(result.speechMs).toBe(500);
    expect(result.removedSilenceMs).toBe(0);
  });
});
