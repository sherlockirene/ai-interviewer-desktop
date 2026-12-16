import { describe, expect, it } from 'vitest';
import { createSttOnlineCloudTrack } from '../cloudTrack';

const format = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16,
} as const;

const createPcm = (length: number, value = 1200): Int16Array => {
  return new Int16Array(Array.from({ length }, () => value));
};

describe('cloudTrack', () => {
  it('appends segments without rebuilding previous segment', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(1600, 1000));
    track.appendSegment(createPcm(800, 800));

    const stats = track.getStats();
    expect(stats.segmentCount).toBe(2);
    expect(stats.totalSamples).toBe(2400);
    expect(track.getBufferedSeconds()).toBeCloseTo(0.15, 3);
  });

  it('keeps latest window by pruning old samples', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 1,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(12_000, 1000));
    track.appendSegment(createPcm(8_000, 900));

    const stats = track.getStats();
    expect(stats.totalSamples).toBe(16_000);
    expect(track.getBufferedSeconds()).toBeCloseTo(1, 3);
  });

  it('preserves the legacy one-sample fallback for a non-finite window', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: Number.POSITIVE_INFINITY,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(8, 900));

    expect(track.getStats().totalSamples).toBe(1);
    expect(track.getBufferedSeconds()).toBeCloseTo(1 / 16_000, 8);
  });

  it('prunes overflowed segments without repeated shift operations', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 1,
      format,
      source: 'system',
    });

    const originalShift = Array.prototype.shift;
    let segmentShiftCalls = 0;
    Array.prototype.shift = function patchedShift() {
      const first = this[0];
      if (
        first &&
        typeof first === 'object' &&
        'samples' in (first as Record<string, unknown>) &&
        (first as { samples?: unknown }).samples instanceof Int16Array
      ) {
        segmentShiftCalls += 1;
      }
      return originalShift.call(this);
    };

    try {
      for (let index = 0; index < 80; index += 1) {
        track.appendSegment(createPcm(1600, index));
      }
    } finally {
      Array.prototype.shift = originalShift;
    }

    expect(track.getBufferedSeconds()).toBeCloseTo(1, 3);
    const snapshot = track.getSnapshot();
    expect(snapshot).not.toBeNull();
    if (!snapshot) {
      throw new Error('snapshot should not be null');
    }
    const view = new DataView(snapshot.audio.buffer);
    const firstSample = view.getInt16(44, true);
    expect(firstSample).toBe(70);
    expect(segmentShiftCalls).toBe(0);
  });

  it('serializes snapshot deterministically', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(3200, 700));

    const first = track.getSnapshot();
    const second = track.getSnapshot();
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(first?.mimeType).toBe('audio/wav');
    expect(first?.audio.byteLength).toBe(second?.audio.byteLength);
    expect(Array.from(first?.audio ?? [])).toEqual(Array.from(second?.audio ?? []));
  });

  it('resets to empty state', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(3200, 700));
    expect(track.getSnapshot()).not.toBeNull();

    track.reset();

    expect(track.getSnapshot()).toBeNull();
    expect(track.getStats()).toEqual(
      expect.objectContaining({
        segmentCount: 0,
        totalSamples: 0,
      })
    );
    expect(track.getBufferedSeconds()).toBe(0);
  });

  it('replaces range and updates buffered duration', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(16_000, 1000));
    const replaced = track.replaceRange({
      startMs: 250,
      endMs: 750,
      samples: createPcm(4_000, 500),
    });

    expect(replaced).toBe(true);
    expect(track.getStats().totalSamples).toBe(12_000);
    expect(track.getBufferedSeconds()).toBeCloseTo(0.75, 3);
  });

  it('drops range and increments snapshot version only on effective patch', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(16_000, 1000));
    const versionAfterAppend = track.getStats().version;

    const dropped = track.dropRange({
      startMs: 500,
      endMs: 1_000,
    });
    expect(dropped).toBe(true);
    expect(track.getStats().totalSamples).toBe(8_000);
    expect(track.getStats().version).toBeGreaterThan(versionAfterAppend);

    const noOp = track.dropRange({
      startMs: 1_200,
      endMs: 1_200,
    });
    expect(noOp).toBe(false);
    expect(track.getStats().version).toBe(versionAfterAppend + 1);
  });

  it('returns tail pcm without requiring full snapshot encode/decode', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(new Int16Array([1, 2, 3, 4]));
    track.appendSegment(new Int16Array([5, 6, 7]));

    expect(Array.from(track.getTailPcm(3))).toEqual([5, 6, 7]);
    expect(Array.from(track.getTailPcm(5))).toEqual([3, 4, 5, 6, 7]);
  });

  it('returns empty tail pcm when requested sample count is non-positive', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(new Int16Array([1, 2, 3]));

    expect(track.getTailPcm(0).length).toBe(0);
    expect(track.getTailPcm(-8).length).toBe(0);
  });

  it('keeps segmented structure on localized replace range patch', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(1600, 100));
    track.appendSegment(createPcm(1600, 200));
    track.appendSegment(createPcm(1600, 300));
    expect(track.getStats().segmentCount).toBe(3);

    const replaced = track.replaceRange({
      startMs: 120,
      endMs: 180,
      samples: createPcm(960, 999),
    });

    expect(replaced).toBe(true);
    expect(track.getStats().totalSamples).toBe(4_800);
    expect(track.getStats().segmentCount).toBeGreaterThan(1);
  });

  it('keeps segmented structure on localized drop range patch', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format,
      source: 'system',
    });

    track.appendSegment(createPcm(1600, 100));
    track.appendSegment(createPcm(1600, 200));
    track.appendSegment(createPcm(1600, 300));
    expect(track.getStats().segmentCount).toBe(3);

    const dropped = track.dropRange({
      startMs: 120,
      endMs: 140,
    });

    expect(dropped).toBe(true);
    expect(track.getStats().totalSamples).toBe(4_480);
    expect(track.getStats().segmentCount).toBeGreaterThan(1);
  });
});
