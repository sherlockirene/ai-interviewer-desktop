// Streaming segmenter for continuous-stream snapshot window selection.
import type { SttAudioInput } from 'shared/stt/types';

export type StreamingSegmentKind = 'partial' | 'final';

export type StreamingSegmentSnapshotOptions = {
  kind: StreamingSegmentKind;
  partialWindowSeconds?: number;
};

export const DEFAULT_STREAMING_PARTIAL_WINDOW_SECONDS = 6;

/**
 * Resolves the snapshot window seconds for continuous-stream STT.
 */
export const resolveStreamingSnapshotSeconds = (
  options: StreamingSegmentSnapshotOptions
): number | undefined => {
  if (options.kind === 'final') {
    return undefined;
  }
  const raw = options.partialWindowSeconds;
  if (typeof raw !== 'number' || Number.isNaN(raw)) {
    return DEFAULT_STREAMING_PARTIAL_WINDOW_SECONDS;
  }
  return Math.max(1, Math.floor(raw));
};

/**
 * Gets the STT snapshot according to continuous-stream segment policy.
 */
export const getStreamingSnapshot = (
  getSnapshot: (seconds?: number) => SttAudioInput | null,
  options: StreamingSegmentSnapshotOptions
): SttAudioInput | null => {
  return getSnapshot(resolveStreamingSnapshotSeconds(options));
};
