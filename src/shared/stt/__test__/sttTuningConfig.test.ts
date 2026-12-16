import { describe, expect, it } from 'vitest';

import {
  normalizeSttTuningConfig,
  STT_TUNING_DEFAULTS,
} from '../sttTuningConfig';

describe('sttTuningConfig', () => {
  it('falls back to defaults when input is missing', () => {
    expect(normalizeSttTuningConfig()).toEqual(STT_TUNING_DEFAULTS);
  });

  it('exposes softened balanced defaults for speech continuity', () => {
    expect(STT_TUNING_DEFAULTS.preRollMs).toBe(280);
    expect(STT_TUNING_DEFAULTS.hangoverMs).toBe(360);
    expect(STT_TUNING_DEFAULTS.mergeGapMs).toBe(300);
    expect(STT_TUNING_DEFAULTS.minSpeechMs).toBe(180);
    expect(STT_TUNING_DEFAULTS.sendRefineWaitMs).toBe(550);
  });

  it('clamps numeric values into safe ranges', () => {
    const next = normalizeSttTuningConfig({
      captureWindowSec: 999,
      rightEdgeProtectionSec: -1,
      preRollMs: 999,
      hangoverMs: 20,
      mergeGapMs: -30,
      sendRefineWaitMs: 9000,
      fallbackIntervalSec: 0.1,
      maxQueuePending: 9999,
      patchHighlightMs: 20_000,
    });

    expect(next.captureWindowSec).toBe(60);
    expect(next.rightEdgeProtectionSec).toBe(0.2);
    expect(next.preRollMs).toBe(400);
    expect(next.hangoverMs).toBe(120);
    expect(next.mergeGapMs).toBe(80);
    expect(next.sendRefineWaitMs).toBe(800);
    expect(next.fallbackIntervalSec).toBe(1);
    expect(next.maxQueuePending).toBe(64);
    expect(next.patchHighlightMs).toBe(3_000);
  });

  it('keeps valid values while forcing energy gate enabled', () => {
    const next = normalizeSttTuningConfig({
      energyGateEnabled: false,
      windowingEnabled: false,
      sileroRefineEnabled: false,
      eventDrivenEnabled: false,
      adaptiveGateEnabled: false,
      showRefineDiagnostics: true,
      preRollMs: 180,
      hangoverMs: 300,
      mergeGapMs: 260,
      sendRefineWaitMs: 600,
      refineSliceSec: 6,
      degradeFailThreshold: 10,
      recoverProbeSec: 45,
    });

    expect(next.energyGateEnabled).toBe(true);
    expect(next.windowingEnabled).toBe(false);
    expect(next.sileroRefineEnabled).toBe(false);
    expect(next.eventDrivenEnabled).toBe(false);
    expect(next.adaptiveGateEnabled).toBe(false);
    expect(next.showRefineDiagnostics).toBe(true);
    expect(next.preRollMs).toBe(180);
    expect(next.hangoverMs).toBe(300);
    expect(next.mergeGapMs).toBe(260);
    expect(next.sendRefineWaitMs).toBe(600);
    expect(next.refineSliceSec).toBe(6);
    expect(next.degradeFailThreshold).toBe(10);
    expect(next.recoverProbeSec).toBe(45);
  });
});
