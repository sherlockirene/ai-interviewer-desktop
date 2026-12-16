// Utility helpers for STT online refine runtime state and fallback guards.
export type RefinePatchSnapshot = {
  kind: 'drop' | 'tighten' | 'unchanged';
  startMs: number;
  endMs: number;
  seq: number;
  atMs: number;
};

export const shouldSkipFallbackEnqueue = (input: {
  nowMs: number;
  fallbackIntervalSec: number;
  lastEventDrivenEnqueueAtMs: number | null;
  fallbackStarvationSinceMs: number | null;
}): {
  skip: boolean;
  nextFallbackStarvationSinceMs: number | null;
} => {
  const fallbackGuardMs = Math.max(
    1000,
    Math.floor(input.fallbackIntervalSec * 2000)
  );
  const starvationGuardMs = Math.max(
    fallbackGuardMs * 2,
    Math.floor(input.fallbackIntervalSec * 4000)
  );
  if (
    input.lastEventDrivenEnqueueAtMs !== null &&
    input.nowMs - input.lastEventDrivenEnqueueAtMs < fallbackGuardMs
  ) {
    const starvationBaseMs = input.fallbackStarvationSinceMs ?? input.nowMs;
    if (input.nowMs - starvationBaseMs < starvationGuardMs) {
      return {
        skip: true,
        nextFallbackStarvationSinceMs: starvationBaseMs,
      };
    }
  }
  return {
    skip: false,
    nextFallbackStarvationSinceMs: input.nowMs,
  };
};

export const resolveRefineTelemetryState = (input: {
  nowMs: number;
  pendingCount: number;
  lastRefineRunningAtMs: number | null;
  lastRefineDegradedAtMs: number | null;
  lastRefinePatch: RefinePatchSnapshot | null;
  patchHighlightMs: number;
  runningVisibleMs: number;
  degradedVisibleMs: number;
}): {
  level:
    | { state: 'idle' | 'running' | 'degraded' }
    | {
        state: 'patched';
        patch: {
          kind: 'drop' | 'tighten' | 'unchanged';
          startMs: number;
          endMs: number;
          seq: number;
        };
      };
  nextLastRefineRunningAtMs: number | null;
} => {
  const nextLastRefineRunningAtMs =
    input.pendingCount > 0 ? input.nowMs : input.lastRefineRunningAtMs;
  const hasRecentRunning =
    nextLastRefineRunningAtMs !== null &&
    input.nowMs - nextLastRefineRunningAtMs <= input.runningVisibleMs;
  const hasRecentDegraded =
    input.lastRefineDegradedAtMs !== null &&
    input.nowMs - input.lastRefineDegradedAtMs <= input.degradedVisibleMs;
  const hasRecentPatch =
    input.lastRefinePatch !== null &&
    input.nowMs - input.lastRefinePatch.atMs <= input.patchHighlightMs;

  if (hasRecentRunning) {
    return {
      level: { state: 'running' },
      nextLastRefineRunningAtMs,
    };
  }
  if (hasRecentPatch && input.lastRefinePatch) {
    return {
      level: {
        state: 'patched',
        patch: {
          kind: input.lastRefinePatch.kind,
          startMs: input.lastRefinePatch.startMs,
          endMs: input.lastRefinePatch.endMs,
          seq: input.lastRefinePatch.seq,
        },
      },
      nextLastRefineRunningAtMs,
    };
  }
  if (hasRecentDegraded) {
    return {
      level: { state: 'degraded' },
      nextLastRefineRunningAtMs,
    };
  }
  return {
    level: { state: 'idle' },
    nextLastRefineRunningAtMs,
  };
};
