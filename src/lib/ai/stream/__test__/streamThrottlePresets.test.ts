// src/lib/ai/stream/__test__/streamThrottlePresets.test.ts
import { describe, it, expect } from 'vitest';
import {
  STREAM_THROTTLE_PRESETS,
  getPresetLabel,
  detectPresetFromSettings,
  CUSTOM_PRESET,
} from '../streamThrottlePresets';

describe('streamThrottlePresets', () => {
  it('has correct preset values', () => {
    expect(STREAM_THROTTLE_PRESETS.smooth).toEqual({
      contentBaseInterval: 50,
      reasoningBaseInterval: 80,
    });
    expect(STREAM_THROTTLE_PRESETS.balanced).toEqual({
      contentBaseInterval: 30,
      reasoningBaseInterval: 50,
    });
    expect(STREAM_THROTTLE_PRESETS.performance).toEqual({
      contentBaseInterval: 30,
      reasoningBaseInterval: 30,
    });
  });

  it('returns correct labels', () => {
    expect(getPresetLabel('smooth')).toBe('Smooth');
    expect(getPresetLabel('balanced')).toBe('Balanced');
    expect(getPresetLabel('performance')).toBe('Performance');
  });

  it('detects preset from settings', () => {
    expect(
      detectPresetFromSettings({
        contentBaseInterval: 50,
        reasoningBaseInterval: 80,
      })
    ).toBe('smooth');

    expect(
      detectPresetFromSettings({
        contentBaseInterval: 30,
        reasoningBaseInterval: 50,
      })
    ).toBe('balanced');

    expect(
      detectPresetFromSettings({
        contentBaseInterval: 45,
        reasoningBaseInterval: 60,
      })
    ).toBe(CUSTOM_PRESET);
  });
});
