// Enqueue orchestration for online refine tasks.
import { resolveRefineCloudRange } from './refineCloudRange';
import { applyStablePrefixGuard } from './refineTaskGuard';
import { shouldSkipFallbackEnqueue } from './refineTelemetryState';

type RefineEnqueueSource = 'event' | 'fallback' | 'manual';

type RefineTask = {
  id: string;
  startMs: number;
  endMs: number;
  timelineEndMs?: number;
  samples: Int16Array;
};

export const createSttBatchRefineTaskEnqueuer = (input: {
  sampleRate: number;
  now: () => number;
  tuningConfig: () => {
    recoverProbeSec: number;
    maxQueuePending: number;
    fallbackIntervalSec: number;
  };
  queuePending: () => number;
  queueEnqueue: (task: RefineTask) => void;
  cloudTrack: {
    getTotalSamples: () => number;
    appendSegment: (pcm: Int16Array) => void;
  };
  runtimeState: {
    stablePrefixEndMs: number;
    lastEventDrivenEnqueueAtMs: number | null;
    fallbackStarvationSinceMs: number | null;
    lastFallbackRangeKey: string | null;
  };
  refineHealthState: {
    refineDegradedAtMs: number | null;
    refineConsecutiveFailures: number;
  };
  onEmitTelemetry: () => void;
  logRefineDebug: (message: string, payload: Record<string, unknown>) => void;
}) => {
  let refineTaskSeq = 0;

  const enqueueRefineTask = (taskInput: {
    pcm: Int16Array;
    timelineEndMs?: number;
    appendToCloud?: boolean;
    source?: RefineEnqueueSource;
    range?: {
      startMs: number;
      endMs: number;
    };
    bypassStablePrefixGuard?: boolean;
  }) => {
    if (taskInput.pcm.length <= 0) {
      return;
    }

    const nowMs = input.now();
    const tuning = input.tuningConfig();
    if (input.refineHealthState.refineDegradedAtMs !== null) {
      const recoverAfterMs = tuning.recoverProbeSec * 1000;
      if (nowMs - input.refineHealthState.refineDegradedAtMs < recoverAfterMs) {
        return;
      }
      input.refineHealthState.refineDegradedAtMs = null;
      input.refineHealthState.refineConsecutiveFailures = 0;
    }

    if (input.queuePending() >= tuning.maxQueuePending) {
      return;
    }

    const source = taskInput.source ?? 'event';
    if (source === 'fallback') {
      const fallbackDecision = shouldSkipFallbackEnqueue({
        nowMs,
        fallbackIntervalSec: tuning.fallbackIntervalSec,
        lastEventDrivenEnqueueAtMs: input.runtimeState.lastEventDrivenEnqueueAtMs,
        fallbackStarvationSinceMs: input.runtimeState.fallbackStarvationSinceMs,
      });
      input.runtimeState.fallbackStarvationSinceMs =
        fallbackDecision.nextFallbackStarvationSinceMs;
      if (fallbackDecision.skip) {
        return;
      }
    }

    const cloudRangeResolved = resolveRefineCloudRange({
      inputRange: taskInput.range,
      appendToCloud: taskInput.appendToCloud ?? false,
      inputPcmLength: taskInput.pcm.length,
      sampleRate: input.sampleRate,
      stablePrefixEndMs: input.runtimeState.stablePrefixEndMs,
      getCloudTotalSamples: () => input.cloudTrack.getTotalSamples(),
      appendSegment: () => {
        input.cloudTrack.appendSegment(taskInput.pcm);
      },
    });

    input.runtimeState.stablePrefixEndMs = cloudRangeResolved.nextStablePrefixEndMs;
    let taskStartMs = cloudRangeResolved.cloudRangeMs.startMs;
    const taskEndMs = cloudRangeResolved.cloudRangeMs.endMs;
    let taskPcm = taskInput.pcm;

    const guardResult = applyStablePrefixGuard({
      taskStartMs,
      taskEndMs,
      taskPcm,
      stablePrefixEndMs: input.runtimeState.stablePrefixEndMs,
      sampleRate: input.sampleRate,
      bypassGuard: Boolean(taskInput.bypassStablePrefixGuard),
    });
    if (guardResult.skip) {
      return;
    }
    taskStartMs = guardResult.taskStartMs;
    taskPcm = guardResult.taskPcm;
    if (taskPcm.length <= 0 || taskEndMs <= taskStartMs) {
      return;
    }

    if (source === 'fallback') {
      const fallbackRangeKey = `${taskStartMs}:${taskEndMs}`;
      if (fallbackRangeKey === input.runtimeState.lastFallbackRangeKey) {
        return;
      }
      input.runtimeState.lastFallbackRangeKey = fallbackRangeKey;
    }
    if (source === 'event') {
      input.runtimeState.lastEventDrivenEnqueueAtMs = nowMs;
      input.runtimeState.lastFallbackRangeKey = null;
    }

    refineTaskSeq += 1;
    const task: RefineTask = {
      id: `seg-${refineTaskSeq}`,
      startMs: taskStartMs,
      endMs: taskEndMs,
      timelineEndMs: taskInput.timelineEndMs,
      samples: taskPcm,
    };
    input.logRefineDebug('[stt] online refine enqueue', {
      taskId: task.id,
      startMs: task.startMs,
      endMs: task.endMs,
      timelineEndMs: task.timelineEndMs ?? null,
      sampleCount: task.samples.length,
    });
    input.queueEnqueue(task);
    input.onEmitTelemetry();
  };

  return {
    enqueueRefineTask,
  };
};
