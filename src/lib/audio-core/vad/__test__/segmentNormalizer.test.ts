import { describe, expect, it } from 'vitest';
import { normalizeVadSegments } from '../postprocess/segmentNormalizer';

describe('normalizeVadSegments', () => {
  it('pads and merges overlapped segments', () => {
    const result = normalizeVadSegments({
      segments: [
        { startMs: 100, endMs: 160 },
        { startMs: 170, endMs: 220 },
      ],
      totalMs: 500,
      paddingMs: 20,
    });

    expect(result).toEqual([{ startMs: 80, endMs: 240 }]);
  });

  it('clamps to range and removes invalid segments', () => {
    const result = normalizeVadSegments({
      segments: [
        { startMs: -20, endMs: 10 },
        { startMs: 490, endMs: 560 },
        { startMs: 200, endMs: 200 },
      ],
      totalMs: 500,
      paddingMs: 10,
    });

    expect(result).toEqual([
      { startMs: 0, endMs: 20 },
      { startMs: 190, endMs: 210 },
      { startMs: 480, endMs: 500 },
    ]);
  });
});
