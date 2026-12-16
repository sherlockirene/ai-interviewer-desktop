import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_STREAMING_PARTIAL_WINDOW_SECONDS,
  getStreamingSnapshot,
  resolveStreamingSnapshotSeconds,
} from '../streamingSegmenter';

describe('streamingSegmenter', () => {
  it('uses default window for partial snapshots', () => {
    expect(
      resolveStreamingSnapshotSeconds({
        kind: 'partial',
      })
    ).toBe(DEFAULT_STREAMING_PARTIAL_WINDOW_SECONDS);
  });

  it('uses full window for final snapshots', () => {
    expect(
      resolveStreamingSnapshotSeconds({
        kind: 'final',
      })
    ).toBeUndefined();
  });

  it('normalizes invalid partial window to minimum 1 second', () => {
    expect(
      resolveStreamingSnapshotSeconds({
        kind: 'partial',
        partialWindowSeconds: 0,
      })
    ).toBe(1);
  });

  it('uses segment policy when reading snapshots', () => {
    const getSnapshot = vi.fn().mockReturnValue({
      audio: new Uint8Array(10),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
      mimeType: 'audio/wav' as const,
      source: 'system' as const,
    });

    getStreamingSnapshot(getSnapshot, { kind: 'partial' });
    getStreamingSnapshot(getSnapshot, { kind: 'final' });

    expect(getSnapshot).toHaveBeenNthCalledWith(
      1,
      DEFAULT_STREAMING_PARTIAL_WINDOW_SECONDS
    );
    expect(getSnapshot).toHaveBeenNthCalledWith(2, undefined);
  });
});
