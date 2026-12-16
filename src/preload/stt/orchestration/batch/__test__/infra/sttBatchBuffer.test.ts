// Unit tests for snapshot/trim logic in buffer.
import { describe, expect, it } from 'vitest';

import { SttBatchBuffer } from '../../infra/buffer';

const format = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16 as const,
};

describe('SttBatchBuffer', () => {
  it('trims leading silence even with a transient spike', () => {
    const buffer = new SttBatchBuffer(60);
    const spikeAndSilence = [800, ...new Int16Array(3199).fill(0)];
    const sustainedSpeech = new Int16Array(2000).fill(1200);
    const merged = new Int16Array(
      spikeAndSilence.length + sustainedSpeech.length
    );
    merged.set(spikeAndSilence, 0);
    merged.set(sustainedSpeech, spikeAndSilence.length);

    buffer.append({
      data: merged,
      format,
      source: 'system',
      timestamp: Date.now(),
    });

    const snapshot = buffer.getCommitSnapshot({
      trimLeadingSilence: true,
    });

    expect(snapshot).not.toBeNull();
    if (!snapshot) {
      throw new Error('snapshot should not be null');
    }
    const view = new DataView(snapshot.audio.buffer);
    const firstSample = view.getInt16(44, true);
    expect(firstSample).toBe(1200);
  });

  it('falls back to raw window when trim removes all samples', () => {
    const buffer = new SttBatchBuffer(60);
    buffer.append({
      data: new Int16Array(1600).fill(100),
      format,
      source: 'system',
      timestamp: Date.now(),
    });

    const snapshot = buffer.getCommitSnapshot({
      trimLeadingSilence: true,
    });

    expect(snapshot).not.toBeNull();
  });

  it('enforces minSpeechMs threshold on commit snapshot', () => {
    const buffer = new SttBatchBuffer(60);
    // 1600 samples = 100ms at 16kHz mono.
    buffer.append({
      data: new Int16Array(1600).fill(1000),
      format,
      source: 'system',
      timestamp: Date.now(),
    });

    const snapshot = buffer.getCommitSnapshot({
      minSpeechMs: 300,
    });

    expect(snapshot).toBeNull();
  });

  it('keeps only maxSeconds window after pruning', () => {
    const buffer = new SttBatchBuffer(1);
    buffer.append({
      data: new Int16Array(16_000).fill(1),
      format,
      source: 'system',
      timestamp: Date.now(),
    });
    buffer.append({
      data: new Int16Array(16_000).fill(2),
      format,
      source: 'system',
      timestamp: Date.now(),
    });

    expect(buffer.getBufferedSeconds()).toBeCloseTo(1, 3);
    const snapshot = buffer.getSnapshot();
    expect(snapshot).not.toBeNull();
    if (!snapshot) {
      throw new Error('snapshot should not be null');
    }
    const view = new DataView(snapshot.audio.buffer);
    const firstSample = view.getInt16(44, true);
    expect(firstSample).toBe(2);
  });

  it('prunes overflowed chunks without repeated shift operations', () => {
    const buffer = new SttBatchBuffer(60);
    for (let index = 0; index < 80; index += 1) {
      buffer.append({
        data: new Int16Array(1600).fill(index),
        format,
        source: 'system',
        timestamp: Date.now(),
      });
    }

    const chunkStore = (buffer as unknown as { chunks: Int16Array[] }).chunks;
    let shiftCalls = 0;
    const originalShift = chunkStore.shift;
    chunkStore.shift = function patchedShift(): Int16Array | undefined {
      shiftCalls += 1;
      return originalShift.call(this) as Int16Array | undefined;
    };

    try {
      buffer.setMaxSeconds(1);
    } finally {
      chunkStore.shift = originalShift;
    }

    expect(buffer.getBufferedSeconds()).toBeCloseTo(1, 3);
    const snapshot = buffer.getSnapshot();
    expect(snapshot).not.toBeNull();
    if (!snapshot) {
      throw new Error('snapshot should not be null');
    }
    const view = new DataView(snapshot.audio.buffer);
    const firstSample = view.getInt16(44, true);
    expect(firstSample).toBe(70);
    expect(shiftCalls).toBe(0);
  });

  it('keeps energy trim behavior for leading silence trimming', () => {
    const buffer = new SttBatchBuffer(60);
    const leading = new Int16Array(3200).fill(0);
    leading[0] = 800;
    const speech = new Int16Array(2000).fill(1200);
    const merged = new Int16Array(leading.length + speech.length);
    merged.set(leading, 0);
    merged.set(speech, leading.length);

    buffer.append({
      data: merged,
      format,
      source: 'system',
      timestamp: Date.now(),
    });

    const snapshot = buffer.getCommitSnapshot({
      trimLeadingSilence: true,
    });

    expect(snapshot).not.toBeNull();
    if (!snapshot) {
      throw new Error('snapshot should not be null');
    }
    const view = new DataView(snapshot.audio.buffer);
    const firstSample = view.getInt16(44, true);
    expect(firstSample).toBe(1200);
  });

  it('compacts middle silence when vad compact is enabled', () => {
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

    const compactBuffer = new SttBatchBuffer(60);
    compactBuffer.append({
      data: merged,
      format,
      source: 'system',
      timestamp: Date.now(),
    });
    const compacted = compactBuffer.getCommitSnapshot({
      trimLeadingSilence: true,
    });

    process.env.AUDIO_VAD_COMPACT_ENABLED = 'false';
    const rawBuffer = new SttBatchBuffer(60);
    rawBuffer.append({
      data: merged,
      format,
      source: 'system',
      timestamp: Date.now(),
    });
    const unCompacted = rawBuffer.getCommitSnapshot({
      trimLeadingSilence: true,
    });

    process.env.AUDIO_VAD_COMPACT_ENABLED = undefined;

    expect(compacted).not.toBeNull();
    expect(unCompacted).not.toBeNull();
    if (!compacted || !unCompacted) {
      throw new Error('snapshots should not be null');
    }
    expect(compacted.audio.byteLength).toBeLessThan(unCompacted.audio.byteLength);
  });

  it('falls back to wav encoder when preferred encoder is not implemented', () => {
    process.env.AUDIO_ENCODER_PREFERRED = 'opus';
    const buffer = new SttBatchBuffer(60);
    buffer.append({
      data: new Int16Array(3200).fill(1400),
      format,
      source: 'system',
      timestamp: Date.now(),
    });

    const snapshot = buffer.getCommitSnapshot({
      trimLeadingSilence: false,
    });

    process.env.AUDIO_ENCODER_PREFERRED = undefined;

    expect(snapshot).not.toBeNull();
    if (!snapshot) {
      throw new Error('snapshot should not be null');
    }
    expect(snapshot.mimeType).toBe('audio/wav');
    expect(snapshot.audio.byteLength).toBeGreaterThan(44);
  });
});
