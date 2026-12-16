// Shared ingestion for VAD segments into refine queue or cloud track.
import {
  extractPcmForRange,
  type TimelineChunk,
} from './audioTimeline';

type VadSegment = {
  startMs: number;
  endMs: number;
};

export const ingestVadSegments = (input: {
  segments: VadSegment[];
  timelineChunks: TimelineChunk[];
  eventDrivenEnabled: boolean;
  segmentGuard?: (pcm: Int16Array) => boolean;
  enqueueRefineTask: (payload: {
    pcm: Int16Array;
    timelineEndMs: number;
    appendToCloud: boolean;
    source: 'event';
  }) => void;
  appendCloudSegment: (pcm: Int16Array) => void;
}) => {
  for (const segment of input.segments) {
    const pcm = extractPcmForRange(
      input.timelineChunks,
      segment.startMs,
      segment.endMs
    );
    if (pcm.length <= 0) {
      continue;
    }
    if (input.segmentGuard && !input.segmentGuard(pcm)) {
      continue;
    }
    if (input.eventDrivenEnabled) {
      // Append to cloudTrack immediately so commit can read audio even if
      // the refine queue is drained later or patches are dropped by guards.
      input.appendCloudSegment(pcm);
      input.enqueueRefineTask({
        pcm,
        timelineEndMs: segment.endMs,
        appendToCloud: false,
        source: 'event',
      });
      continue;
    }
    input.appendCloudSegment(pcm);
  }
};
