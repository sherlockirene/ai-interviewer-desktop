import { describe, expect, it } from 'vitest';

import { PcmChunkBuffer } from '../pcmChunkBuffer';

const FORMAT_MONO = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16,
} as const;

const FORMAT_STEREO = {
  sampleRate: 16_000,
  channels: 2,
  bitDepth: 16,
} as const;

describe('PcmChunkBuffer', () => {
  it('aggregates smaller chunks to target frame size', () => {
    const buffer = new PcmChunkBuffer(() => 4);

    const first = buffer.push(new Int16Array([1, 2]), FORMAT_MONO, 2);
    expect(first).toEqual([]);

    const second = buffer.push(new Int16Array([3, 4]), FORMAT_MONO, 2);
    expect(second).toHaveLength(1);
    expect(Array.from(second[0].data)).toEqual([1, 2, 3, 4]);
    expect(second[0].format).toEqual(FORMAT_MONO);
  });

  it('flushes pending mono data before stereo data on format switch', () => {
    const buffer = new PcmChunkBuffer(() => 4);

    const first = buffer.push(new Int16Array([1, 2]), FORMAT_MONO, 2);
    expect(first).toEqual([]);

    const second = buffer.push(
      new Int16Array([5, 6, 7, 8]),
      FORMAT_STEREO,
      2
    );
    expect(second).toHaveLength(1);
    expect(Array.from(second[0].data)).toEqual([1, 2]);
    expect(second[0].format).toEqual(FORMAT_MONO);
  });

  it('uses fast-path after format switch when no pending samples remain', () => {
    const buffer = new PcmChunkBuffer(() => 4);

    const monoFast = new Int16Array([1, 2, 3, 4]);
    const monoResult = buffer.push(monoFast, FORMAT_MONO, 4);
    expect(monoResult).toHaveLength(1);
    expect(monoResult[0].data.buffer).toBe(monoFast.buffer);

    const stereoFast = new Int16Array([10, 11, 12, 13, 14, 15, 16, 17]);
    const stereoResult = buffer.push(stereoFast, FORMAT_STEREO, 4);
    expect(stereoResult).toHaveLength(1);
    expect(stereoResult[0].data.buffer).toBe(stereoFast.buffer);
    expect(stereoResult[0].format).toEqual(FORMAT_STEREO);
  });

  it('consumes high-volume buffered chunks without repeated shift operations', () => {
    const buffer = new PcmChunkBuffer(() => 4);
    const pending = (
      buffer as unknown as { pendingChunks: Int16Array[] }
    ).pendingChunks;
    let shiftCalls = 0;
    const originalShift = pending.shift;
    pending.shift = function patchedShift(): Int16Array | undefined {
      shiftCalls += 1;
      return originalShift.call(this) as Int16Array | undefined;
    };

    const emitted: Int16Array[] = [];
    try {
      for (let index = 0; index < 80; index += 1) {
        const chunks = buffer.push(new Int16Array([index]), FORMAT_MONO, 1);
        for (const chunk of chunks) {
          emitted.push(chunk.data);
        }
      }
      for (const chunk of buffer.flush()) {
        emitted.push(chunk.data);
      }
    } finally {
      pending.shift = originalShift;
    }

    const merged = new Int16Array(80);
    let offset = 0;
    for (const chunk of emitted) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    expect(Array.from(merged)).toEqual(
      Array.from({ length: 80 }, (_, index) => index)
    );
    expect(shiftCalls).toBe(0);
  });
});
