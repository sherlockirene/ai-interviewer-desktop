import { describe, expect, it } from 'vitest';

import { STT_TUNING_DEFAULTS } from '../sttTuningConfig';
import {
  resolveSttTuningPresetId,
  STT_TUNING_PRESETS,
} from '../sttTuningPresets';

describe('sttTuningPresets', () => {
  it('keeps expected gate switches for all presets', () => {
    expect(STT_TUNING_PRESETS.balanced.energyGateEnabled).toBe(true);
    expect(STT_TUNING_PRESETS.balanced.windowingEnabled).toBe(true);
    expect(STT_TUNING_PRESETS.balanced.sileroRefineEnabled).toBe(true);

    expect(STT_TUNING_PRESETS['noisy-room'].energyGateEnabled).toBe(true);
    expect(STT_TUNING_PRESETS['noisy-room'].windowingEnabled).toBe(true);
    expect(STT_TUNING_PRESETS['noisy-room'].sileroRefineEnabled).toBe(true);

    expect(STT_TUNING_PRESETS['soft-voice'].energyGateEnabled).toBe(true);
    expect(STT_TUNING_PRESETS['soft-voice'].windowingEnabled).toBe(true);
    expect(STT_TUNING_PRESETS['soft-voice'].sileroRefineEnabled).toBe(true);

    expect(STT_TUNING_PRESETS['low-latency'].energyGateEnabled).toBe(true);
    expect(STT_TUNING_PRESETS['low-latency'].windowingEnabled).toBe(true);
    expect(STT_TUNING_PRESETS['low-latency'].sileroRefineEnabled).toBe(false);
  });

  it('keeps energy gate enabled for soft voice preset', () => {
    expect(STT_TUNING_PRESETS['soft-voice'].energyGateEnabled).toBe(true);
  });

  it('keeps balanced preset less aggressive than legacy defaults', () => {
    expect(STT_TUNING_PRESETS.balanced.minSpeechMs).toBe(180);
    expect(STT_TUNING_PRESETS.balanced.preRollMs).toBe(280);
    expect(STT_TUNING_PRESETS.balanced.hangoverMs).toBe(360);
    expect(STT_TUNING_PRESETS.balanced.mergeGapMs).toBe(300);
    expect(STT_TUNING_PRESETS.balanced.sendRefineWaitMs).toBe(550);
  });

  it('keeps soft-voice more protective than balanced around boundaries', () => {
    expect(STT_TUNING_PRESETS['soft-voice'].preRollMs).toBeGreaterThan(
      STT_TUNING_PRESETS.balanced.preRollMs
    );
    expect(STT_TUNING_PRESETS['soft-voice'].hangoverMs).toBeGreaterThan(
      STT_TUNING_PRESETS.balanced.hangoverMs
    );
    expect(STT_TUNING_PRESETS['soft-voice'].minSpeechMs).toBeLessThan(
      STT_TUNING_PRESETS.balanced.minSpeechMs
    );
  });

  it('resolves balanced preset for default config', () => {
    expect(resolveSttTuningPresetId(STT_TUNING_DEFAULTS)).toBe('balanced');
  });

  it('resolves exact preset matches and falls back to custom', () => {
    expect(resolveSttTuningPresetId(STT_TUNING_PRESETS['noisy-room'])).toBe(
      'noisy-room'
    );
    expect(
      resolveSttTuningPresetId({
        ...STT_TUNING_PRESETS['noisy-room'],
        minSpeechMs: STT_TUNING_PRESETS['noisy-room'].minSpeechMs + 10,
      })
    ).toBe('custom');
  });
});
