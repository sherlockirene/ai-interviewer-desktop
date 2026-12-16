// src/lib/ai/stream/streamThrottlePresets.ts
import type { StreamThrottleSettings } from './streamThrottleConfig';

export type StreamThrottlePreset = 'smooth' | 'balanced' | 'performance';
export const CUSTOM_PRESET = 'custom';
export type ActiveStreamThrottlePreset = StreamThrottlePreset | typeof CUSTOM_PRESET;

export const STREAM_THROTTLE_PRESETS: Record<
  StreamThrottlePreset,
  Omit<StreamThrottleSettings, 'enabled'>
> = {
  smooth: {
    contentBaseInterval: 50,
    reasoningBaseInterval: 80,
  },
  balanced: {
    contentBaseInterval: 30,
    reasoningBaseInterval: 50,
  },
  performance: {
    contentBaseInterval: 30,
    reasoningBaseInterval: 30,
  },
};

export const getPresetLabel = (preset: StreamThrottlePreset): string => {
  const labels: Record<StreamThrottlePreset, string> = {
    smooth: 'Smooth',
    balanced: 'Balanced',
    performance: 'Performance',
  };
  return labels[preset];
};

export const detectPresetFromSettings = (
  settings: Omit<StreamThrottleSettings, 'enabled'>
): StreamThrottlePreset | typeof CUSTOM_PRESET => {
  for (const [key, preset] of Object.entries(STREAM_THROTTLE_PRESETS)) {
    if (
      preset.contentBaseInterval === settings.contentBaseInterval &&
      preset.reasoningBaseInterval === settings.reasoningBaseInterval
    ) {
      return key as StreamThrottlePreset;
    }
  }
  return CUSTOM_PRESET;
};
