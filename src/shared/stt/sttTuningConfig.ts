// Shared STT tuning config model with defaults and boundary normalization.

export type SttTuningConfig = {
  energyGateEnabled: boolean;
  windowingEnabled: boolean;
  sileroRefineEnabled: boolean;
  captureWindowSec: number;
  rightEdgeProtectionSec: number;
  preRollMs: number;
  hangoverMs: number;
  mergeGapMs: number;
  minSpeechMs: number;
  eventDrivenEnabled: boolean;
  adaptiveGateEnabled: boolean;
  sendRefineWaitMs: number;
  fallbackIntervalSec: number;
  refineSliceSec: number;
  minUnrefinedSec: number;
  maxQueuePending: number;
  degradeFailThreshold: number;
  recoverProbeSec: number;
  patchHighlightMs: number;
  showRefineDiagnostics: boolean;
};

type NumericLimits = {
  min: number;
  max: number;
  integer?: true;
};

const clampNumber = (value: unknown, limits: NumericLimits, fallback: number) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(limits.max, Math.max(limits.min, value));
  return limits.integer ? Math.round(clamped) : clamped;
};

const normalizeBoolean = (value: unknown, fallback: boolean) => {
  if (typeof value !== 'boolean') {
    return fallback;
  }
  return value;
};

export const STT_TUNING_DEFAULTS: SttTuningConfig = {
  energyGateEnabled: true,
  windowingEnabled: true,
  sileroRefineEnabled: true,
  captureWindowSec: 60,
  rightEdgeProtectionSec: 1.4,
  preRollMs: 280,
  hangoverMs: 360,
  mergeGapMs: 300,
  minSpeechMs: 180,
  eventDrivenEnabled: true,
  adaptiveGateEnabled: true,
  sendRefineWaitMs: 550,
  fallbackIntervalSec: 4,
  refineSliceSec: 5,
  minUnrefinedSec: 1.5,
  maxQueuePending: 24,
  degradeFailThreshold: 3,
  recoverProbeSec: 30,
  patchHighlightMs: 900,
  showRefineDiagnostics: false,
};

const STT_TUNING_LIMITS: Record<
  keyof Omit<
    SttTuningConfig,
    | 'energyGateEnabled'
    | 'windowingEnabled'
    | 'sileroRefineEnabled'
    | 'eventDrivenEnabled'
    | 'adaptiveGateEnabled'
    | 'showRefineDiagnostics'
  >,
  NumericLimits
> = {
  captureWindowSec: { min: 10, max: 60, integer: true },
  rightEdgeProtectionSec: { min: 0.2, max: 5 },
  preRollMs: { min: 80, max: 400, integer: true },
  hangoverMs: { min: 120, max: 600, integer: true },
  mergeGapMs: { min: 80, max: 500, integer: true },
  minSpeechMs: { min: 80, max: 3000, integer: true },
  sendRefineWaitMs: { min: 0, max: 800, integer: true },
  fallbackIntervalSec: { min: 1, max: 20 },
  refineSliceSec: { min: 1, max: 15 },
  minUnrefinedSec: { min: 0.5, max: 10 },
  maxQueuePending: { min: 1, max: 64, integer: true },
  degradeFailThreshold: { min: 1, max: 20, integer: true },
  recoverProbeSec: { min: 5, max: 120, integer: true },
  patchHighlightMs: { min: 100, max: 3000, integer: true },
};

export const normalizeSttTuningConfig = (
  value?: Partial<SttTuningConfig>
): SttTuningConfig => {
  const input = value ?? {};
  return {
    energyGateEnabled: true,
    windowingEnabled: normalizeBoolean(
      input.windowingEnabled,
      STT_TUNING_DEFAULTS.windowingEnabled
    ),
    sileroRefineEnabled: normalizeBoolean(
      input.sileroRefineEnabled,
      STT_TUNING_DEFAULTS.sileroRefineEnabled
    ),
    captureWindowSec: clampNumber(
      input.captureWindowSec,
      STT_TUNING_LIMITS.captureWindowSec,
      STT_TUNING_DEFAULTS.captureWindowSec
    ),
    rightEdgeProtectionSec: clampNumber(
      input.rightEdgeProtectionSec,
      STT_TUNING_LIMITS.rightEdgeProtectionSec,
      STT_TUNING_DEFAULTS.rightEdgeProtectionSec
    ),
    preRollMs: clampNumber(
      input.preRollMs,
      STT_TUNING_LIMITS.preRollMs,
      STT_TUNING_DEFAULTS.preRollMs
    ),
    hangoverMs: clampNumber(
      input.hangoverMs,
      STT_TUNING_LIMITS.hangoverMs,
      STT_TUNING_DEFAULTS.hangoverMs
    ),
    mergeGapMs: clampNumber(
      input.mergeGapMs,
      STT_TUNING_LIMITS.mergeGapMs,
      STT_TUNING_DEFAULTS.mergeGapMs
    ),
    minSpeechMs: clampNumber(
      input.minSpeechMs,
      STT_TUNING_LIMITS.minSpeechMs,
      STT_TUNING_DEFAULTS.minSpeechMs
    ),
    eventDrivenEnabled: normalizeBoolean(
      input.eventDrivenEnabled,
      STT_TUNING_DEFAULTS.eventDrivenEnabled
    ),
    adaptiveGateEnabled: normalizeBoolean(
      input.adaptiveGateEnabled,
      STT_TUNING_DEFAULTS.adaptiveGateEnabled
    ),
    sendRefineWaitMs: clampNumber(
      input.sendRefineWaitMs,
      STT_TUNING_LIMITS.sendRefineWaitMs,
      STT_TUNING_DEFAULTS.sendRefineWaitMs
    ),
    fallbackIntervalSec: clampNumber(
      input.fallbackIntervalSec,
      STT_TUNING_LIMITS.fallbackIntervalSec,
      STT_TUNING_DEFAULTS.fallbackIntervalSec
    ),
    refineSliceSec: clampNumber(
      input.refineSliceSec,
      STT_TUNING_LIMITS.refineSliceSec,
      STT_TUNING_DEFAULTS.refineSliceSec
    ),
    minUnrefinedSec: clampNumber(
      input.minUnrefinedSec,
      STT_TUNING_LIMITS.minUnrefinedSec,
      STT_TUNING_DEFAULTS.minUnrefinedSec
    ),
    maxQueuePending: clampNumber(
      input.maxQueuePending,
      STT_TUNING_LIMITS.maxQueuePending,
      STT_TUNING_DEFAULTS.maxQueuePending
    ),
    degradeFailThreshold: clampNumber(
      input.degradeFailThreshold,
      STT_TUNING_LIMITS.degradeFailThreshold,
      STT_TUNING_DEFAULTS.degradeFailThreshold
    ),
    recoverProbeSec: clampNumber(
      input.recoverProbeSec,
      STT_TUNING_LIMITS.recoverProbeSec,
      STT_TUNING_DEFAULTS.recoverProbeSec
    ),
    patchHighlightMs: clampNumber(
      input.patchHighlightMs,
      STT_TUNING_LIMITS.patchHighlightMs,
      STT_TUNING_DEFAULTS.patchHighlightMs
    ),
    showRefineDiagnostics: normalizeBoolean(
      input.showRefineDiagnostics,
      STT_TUNING_DEFAULTS.showRefineDiagnostics
    ),
  };
};
