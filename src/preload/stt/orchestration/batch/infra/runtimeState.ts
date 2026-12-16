// Runtime mutable state container for batchController.
export type ResampleStats = {
  inputSampleRate: number | null;
  normalizedSampleRate: number | null;
  resampledFrames: number;
  droppedFrames: number;
};

export type RefinePatchSnapshot = {
  kind: 'drop' | 'tighten' | 'unchanged';
  startMs: number;
  endMs: number;
  seq: number;
  atMs: number;
};

export type SttBatchRuntimeState = {
  resampleStats: ResampleStats;
  lastLevel: number;
  lastSpeechActive: boolean;
  lastEventDrivenEnqueueAtMs: number | null;
  lastFallbackRangeKey: string | null;
  lastRefinePatch: RefinePatchSnapshot | null;
  refinePatchSeq: number;
  lastRefineDegradedAtMs: number | null;
  lastRefineRunningAtMs: number | null;
  fallbackStarvationSinceMs: number | null;
  stablePrefixEndMs: number;
  resetRefineRuntimeState: (fallbackStarvationSince: number | null) => void;
  resetTelemetryAndResample: () => void;
};

export const createSttBatchRuntimeState = (input: {
  resampleStats: ResampleStats;
}): SttBatchRuntimeState => {
  const state: SttBatchRuntimeState = {
    resampleStats: {
      ...input.resampleStats,
    },
    lastLevel: 0,
    lastSpeechActive: false,
    lastEventDrivenEnqueueAtMs: null,
    lastFallbackRangeKey: null,
    lastRefinePatch: null,
    refinePatchSeq: 0,
    lastRefineDegradedAtMs: null,
    lastRefineRunningAtMs: null,
    fallbackStarvationSinceMs: null,
    stablePrefixEndMs: 0,
    resetRefineRuntimeState: fallbackStarvationSince => {
      state.lastRefinePatch = null;
      state.refinePatchSeq = 0;
      state.lastEventDrivenEnqueueAtMs = null;
      state.lastFallbackRangeKey = null;
      state.lastRefineDegradedAtMs = null;
      state.lastRefineRunningAtMs = null;
      state.fallbackStarvationSinceMs = fallbackStarvationSince;
      state.stablePrefixEndMs = 0;
    },
    resetTelemetryAndResample: () => {
      state.lastLevel = 0;
      state.lastSpeechActive = false;
      state.resampleStats = {
        ...input.resampleStats,
      };
    },
  };
  return state;
};
