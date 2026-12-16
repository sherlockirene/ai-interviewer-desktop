// Refine runtime orchestration (analyzer, queue, enqueue, fallback timer).
import type { SttSessionMode } from 'shared/stt/types';
import { createSttOnlineRefineAnalyzer } from '../../../runtime/online/refineAnalyzer';
import {
  createSttOnlineRefineQueue,
} from '../../../runtime/online/refineQueue';
import {
  classifyRefineReplacePatchKind,
  resolveStablePrefixBoundaryMs,
} from '../shared/math';
import { toSampleCountFromSeconds } from '../shared/sampleTime';
import { resolveFallbackRefinePcm } from './refineFallbackSlice';
import { createSttBatchRefineTaskEnqueuer } from './refineTaskEnqueuer';

export const createSttBatchRefineRuntime = (input: {
  sampleRate: number;
  channels: number;
  bitDepth: 16;
  getIsListening: () => boolean;
  /** 中文：返回当前请求冻结后实际使用的唯一 STT 会话模式。 */
  getSessionMode: () => SttSessionMode;
  getTuningConfig: () => {
    sileroRefineEnabled: boolean;
    fallbackIntervalSec: number;
    minUnrefinedSec: number;
    refineSliceSec: number;
    maxQueuePending: number;
    recoverProbeSec: number;
    patchHighlightMs: number;
    showRefineDiagnostics: boolean;
    rightEdgeProtectionSec: number;
    degradeFailThreshold: number;
  };
  getTimelineCursorMs: () => number;
  cloudTrack: {
    appendSegment: (pcm: Int16Array) => void;
    replaceRange: (input: {
      startMs: number;
      endMs: number;
      samples: Int16Array;
    }) => unknown;
    dropRange: (input: { startMs: number; endMs: number }) => unknown;
    getBufferedSeconds: () => number;
    getSnapshot: () => {
        audio: Uint8Array;
        format: {
          sampleRate: number;
          channels: number;
          bitDepth: 16;
        };
        mimeType: 'audio/wav';
        source: 'system' | 'device';
      } | null;
    getTailPcm: (sampleCount: number) => Int16Array;
    getStats: () => {
      totalSamples: number;
    };
  };
  runtimeState: {
    stablePrefixEndMs: number;
    fallbackStarvationSinceMs: number | null;
    lastFallbackRangeKey: string | null;
    lastEventDrivenEnqueueAtMs: number | null;
    lastRefinePatch: {
      kind: 'drop' | 'tighten' | 'unchanged';
      startMs: number;
      endMs: number;
      seq: number;
      atMs: number;
    } | null;
    refinePatchSeq: number;
    lastRefineDegradedAtMs: number | null;
    lastRefineRunningAtMs: number | null;
  };
  refineHealthState: {
    refineConsecutiveFailures: number;
    refineDegradedAtMs: number | null;
  };
  telemetryEmit: () => void;
  logRefineDebug: (message: string, payload: Record<string, unknown>) => void;
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
  resolveFallbackRefinePcmImpl?: typeof resolveFallbackRefinePcm;
  now?: () => number;
}) => {
  const now = input.now ?? (() => Date.now());
  const setIntervalFn = input.setIntervalFn ?? setInterval;
  const clearIntervalFn = input.clearIntervalFn ?? clearInterval;
  const fallbackResolver =
    input.resolveFallbackRefinePcmImpl ?? resolveFallbackRefinePcm;
  const createRefineAnalyzer = (options: {
    source: 'system' | 'device';
    minSpeechMs: number;
  }) => {
    return createSttOnlineRefineAnalyzer({
      format: {
        sampleRate: input.sampleRate,
        channels: input.channels,
        bitDepth: input.bitDepth,
      },
      source: options.source,
      minSpeechMs: options.minSpeechMs,
    });
  };
  let refineAnalyzer = createRefineAnalyzer({
    source: 'system',
    minSpeechMs: 300,
  });
  let fallbackRefineTimer: ReturnType<typeof setInterval> | null = null;
  let fallbackIntervalMs = 0;

  const refineQueue = createSttOnlineRefineQueue({
    timeoutMs: 120,
    maxPending: 24,
    analyze: async task => {
      input.logRefineDebug('[stt] online refine analyze start', {
        taskId: task.id,
        startMs: task.startMs,
        endMs: task.endMs,
        sampleCount: task.samples.length,
      });
      const patch = await refineAnalyzer.analyze(task);
      const patchStartMs =
        'startMs' in patch && typeof patch.startMs === 'number'
          ? patch.startMs
          : null;
      const patchEndMs =
        'endMs' in patch && typeof patch.endMs === 'number'
          ? patch.endMs
          : null;
      input.logRefineDebug('[stt] online refine analyze result', {
        taskId: task.id,
        patchKind: patch.kind,
        patchReason: 'reason' in patch ? patch.reason : null,
        startMs: patchStartMs,
        endMs: patchEndMs,
        sampleCount: 'samples' in patch ? patch.samples.length : 0,
      });
      return patch;
    },
    applyPatch: (task, patch) => {
      const tuning = input.getTuningConfig();
      // Right-edge guard: skip patches too close to the live recording edge.
      // After a timeline reset (post-commit), cursorMs starts near 0 and the
      // guard formula (cursorMs - protectionMs) becomes negative, which would
      // drop ALL patches. Only apply the guard once enough audio has accumulated.
      const cursorMs = input.getTimelineCursorMs();
      const protectionMs = tuning.rightEdgeProtectionSec * 1000;
      if (
        cursorMs > protectionMs &&
        typeof task.timelineEndMs === 'number' &&
        task.timelineEndMs > cursorMs - protectionMs
      ) {
        return;
      }
      if (patch.kind === 'replace') {
        input.refineHealthState.refineConsecutiveFailures = 0;
        input.refineHealthState.refineDegradedAtMs = null;
        const patchKind = classifyRefineReplacePatchKind({
          inputSamples: task.samples,
          outputSamples: patch.samples,
          sampleRate: input.sampleRate,
        });
        input.cloudTrack.replaceRange({
          startMs: patch.startMs,
          endMs: patch.endMs,
          samples: patch.samples,
        });
        input.logRefineDebug('[stt] online refine patch applied', {
          taskId: task.id,
          patchKind,
          startMs: patch.startMs,
          endMs: patch.endMs,
          sampleCount: patch.samples.length,
        });
        input.runtimeState.refinePatchSeq += 1;
        input.runtimeState.lastRefinePatch = {
          kind: patchKind,
          startMs: patch.startMs,
          endMs: patch.endMs,
          seq: input.runtimeState.refinePatchSeq,
          atMs: now(),
        };
        input.runtimeState.stablePrefixEndMs = Math.max(
          input.runtimeState.stablePrefixEndMs,
          resolveStablePrefixBoundaryMs(patch, input.sampleRate)
        );
        input.runtimeState.fallbackStarvationSinceMs = now();
        input.telemetryEmit();
        return;
      }
      if (patch.kind === 'drop') {
        input.refineHealthState.refineConsecutiveFailures = 0;
        input.refineHealthState.refineDegradedAtMs = null;
        input.cloudTrack.dropRange({
          startMs: patch.startMs,
          endMs: patch.endMs,
        });
        input.logRefineDebug('[stt] online refine patch applied', {
          taskId: task.id,
          patchKind: 'drop',
          startMs: patch.startMs,
          endMs: patch.endMs,
        });
        input.runtimeState.refinePatchSeq += 1;
        input.runtimeState.lastRefinePatch = {
          kind: 'drop',
          startMs: patch.startMs,
          endMs: patch.endMs,
          seq: input.runtimeState.refinePatchSeq,
          atMs: now(),
        };
        input.runtimeState.stablePrefixEndMs = Math.max(
          input.runtimeState.stablePrefixEndMs,
          resolveStablePrefixBoundaryMs(patch, input.sampleRate)
        );
        input.runtimeState.fallbackStarvationSinceMs = now();
        input.telemetryEmit();
        return;
      }
      if (
        patch.kind === 'noop' &&
        (patch.reason === 'timeout' || patch.reason === 'analyze_failed')
      ) {
        input.logRefineDebug('[stt] online refine degraded', {
          taskId: task.id,
          reason: patch.reason,
        });
        input.runtimeState.lastRefineDegradedAtMs = now();
        input.refineHealthState.refineConsecutiveFailures += 1;
        if (
          input.refineHealthState.refineConsecutiveFailures >=
          tuning.degradeFailThreshold
        ) {
          input.refineHealthState.refineDegradedAtMs = now();
        }
        input.telemetryEmit();
      }
    },
  });

  const enqueuer = createSttBatchRefineTaskEnqueuer({
    sampleRate: input.sampleRate,
    now,
    tuningConfig: () => input.getTuningConfig(),
    queuePending: () => refineQueue.getStats().pending,
    queueEnqueue: task => {
      refineQueue.enqueue(task);
      input.runtimeState.lastRefineRunningAtMs = now();
    },
    cloudTrack: {
      getTotalSamples: () => input.cloudTrack.getStats().totalSamples,
      appendSegment: pcm => {
        input.cloudTrack.appendSegment(pcm);
      },
    },
    runtimeState: input.runtimeState,
    refineHealthState: input.refineHealthState,
    onEmitTelemetry: () => {
      input.telemetryEmit();
    },
    logRefineDebug: input.logRefineDebug,
  });

  const stopFallbackRefineTimer = () => {
    if (!fallbackRefineTimer) {
      return;
    }
    clearIntervalFn(fallbackRefineTimer);
    fallbackRefineTimer = null;
    fallbackIntervalMs = 0;
  };
  const resolveFallbackIntervalMs = (): number => {
    const tuning = input.getTuningConfig();
    return Math.max(1000, tuning.fallbackIntervalSec * 1000);
  };
  const startFallbackRefineTimer = () => {
    const startWithInterval = (intervalMs: number) => {
      fallbackIntervalMs = intervalMs;
      fallbackRefineTimer = setIntervalFn(() => {
        const tuning = input.getTuningConfig();
        const latestIntervalMs = Math.max(1000, tuning.fallbackIntervalSec * 1000);
        if (latestIntervalMs !== fallbackIntervalMs) {
          stopFallbackRefineTimer();
          startWithInterval(latestIntervalMs);
          return;
        }
        if (
          !input.getIsListening() ||
          input.getSessionMode() !== 'sentence_window_commit'
        ) {
          return;
        }
        if (!tuning.sileroRefineEnabled) {
          return;
        }
        const bufferedSeconds = input.cloudTrack.getBufferedSeconds();
        if (bufferedSeconds < tuning.minUnrefinedSec) {
          return;
        }
        const refinePcm = fallbackResolver({
          bufferedSeconds,
          minUnrefinedSec: tuning.minUnrefinedSec,
          tailPcm: input.cloudTrack.getTailPcm(
            toSampleCountFromSeconds({
              seconds: tuning.refineSliceSec,
              sampleRate: input.sampleRate,
              channels: input.channels,
            })
          ),
        });
        if (!refinePcm) {
          return;
        }
        enqueuer.enqueueRefineTask({
          pcm: refinePcm,
          appendToCloud: false,
          source: 'fallback',
        });
      }, intervalMs);
    };
    stopFallbackRefineTimer();
    startWithInterval(resolveFallbackIntervalMs());
  };

  return {
    setAnalyzerOptions: (options: { source: 'system' | 'device'; minSpeechMs: number }) => {
      refineAnalyzer = createRefineAnalyzer(options);
    },
    enqueueRefineTask: enqueuer.enqueueRefineTask,
    startFallbackRefineTimer,
    stopFallbackRefineTimer,
    drainRefineQueue: () => refineQueue.drain(),
    clearRefineQueue: () => {
      refineQueue.clear({ abortRunning: true });
    },
    getPendingCount: () => refineQueue.getStats().pending,
  };
};
