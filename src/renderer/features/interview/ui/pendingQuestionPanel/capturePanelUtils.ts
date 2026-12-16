// Shared helpers for pending capture panel summary and refine bins mapping.

const STT_WAVE_BIN_COUNT = 48;

export const formatVADConfigSummary = (input: {
  vadEngine: string;
  vadCompactEnabled: boolean;
  captureWindowSec: number;
  minSpeechMs: number;
  eventDrivenEnabled: boolean;
  fallbackIntervalSec: number;
  refineSliceSec: number;
  minUnrefinedSec: number;
  rightEdgeProtectionSec: number;
  maxQueuePending: number;
}) => {
  return [
    `VAD ${input.vadEngine}`,
    `compact ${input.vadCompactEnabled ? 'on' : 'off'}`,
    `window ${input.captureWindowSec}s`,
    `minSpeech ${input.minSpeechMs}ms`,
    `event ${input.eventDrivenEnabled ? 'on' : 'off'}`,
    `fallback ${input.fallbackIntervalSec}s`,
    `slice ${input.refineSliceSec}s`,
    `unrefined ${input.minUnrefinedSec}s`,
    `rightEdge ${input.rightEdgeProtectionSec}s`,
    `queue ${input.maxQueuePending}`,
  ].join(' · ');
};

export const toRefinePatchBins = (input: {
  patch?: {
    kind: 'drop' | 'tighten' | 'unchanged';
    startMs: number;
    endMs: number;
    seq?: number;
  };
  windowSec: number;
}) => {
  if (!input.patch) {
    return undefined;
  }
  const durationMs = Math.max(1, Math.floor(input.windowSec * 1000));
  const startMs = Math.max(0, Math.min(durationMs, input.patch.startMs));
  const endMs = Math.max(0, Math.min(durationMs, input.patch.endMs));
  if (endMs <= startMs) {
    return undefined;
  }
  const maxIndex = STT_WAVE_BIN_COUNT - 1;
  const start = Math.max(
    0,
    Math.min(maxIndex, Math.floor((startMs / durationMs) * maxIndex))
  );
  const end = Math.max(
    start + 1,
    Math.min(
      STT_WAVE_BIN_COUNT,
      Math.ceil((endMs / durationMs) * STT_WAVE_BIN_COUNT)
    )
  );
  return {
    start,
    end,
    kind: input.patch.kind,
    seq: input.patch.seq,
  };
};
