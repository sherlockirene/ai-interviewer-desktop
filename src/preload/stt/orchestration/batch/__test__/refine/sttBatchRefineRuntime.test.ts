// Tests for refine runtime orchestration.
import { describe, expect, it, vi } from 'vitest';
import { createSttBatchRefineRuntime } from '../../refine/refineRuntime';

describe('refineRuntime', () => {
  it('fallback timer enqueues fallback refine pcm when conditions match', () => {
    const telemetryEmit = vi.fn();
    const setIntervalFn = vi.fn((handler: TimerHandler) => {
      if (typeof handler === 'function') {
        handler();
      }
      return 1 as unknown as ReturnType<typeof setInterval>;
    });
    const clearIntervalFn = vi.fn();

    const runtime = createSttBatchRefineRuntime({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
      getIsListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      getTuningConfig: () => ({
        sileroRefineEnabled: true,
        fallbackIntervalSec: 4,
        minUnrefinedSec: 1,
        refineSliceSec: 5,
        maxQueuePending: 24,
        recoverProbeSec: 5,
        patchHighlightMs: 200,
        showRefineDiagnostics: false,
        rightEdgeProtectionSec: 1.2,
        degradeFailThreshold: 3,
      }),
      getTimelineCursorMs: () => 0,
      cloudTrack: {
        appendSegment: vi.fn(),
        replaceRange: vi.fn(),
        dropRange: vi.fn(),
        getBufferedSeconds: () => 10,
        getSnapshot: () => ({
          audio: new Uint8Array([1, 2, 3]),
          format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
          mimeType: 'audio/wav',
          source: 'system',
        }),
        getTailPcm: () => new Int16Array([1, 2, 3]),
        getStats: () => ({ totalSamples: 160_000 }),
      },
      runtimeState: {
        stablePrefixEndMs: 0,
        fallbackStarvationSinceMs: null,
        lastFallbackRangeKey: null,
        lastEventDrivenEnqueueAtMs: null,
        lastRefinePatch: null,
        refinePatchSeq: 0,
        lastRefineDegradedAtMs: null,
        lastRefineRunningAtMs: null,
      },
      refineHealthState: {
        refineConsecutiveFailures: 0,
        refineDegradedAtMs: null,
      },
      telemetryEmit,
      logRefineDebug: vi.fn(),
      setIntervalFn: setIntervalFn as unknown as typeof setInterval,
      clearIntervalFn: clearIntervalFn as unknown as typeof clearInterval,
      resolveFallbackRefinePcmImpl: () => new Int16Array([1, 2, 3]),
    });

    runtime.startFallbackRefineTimer();

    expect(setIntervalFn).toHaveBeenCalledTimes(1);
    expect(telemetryEmit).toHaveBeenCalledTimes(1);
    runtime.stopFallbackRefineTimer();
    expect(clearIntervalFn).toHaveBeenCalledTimes(1);
  });

  it('does not read tail pcm when buffered seconds is below threshold', () => {
    const telemetryEmit = vi.fn();
    const getTailPcm = vi.fn(() => new Int16Array([1, 2, 3]));
    const setIntervalFn = vi.fn((handler: TimerHandler) => {
      if (typeof handler === 'function') {
        handler();
      }
      return 1 as unknown as ReturnType<typeof setInterval>;
    });

    const runtime = createSttBatchRefineRuntime({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
      getIsListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      getTuningConfig: () => ({
        sileroRefineEnabled: true,
        fallbackIntervalSec: 4,
        minUnrefinedSec: 5,
        refineSliceSec: 5,
        maxQueuePending: 24,
        recoverProbeSec: 5,
        patchHighlightMs: 200,
        showRefineDiagnostics: false,
        rightEdgeProtectionSec: 1.2,
        degradeFailThreshold: 3,
      }),
      getTimelineCursorMs: () => 0,
      cloudTrack: {
        appendSegment: vi.fn(),
        replaceRange: vi.fn(),
        dropRange: vi.fn(),
        getBufferedSeconds: () => 1,
        getSnapshot: () => null,
        getTailPcm,
        getStats: () => ({ totalSamples: 16_000 }),
      },
      runtimeState: {
        stablePrefixEndMs: 0,
        fallbackStarvationSinceMs: null,
        lastFallbackRangeKey: null,
        lastEventDrivenEnqueueAtMs: null,
        lastRefinePatch: null,
        refinePatchSeq: 0,
        lastRefineDegradedAtMs: null,
        lastRefineRunningAtMs: null,
      },
      refineHealthState: {
        refineConsecutiveFailures: 0,
        refineDegradedAtMs: null,
      },
      telemetryEmit,
      logRefineDebug: vi.fn(),
      setIntervalFn: setIntervalFn as unknown as typeof setInterval,
      clearIntervalFn: vi.fn() as unknown as typeof clearInterval,
      resolveFallbackRefinePcmImpl: input => input.tailPcm ?? null,
    });

    runtime.startFallbackRefineTimer();

    expect(getTailPcm).not.toHaveBeenCalled();
    expect(telemetryEmit).not.toHaveBeenCalled();
  });

  it('uses tail pcm path without reading snapshot for fallback refine', () => {
    const getSnapshot = vi.fn(() => null);
    const getTailPcm = vi.fn(() => new Int16Array([1, 2, 3]));
    const setIntervalFn = vi.fn((handler: TimerHandler) => {
      if (typeof handler === 'function') {
        handler();
      }
      return 1 as unknown as ReturnType<typeof setInterval>;
    });
    const runtime = createSttBatchRefineRuntime({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
      getIsListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      getTuningConfig: () => ({
        sileroRefineEnabled: true,
        fallbackIntervalSec: 4,
        minUnrefinedSec: 1,
        refineSliceSec: 5,
        maxQueuePending: 24,
        recoverProbeSec: 5,
        patchHighlightMs: 200,
        showRefineDiagnostics: false,
        rightEdgeProtectionSec: 1.2,
        degradeFailThreshold: 3,
      }),
      getTimelineCursorMs: () => 0,
      cloudTrack: {
        appendSegment: vi.fn(),
        replaceRange: vi.fn(),
        dropRange: vi.fn(),
        getBufferedSeconds: () => 10,
        getSnapshot,
        getTailPcm,
        getStats: () => ({ totalSamples: 160_000 }),
      },
      runtimeState: {
        stablePrefixEndMs: 0,
        fallbackStarvationSinceMs: null,
        lastFallbackRangeKey: null,
        lastEventDrivenEnqueueAtMs: null,
        lastRefinePatch: null,
        refinePatchSeq: 0,
        lastRefineDegradedAtMs: null,
        lastRefineRunningAtMs: null,
      },
      refineHealthState: {
        refineConsecutiveFailures: 0,
        refineDegradedAtMs: null,
      },
      telemetryEmit: vi.fn(),
      logRefineDebug: vi.fn(),
      setIntervalFn: setIntervalFn as unknown as typeof setInterval,
      clearIntervalFn: vi.fn() as unknown as typeof clearInterval,
      resolveFallbackRefinePcmImpl: input => input.tailPcm ?? null,
    });

    runtime.startFallbackRefineTimer();

    expect(getTailPcm).toHaveBeenCalledTimes(1);
    expect(getSnapshot).not.toHaveBeenCalled();
  });

  it('uses latest sileroRefineEnabled value on fallback timer tick', () => {
    const setIntervalFn = vi.fn((handler: TimerHandler, _ms?: number) => {
      void handler;
      return 1 as unknown as ReturnType<typeof setInterval>;
    });
    const getTailPcm = vi.fn(() => new Int16Array([1, 2, 3]));
    const telemetryEmit = vi.fn();
    let tuning = {
      sileroRefineEnabled: true,
      fallbackIntervalSec: 4,
      minUnrefinedSec: 1,
      refineSliceSec: 5,
      maxQueuePending: 24,
      recoverProbeSec: 5,
      patchHighlightMs: 200,
      showRefineDiagnostics: false,
      rightEdgeProtectionSec: 1.2,
      degradeFailThreshold: 3,
    };
    const runtime = createSttBatchRefineRuntime({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
      getIsListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      getTuningConfig: () => tuning,
      getTimelineCursorMs: () => 0,
      cloudTrack: {
        appendSegment: vi.fn(),
        replaceRange: vi.fn(),
        dropRange: vi.fn(),
        getBufferedSeconds: () => 10,
        getSnapshot: () => null,
        getTailPcm,
        getStats: () => ({ totalSamples: 160_000 }),
      },
      runtimeState: {
        stablePrefixEndMs: 0,
        fallbackStarvationSinceMs: null,
        lastFallbackRangeKey: null,
        lastEventDrivenEnqueueAtMs: null,
        lastRefinePatch: null,
        refinePatchSeq: 0,
        lastRefineDegradedAtMs: null,
        lastRefineRunningAtMs: null,
      },
      refineHealthState: {
        refineConsecutiveFailures: 0,
        refineDegradedAtMs: null,
      },
      telemetryEmit,
      logRefineDebug: vi.fn(),
      setIntervalFn: setIntervalFn as unknown as typeof setInterval,
      clearIntervalFn: vi.fn() as unknown as typeof clearInterval,
      resolveFallbackRefinePcmImpl: input => input.tailPcm ?? null,
    });

    runtime.startFallbackRefineTimer();
    tuning = {
      ...tuning,
      sileroRefineEnabled: false,
    };
    const intervalHandler = setIntervalFn.mock.calls[0]?.[0];
    if (typeof intervalHandler === 'function') {
      (intervalHandler as () => void)();
    }

    expect(getTailPcm).not.toHaveBeenCalled();
    expect(telemetryEmit).not.toHaveBeenCalled();
  });

  it('restarts fallback timer when fallbackIntervalSec changes at runtime', () => {
    let intervalId = 0;
    const setIntervalFn = vi.fn((handler: TimerHandler, _ms?: number) => {
      void handler;
      intervalId += 1;
      return intervalId as unknown as ReturnType<typeof setInterval>;
    });
    const clearIntervalFn = vi.fn();
    const tuning = {
      sileroRefineEnabled: true,
      fallbackIntervalSec: 4,
      minUnrefinedSec: 99,
      refineSliceSec: 5,
      maxQueuePending: 24,
      recoverProbeSec: 5,
      patchHighlightMs: 200,
      showRefineDiagnostics: false,
      rightEdgeProtectionSec: 1.2,
      degradeFailThreshold: 3,
    };
    const runtime = createSttBatchRefineRuntime({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
      getIsListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      getTuningConfig: () => tuning,
      getTimelineCursorMs: () => 0,
      cloudTrack: {
        appendSegment: vi.fn(),
        replaceRange: vi.fn(),
        dropRange: vi.fn(),
        getBufferedSeconds: () => 1,
        getSnapshot: () => null,
        getTailPcm: vi.fn(() => new Int16Array([1, 2, 3])),
        getStats: () => ({ totalSamples: 16_000 }),
      },
      runtimeState: {
        stablePrefixEndMs: 0,
        fallbackStarvationSinceMs: null,
        lastFallbackRangeKey: null,
        lastEventDrivenEnqueueAtMs: null,
        lastRefinePatch: null,
        refinePatchSeq: 0,
        lastRefineDegradedAtMs: null,
        lastRefineRunningAtMs: null,
      },
      refineHealthState: {
        refineConsecutiveFailures: 0,
        refineDegradedAtMs: null,
      },
      telemetryEmit: vi.fn(),
      logRefineDebug: vi.fn(),
      setIntervalFn: setIntervalFn as unknown as typeof setInterval,
      clearIntervalFn: clearIntervalFn as unknown as typeof clearInterval,
      resolveFallbackRefinePcmImpl: input => input.tailPcm ?? null,
    });

    runtime.startFallbackRefineTimer();
    expect(setIntervalFn).toHaveBeenCalledTimes(1);
    expect(setIntervalFn.mock.calls[0]?.[1]).toBe(4000);

    tuning.fallbackIntervalSec = 2;
    const intervalHandler = setIntervalFn.mock.calls[0]?.[0];
    if (typeof intervalHandler === 'function') {
      (intervalHandler as () => void)();
    }

    expect(clearIntervalFn).toHaveBeenCalledTimes(1);
    expect(setIntervalFn).toHaveBeenCalledTimes(2);
    expect(setIntervalFn.mock.calls[1]?.[1]).toBe(2000);
  });
});
