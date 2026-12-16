import { beforeEach, describe, expect, it } from 'vitest';

import { partializeSettingsSnapshot } from '../settingsStorePersist';
import { useSettingsStore } from '../useSettingsStore';
import { STT_TUNING_PRESETS } from 'shared/stt/sttTuningPresets';

describe('sttTuningConfig in settings store', () => {
  beforeEach(() => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState(useSettingsStore.getInitialState(), true);
  });

  it('initializes with defaults', () => {
    expect(useSettingsStore.getState().sttTuningConfig).toMatchObject({
      captureWindowSec: 60,
      preRollMs: 280,
      hangoverMs: 360,
      mergeGapMs: 300,
      minSpeechMs: 180,
      sendRefineWaitMs: 550,
      eventDrivenEnabled: true,
      adaptiveGateEnabled: true,
      fallbackIntervalSec: 4,
      showRefineDiagnostics: false,
    });
    expect(useSettingsStore.getState().sttTuningPresetSelection).toBe('balanced');
    expect(useSettingsStore.getState().sttTuningCustomSnapshot).toMatchObject({
      preRollMs: 280,
      hangoverMs: 360,
    });
  });

  it('normalizes incoming values through setter', () => {
    useSettingsStore.getState().setSttTuningConfig({
      captureWindowSec: 999,
      preRollMs: 999,
      hangoverMs: -1,
      mergeGapMs: 9_999,
      sendRefineWaitMs: -100,
      fallbackIntervalSec: -3,
      adaptiveGateEnabled: false,
      showRefineDiagnostics: true,
    });

    expect(useSettingsStore.getState().sttTuningConfig).toMatchObject({
      captureWindowSec: 60,
      preRollMs: 400,
      hangoverMs: 120,
      mergeGapMs: 500,
      sendRefineWaitMs: 0,
      fallbackIntervalSec: 1,
      adaptiveGateEnabled: false,
      showRefineDiagnostics: true,
    });
  });

  it('persists sttTuningConfig', () => {
    useSettingsStore.getState().setSttTuningConfig({
      minUnrefinedSec: 2.4,
      maxQueuePending: 8,
      preRollMs: 210,
      hangoverMs: 260,
      mergeGapMs: 240,
      sendRefineWaitMs: 500,
      adaptiveGateEnabled: false,
    });

    const persisted = partializeSettingsSnapshot(
      useSettingsStore.getState()
    );
    expect(persisted.sttTuningConfig).toMatchObject({
      minUnrefinedSec: 2.4,
      maxQueuePending: 8,
      preRollMs: 210,
      hangoverMs: 260,
      mergeGapMs: 240,
      sendRefineWaitMs: 500,
      adaptiveGateEnabled: false,
    });
  });

  it('persists stt preset selection and custom snapshot', () => {
    useSettingsStore.getState().setSttTuningPresetSelection('custom');
    useSettingsStore.getState().setSttTuningCustomSnapshot({
      preRollMs: 280,
      hangoverMs: 340,
    });

    const persisted = partializeSettingsSnapshot(
      useSettingsStore.getState()
    );
    expect(persisted.sttTuningPresetSelection).toBe('custom');
    expect(persisted.sttTuningCustomSnapshot).toMatchObject({
      preRollMs: 280,
      hangoverMs: 340,
    });
  });

  it('restores custom snapshot after preset switch', () => {
    useSettingsStore.getState().setSttTuningPresetSelection('custom');
    useSettingsStore.getState().setSttTuningCustomSnapshot({
      preRollMs: 280,
      hangoverMs: 340,
    });

    useSettingsStore.getState().setSttTuningPresetSelection('low-latency');
    useSettingsStore.getState().setSttTuningConfig(STT_TUNING_PRESETS['low-latency']);

    useSettingsStore.getState().setSttTuningPresetSelection('custom');
    useSettingsStore
      .getState()
      .setSttTuningConfig(useSettingsStore.getState().sttTuningCustomSnapshot);

    expect(useSettingsStore.getState().sttTuningConfig).toMatchObject({
      preRollMs: 280,
      hangoverMs: 340,
    });
  });

  it('keeps each preset snapshot isolated when editing active profile', () => {
    useSettingsStore.getState().setSttTuningPresetSelection('balanced');
    useSettingsStore.getState().setSttTuningConfig({
      preRollMs: 260,
    });
    expect(useSettingsStore.getState().sttTuningPresetSelection).toBe(
      'balanced'
    );
    expect(useSettingsStore.getState().sttTuningConfig.preRollMs).toBe(260);

    useSettingsStore.getState().setSttTuningPresetSelection('noisy-room');
    expect(useSettingsStore.getState().sttTuningConfig.preRollMs).toBe(
      STT_TUNING_PRESETS['noisy-room'].preRollMs
    );

    useSettingsStore.getState().setSttTuningPresetSelection('balanced');
    expect(useSettingsStore.getState().sttTuningConfig.preRollMs).toBe(260);
  });

  it('resets selected preset to its baseline without switching selection', () => {
    useSettingsStore.getState().setSttTuningPresetSelection('noisy-room');
    useSettingsStore.getState().setSttTuningConfig({
      preRollMs: 360,
      hangoverMs: 520,
    });

    useSettingsStore.getState().resetSttTuningActivePreset();

    expect(useSettingsStore.getState().sttTuningPresetSelection).toBe(
      'noisy-room'
    );
    expect(useSettingsStore.getState().sttTuningConfig).toMatchObject(
      STT_TUNING_PRESETS['noisy-room']
    );
    expect(
      useSettingsStore.getState().sttTuningProfileSnapshots['noisy-room']
    ).toMatchObject(STT_TUNING_PRESETS['noisy-room']);
  });

  it('resets custom preset to balanced baseline and keeps it persisted', () => {
    useSettingsStore.getState().setSttTuningPresetSelection('custom');
    useSettingsStore.getState().setSttTuningConfig({
      preRollMs: 320,
      hangoverMs: 420,
      mergeGapMs: 300,
    });

    useSettingsStore.getState().resetSttTuningActivePreset();

    expect(useSettingsStore.getState().sttTuningPresetSelection).toBe('custom');
    expect(useSettingsStore.getState().sttTuningConfig).toMatchObject(
      STT_TUNING_PRESETS.balanced
    );
    expect(useSettingsStore.getState().sttTuningCustomSnapshot).toMatchObject(
      STT_TUNING_PRESETS.balanced
    );
    expect(
      useSettingsStore.getState().sttTuningProfileSnapshots.custom
    ).toMatchObject(STT_TUNING_PRESETS.balanced);
  });
});
