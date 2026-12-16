// Preset definitions for STT tuning UX.
import type { SttTuningConfig } from './sttTuningConfig';
import { STT_TUNING_DEFAULTS } from './sttTuningConfig';

export type SttTuningPresetId =
  | 'balanced'
  | 'noisy-room'
  | 'soft-voice'
  | 'low-latency';

export type SttTuningPresetResolvedId = SttTuningPresetId | 'custom';

export const STT_TUNING_PRESET_IDS: SttTuningPresetId[] = [
  'balanced',
  'noisy-room',
  'soft-voice',
  'low-latency',
];

export const STT_TUNING_PRESETS: Record<SttTuningPresetId, SttTuningConfig> = {
  balanced: STT_TUNING_DEFAULTS,
  'noisy-room': {
    ...STT_TUNING_DEFAULTS,
    energyGateEnabled: true,
    adaptiveGateEnabled: true,
    preRollMs: 340,
    hangoverMs: 460,
    mergeGapMs: 340,
    minSpeechMs: 320,
    captureWindowSec: 60,
    rightEdgeProtectionSec: 1.8,
    sendRefineWaitMs: 680,
    refineSliceSec: 4,
    fallbackIntervalSec: 3,
    minUnrefinedSec: 1.8,
    maxQueuePending: 20,
  },
  'soft-voice': {
    ...STT_TUNING_DEFAULTS,
    energyGateEnabled: true,
    adaptiveGateEnabled: true,
    preRollMs: 340,
    hangoverMs: 420,
    mergeGapMs: 340,
    minSpeechMs: 120,
    rightEdgeProtectionSec: 1.7,
    sendRefineWaitMs: 650,
    refineSliceSec: 6,
    fallbackIntervalSec: 5,
  },
  'low-latency': {
    ...STT_TUNING_DEFAULTS,
    preRollMs: 140,
    hangoverMs: 180,
    mergeGapMs: 100,
    minSpeechMs: 140,
    captureWindowSec: 24,
    rightEdgeProtectionSec: 0.8,
    sileroRefineEnabled: false,
    eventDrivenEnabled: false,
    sendRefineWaitMs: 80,
    fallbackIntervalSec: 2,
    refineSliceSec: 3,
    maxQueuePending: 12,
    recoverProbeSec: 20,
  },
};

const isPresetMatch = (
  preset: SttTuningConfig,
  current: SttTuningConfig
): boolean => {
  const presetKeys = Object.keys(preset) as Array<keyof SttTuningConfig>;
  for (const key of presetKeys) {
    if (preset[key] !== current[key]) {
      return false;
    }
  }
  return true;
};

export const resolveSttTuningPresetId = (
  config: SttTuningConfig
): SttTuningPresetResolvedId => {
  for (const presetId of STT_TUNING_PRESET_IDS) {
    if (isPresetMatch(STT_TUNING_PRESETS[presetId], config)) {
      return presetId;
    }
  }
  return 'custom';
};
