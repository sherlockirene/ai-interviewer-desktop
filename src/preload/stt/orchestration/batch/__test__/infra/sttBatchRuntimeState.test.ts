// Unit tests for STT batch runtime state container.
import { describe, expect, it } from 'vitest';
import {
  createSttBatchRuntimeState,
  type ResampleStats,
} from '../../infra/runtimeState';

describe('runtimeState', () => {
  const baseResample: ResampleStats = {
    inputSampleRate: null,
    normalizedSampleRate: null,
    resampledFrames: 0,
    droppedFrames: 0,
  };

  it('resets refine runtime state with configurable starvation marker', () => {
    const state = createSttBatchRuntimeState({
      resampleStats: baseResample,
    });
    state.lastRefinePatch = {
      kind: 'tighten',
      startMs: 10,
      endMs: 20,
      seq: 1,
      atMs: 100,
    };
    state.refinePatchSeq = 10;
    state.lastEventDrivenEnqueueAtMs = 123;
    state.lastFallbackRangeKey = 'a:b';
    state.lastRefineDegradedAtMs = 99;
    state.lastRefineRunningAtMs = 98;
    state.stablePrefixEndMs = 500;

    state.resetRefineRuntimeState(777);

    expect(state.lastRefinePatch).toBeNull();
    expect(state.refinePatchSeq).toBe(0);
    expect(state.lastEventDrivenEnqueueAtMs).toBeNull();
    expect(state.lastFallbackRangeKey).toBeNull();
    expect(state.lastRefineDegradedAtMs).toBeNull();
    expect(state.lastRefineRunningAtMs).toBeNull();
    expect(state.stablePrefixEndMs).toBe(0);
    expect(state.fallbackStarvationSinceMs).toBe(777);
  });

  it('resets telemetry and resample stats to defaults', () => {
    const state = createSttBatchRuntimeState({
      resampleStats: baseResample,
    });
    state.lastLevel = 0.8;
    state.lastSpeechActive = true;
    state.resampleStats = {
      inputSampleRate: 44_100,
      normalizedSampleRate: 16_000,
      resampledFrames: 1000,
      droppedFrames: 20,
    };

    state.resetTelemetryAndResample();

    expect(state.lastLevel).toBe(0);
    expect(state.lastSpeechActive).toBe(false);
    expect(state.resampleStats).toEqual(baseResample);
  });
});
