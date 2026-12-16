import { describe, expect, it } from 'vitest';
import {
  decodePcm16FromWav,
  extractPcmByRangeMs,
  extractPcmForRange,
  pruneTimelineChunks,
  type TimelineChunk,
} from '../../shared/audioTimeline';

const createTestWavPcm16 = (samples: Int16Array): Uint8Array => {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, 36 + dataSize, true);
  bytes.set([0x57, 0x41, 0x56, 0x45], 8);
  bytes.set([0x66, 0x6d, 0x74, 0x20], 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16_000, true);
  view.setUint32(28, 32_000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  bytes.set([0x64, 0x61, 0x74, 0x61], 36);
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(44 + i * 2, samples[i] ?? 0, true);
  }
  return bytes;
};

describe('audioTimeline', () => {
  it('decodes pcm from wav bytes', () => {
    const decoded = decodePcm16FromWav(createTestWavPcm16(new Int16Array([1, 2, 3])));
    expect(Array.from(decoded)).toEqual([1, 2, 3]);
  });

  it('extracts pcm by timeline range', () => {
    const chunks: TimelineChunk[] = [
      { startMs: 0, endMs: 10, samples: new Int16Array([1, 2, 3, 4]) },
      { startMs: 10, endMs: 20, samples: new Int16Array([5, 6, 7, 8]) },
    ];
    const extracted = extractPcmForRange(chunks, 5, 15);
    expect(extracted.length).toBeGreaterThan(0);
  });

  it('prunes timeline chunks outside max window', () => {
    const chunks: TimelineChunk[] = [
      { startMs: 0, endMs: 100, samples: new Int16Array([1]) },
      { startMs: 100, endMs: 200, samples: new Int16Array([2]) },
      { startMs: 200, endMs: 300, samples: new Int16Array([3]) },
    ];
    pruneTimelineChunks(chunks, 120);
    expect(chunks[0]?.startMs).toBe(100);
  });

  it('prunes timeline chunks without repeated shift operations', () => {
    const chunks: TimelineChunk[] = [];
    for (let index = 0; index < 80; index += 1) {
      chunks.push({
        startMs: index * 100,
        endMs: (index + 1) * 100,
        samples: new Int16Array([index]),
      });
    }
    let shiftCalls = 0;
    const originalShift = chunks.shift;
    chunks.shift = function patchedShift(): TimelineChunk | undefined {
      shiftCalls += 1;
      return originalShift.call(this) as TimelineChunk | undefined;
    };
    try {
      pruneTimelineChunks(chunks, 1_200);
    } finally {
      chunks.shift = originalShift;
    }
    expect(chunks[0]?.startMs).toBe(6_700);
    expect(shiftCalls).toBe(0);
  });

  it('extracts pcm by ms range on raw sample array', () => {
    const samples = new Int16Array(16_000);
    const range = extractPcmByRangeMs({
      samples,
      sampleRate: 16_000,
      startMs: 250,
      endMs: 750,
    });
    expect(range.length).toBe(8_000);
  });
});
