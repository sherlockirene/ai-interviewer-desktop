// Unit tests for STT telemetry emitter composition.
import { describe, expect, it, vi } from 'vitest';
import { createSttBatchTelemetryEmitter } from '../../shared/telemetryEmitter';

describe('telemetryEmitter', () => {
  it('emits level payload with runtime state update', () => {
    const emitLevel = vi.fn();
    const runtimeState = {
      lastLevel: 0,
      lastSpeechActive: false,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => 3,
      getCloudBufferedSeconds: () => 5,
      getRefinePendingCount: () => 0,
      getPatchHighlightMs: () => 200,
      now: () => 1000,
    });

    emitter.emit({
      level: 0.7,
      speechActive: true,
    });

    expect(runtimeState.lastLevel).toBe(0.7);
    expect(runtimeState.lastSpeechActive).toBe(true);
    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 0.7,
        bufferedSeconds: 3,
        cloudBufferedSeconds: 5,
        speechActive: true,
        refine: expect.objectContaining({ state: 'idle' }),
      })
    );
  });

  it('surfaces patched refine telemetry and updates running marker', () => {
    const emitLevel = vi.fn();
    const runtimeState = {
      lastLevel: 0.2,
      lastSpeechActive: false,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: {
        kind: 'tighten' as const,
        startMs: 10,
        endMs: 20,
        seq: 2,
        atMs: 900,
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => 1,
      getCloudBufferedSeconds: () => 2,
      getRefinePendingCount: () => 1,
      getPatchHighlightMs: () => 200,
      now: () => 1000,
    });

    emitter.emit();

    expect(runtimeState.lastRefineRunningAtMs).toBe(1000);
    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        refine: expect.objectContaining({
          state: 'running',
        }),
      })
    );
  });

  it('throttles high-frequency emissions but bypasses throttle for refine state changes', () => {
    const emitLevel = vi.fn();
    let nowMs = 1000;
    const runtimeState = {
      lastLevel: 0,
      lastSpeechActive: false,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    let refinePendingCount = 0;
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => 3,
      getCloudBufferedSeconds: () => 3,
      getRefinePendingCount: () => refinePendingCount,
      getPatchHighlightMs: () => 200,
      getMinEmitIntervalMs: () => 100,
      now: () => nowMs,
    });

    emitter.emit({ level: 0.2, speechActive: false });
    nowMs = 1050;
    emitter.emit({ level: 0.21, speechActive: false });
    expect(emitLevel).toHaveBeenCalledTimes(1);

    refinePendingCount = 1;
    emitter.emit({ level: 0.21, speechActive: false });
    expect(emitLevel).toHaveBeenCalledTimes(2);
    expect(emitLevel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        refine: expect.objectContaining({
          state: 'running',
        }),
      })
    );
  });

  it('keeps throttling when buffered seconds only increases gradually', () => {
    const emitLevel = vi.fn();
    let nowMs = 1000;
    let bufferedSeconds = 0.1;
    const runtimeState = {
      lastLevel: 0.3,
      lastSpeechActive: true,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => bufferedSeconds,
      getCloudBufferedSeconds: () => bufferedSeconds,
      getRefinePendingCount: () => 0,
      getPatchHighlightMs: () => 200,
      getMinEmitIntervalMs: () => 100,
      now: () => nowMs,
    });

    emitter.emit();
    nowMs = 1030;
    bufferedSeconds = 0.13;
    emitter.emit();
    nowMs = 1060;
    bufferedSeconds = 0.16;
    emitter.emit();

    expect(emitLevel).toHaveBeenCalledTimes(1);
  });

  it('bypasses throttle when buffered seconds resets to zero', () => {
    const emitLevel = vi.fn();
    let nowMs = 1000;
    let bufferedSeconds = 1.2;
    const runtimeState = {
      lastLevel: 0.3,
      lastSpeechActive: true,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => bufferedSeconds,
      getCloudBufferedSeconds: () => bufferedSeconds,
      getRefinePendingCount: () => 0,
      getPatchHighlightMs: () => 200,
      getMinEmitIntervalMs: () => 100,
      now: () => nowMs,
    });

    emitter.emit();
    nowMs = 1030;
    bufferedSeconds = 0;
    emitter.emit();

    expect(emitLevel).toHaveBeenCalledTimes(2);
    expect(emitLevel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
      })
    );
  });

  it('emits cloud track version for renderer-side full-window gating', () => {
    const emitLevel = vi.fn();
    const runtimeState = {
      lastLevel: 0.4,
      lastSpeechActive: true,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => 60,
      getCloudBufferedSeconds: () => 60,
      getCloudTrackVersion: () => 123,
      getRefinePendingCount: () => 0,
      getPatchHighlightMs: () => 200,
      now: () => 1000,
    } as any);

    emitter.emit();

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        cloudTrackVersion: 123,
      })
    );
  });

  it('emits stable buffered seconds for renderer stable prefix rendering', () => {
    const emitLevel = vi.fn();
    const runtimeState = {
      lastLevel: 0.4,
      lastSpeechActive: true,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => 60,
      getCloudBufferedSeconds: () => 60,
      getStableBufferedSeconds: () => 18.2,
      getCloudTrackVersion: () => 123,
      getRefinePendingCount: () => 0,
      getPatchHighlightMs: () => 200,
      now: () => 1000,
    } as any);

    emitter.emit();

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        stableBufferedSeconds: 18.2,
      })
    );
  });
  it('emits authoritative waveform bins from cloud track input', () => {
    const emitLevel = vi.fn();
    const runtimeState = {
      lastLevel: 0.4,
      lastSpeechActive: true,
      lastRefineRunningAtMs: null as number | null,
      lastRefineDegradedAtMs: null as number | null,
      lastRefinePatch: null as null | {
        kind: 'drop' | 'tighten' | 'unchanged';
        startMs: number;
        endMs: number;
        seq: number;
        atMs: number;
      },
    };
    const emitter = createSttBatchTelemetryEmitter({
      eventHandlers: { emitLevel } as any,
      runtimeState,
      getBufferedSeconds: () => 60,
      getCloudBufferedSeconds: () => 60,
      getCloudWaveformBins: () => {
        return Array.from({ length: 48 }, (_, index) =>
          index === 47 ? 0.5 : 0
        );
      },
      getRefinePendingCount: () => 0,
      getPatchHighlightMs: () => 200,
      now: () => 1000,
    } as any);

    emitter.emit();

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        waveformBins: expect.any(Array),
      })
    );
    const payload = emitLevel.mock.calls[0]?.[0];
    expect(payload.waveformBins).toHaveLength(48);
    expect(payload.waveformBins[47]).toBe(0.5);
  });

});
