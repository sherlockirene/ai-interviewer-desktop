// Tests for VAD segment ingestion into refine queue or cloud track.
import { describe, expect, it, vi } from 'vitest';
import type { TimelineChunk } from '../../shared/audioTimeline';
import { ingestVadSegments } from '../../shared/vadSegmentIngest';

describe('vadSegmentIngest', () => {
  const timelineChunks: TimelineChunk[] = [
    {
      startMs: 0,
      endMs: 100,
      samples: new Int16Array([1, 2, 3, 4, 5, 6, 7, 8]),
    },
  ];

  it('enqueues refine tasks when event-driven mode is enabled', () => {
    const enqueueRefineTask = vi.fn();
    const appendCloudSegment = vi.fn();

    ingestVadSegments({
      segments: [{ startMs: 0, endMs: 100 }],
      timelineChunks,
      eventDrivenEnabled: true,
      enqueueRefineTask,
      appendCloudSegment,
    });

    expect(enqueueRefineTask).toHaveBeenCalledTimes(1);
    // appendCloudSegment is also called in event-driven mode to ensure
    // commit can read audio even if refine queue is drained later.
    expect(appendCloudSegment).toHaveBeenCalledTimes(1);
    expect(enqueueRefineTask).toHaveBeenCalledWith(
      expect.objectContaining({
        appendToCloud: false,
        source: 'event',
        timelineEndMs: 100,
      })
    );
  });

  it('appends segments to cloud track when event-driven mode is disabled', () => {
    const enqueueRefineTask = vi.fn();
    const appendCloudSegment = vi.fn();

    ingestVadSegments({
      segments: [{ startMs: 0, endMs: 100 }],
      timelineChunks,
      eventDrivenEnabled: false,
      enqueueRefineTask,
      appendCloudSegment,
    });

    expect(appendCloudSegment).toHaveBeenCalledTimes(1);
    expect(enqueueRefineTask).not.toHaveBeenCalled();
  });

  it('skips empty pcm segments', () => {
    const enqueueRefineTask = vi.fn();
    const appendCloudSegment = vi.fn();

    ingestVadSegments({
      segments: [{ startMs: 300, endMs: 400 }],
      timelineChunks,
      eventDrivenEnabled: true,
      enqueueRefineTask,
      appendCloudSegment,
    });

    expect(enqueueRefineTask).not.toHaveBeenCalled();
    expect(appendCloudSegment).not.toHaveBeenCalled();
  });

  it('skips low-energy segments when segment guard rejects pcm payload', () => {
    const enqueueRefineTask = vi.fn();
    const appendCloudSegment = vi.fn();
    const segmentGuard = vi.fn().mockReturnValue(false);

    ingestVadSegments({
      segments: [{ startMs: 0, endMs: 100 }],
      timelineChunks,
      eventDrivenEnabled: true,
      enqueueRefineTask,
      appendCloudSegment,
      segmentGuard,
    });

    expect(segmentGuard).toHaveBeenCalledTimes(1);
    expect(enqueueRefineTask).not.toHaveBeenCalled();
    expect(appendCloudSegment).not.toHaveBeenCalled();
  });
});
