// Tests for refine task enqueue orchestration.
import { describe, expect, it, vi } from 'vitest';
import { createSttBatchRefineTaskEnqueuer } from '../../refine/refineTaskEnqueuer';

describe('refineTaskEnqueuer', () => {
  it('skips empty pcm input', () => {
    const enqueue = vi.fn();
    const enqueuer = createSttBatchRefineTaskEnqueuer({
      sampleRate: 16_000,
      now: () => 1000,
      tuningConfig: () => ({
        recoverProbeSec: 5,
        maxQueuePending: 24,
        fallbackIntervalSec: 4,
      }),
      queuePending: () => 0,
      queueEnqueue: enqueue,
      cloudTrack: {
        getTotalSamples: () => 0,
        appendSegment: vi.fn(),
      },
      runtimeState: {
        stablePrefixEndMs: 0,
        lastEventDrivenEnqueueAtMs: null,
        fallbackStarvationSinceMs: null,
        lastFallbackRangeKey: null,
      },
      refineHealthState: {
        refineDegradedAtMs: null,
        refineConsecutiveFailures: 0,
      },
      onEmitTelemetry: vi.fn(),
      logRefineDebug: vi.fn(),
    });

    enqueuer.enqueueRefineTask({
      pcm: new Int16Array(),
      source: 'event',
      appendToCloud: false,
    });

    expect(enqueue).not.toHaveBeenCalled();
  });

  it('enqueues task in event mode and updates runtime markers', () => {
    const enqueue = vi.fn();
    const runtimeState = {
      stablePrefixEndMs: 0,
      lastEventDrivenEnqueueAtMs: null as number | null,
      fallbackStarvationSinceMs: null as number | null,
      lastFallbackRangeKey: null as string | null,
    };
    const enqueuer = createSttBatchRefineTaskEnqueuer({
      sampleRate: 1000,
      now: () => 1000,
      tuningConfig: () => ({
        recoverProbeSec: 5,
        maxQueuePending: 24,
        fallbackIntervalSec: 4,
      }),
      queuePending: () => 0,
      queueEnqueue: enqueue,
      cloudTrack: {
        getTotalSamples: () => 1000,
        appendSegment: vi.fn(),
      },
      runtimeState,
      refineHealthState: {
        refineDegradedAtMs: null,
        refineConsecutiveFailures: 0,
      },
      onEmitTelemetry: vi.fn(),
      logRefineDebug: vi.fn(),
    });

    enqueuer.enqueueRefineTask({
      pcm: new Int16Array(200),
      source: 'event',
      appendToCloud: false,
    });

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(runtimeState.lastEventDrivenEnqueueAtMs).toBe(1000);
    expect(runtimeState.lastFallbackRangeKey).toBeNull();
  });
});
