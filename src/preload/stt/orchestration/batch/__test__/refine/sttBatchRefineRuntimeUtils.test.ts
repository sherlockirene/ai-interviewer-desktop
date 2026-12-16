// Unit tests for STT refine runtime decision helpers.
import { describe, expect, it } from 'vitest';
import {
  resolveRefineTelemetryState,
  shouldSkipFallbackEnqueue,
  type RefinePatchSnapshot,
} from '../../refine/refineTelemetryState';

describe('refineTelemetryState', () => {
  it('skips fallback enqueue within fallback guard and starvation window', () => {
    const result = shouldSkipFallbackEnqueue({
      nowMs: 10_000,
      fallbackIntervalSec: 2,
      lastEventDrivenEnqueueAtMs: 9_000,
      fallbackStarvationSinceMs: 9_500,
    });

    expect(result.skip).toBe(true);
    expect(result.nextFallbackStarvationSinceMs).toBe(9_500);
  });

  it('allows fallback enqueue after starvation window', () => {
    const result = shouldSkipFallbackEnqueue({
      nowMs: 30_000,
      fallbackIntervalSec: 2,
      lastEventDrivenEnqueueAtMs: 29_000,
      fallbackStarvationSinceMs: 10_000,
    });

    expect(result.skip).toBe(false);
    expect(result.nextFallbackStarvationSinceMs).toBe(30_000);
  });

  it('allows fallback enqueue without recent event-driven enqueue', () => {
    const result = shouldSkipFallbackEnqueue({
      nowMs: 10_000,
      fallbackIntervalSec: 2,
      lastEventDrivenEnqueueAtMs: null,
      fallbackStarvationSinceMs: null,
    });

    expect(result.skip).toBe(false);
    expect(result.nextFallbackStarvationSinceMs).toBe(10_000);
  });

  it('resolves refine telemetry state with running priority', () => {
    const patch: RefinePatchSnapshot = {
      kind: 'tighten',
      startMs: 10,
      endMs: 20,
      seq: 1,
      atMs: 5_000,
    };
    const result = resolveRefineTelemetryState({
      nowMs: 5_100,
      pendingCount: 1,
      lastRefineRunningAtMs: null,
      lastRefineDegradedAtMs: 5_000,
      lastRefinePatch: patch,
      patchHighlightMs: 200,
      runningVisibleMs: 400,
      degradedVisibleMs: 1_200,
    });

    expect(result.level.state).toBe('running');
    expect(result.nextLastRefineRunningAtMs).toBe(5_100);
  });

  it('resolves refine telemetry state patched with patch payload', () => {
    const patch: RefinePatchSnapshot = {
      kind: 'drop',
      startMs: 100,
      endMs: 200,
      seq: 3,
      atMs: 10_000,
    };
    const result = resolveRefineTelemetryState({
      nowMs: 10_100,
      pendingCount: 0,
      lastRefineRunningAtMs: 9_000,
      lastRefineDegradedAtMs: 8_000,
      lastRefinePatch: patch,
      patchHighlightMs: 200,
      runningVisibleMs: 400,
      degradedVisibleMs: 1_200,
    });

    expect(result.level).toEqual({
      state: 'patched',
      patch: {
        kind: 'drop',
        startMs: 100,
        endMs: 200,
        seq: 3,
      },
    });
  });

  it('resolves refine telemetry state degraded then idle by time windows', () => {
    const degraded = resolveRefineTelemetryState({
      nowMs: 10_500,
      pendingCount: 0,
      lastRefineRunningAtMs: 9_000,
      lastRefineDegradedAtMs: 10_000,
      lastRefinePatch: null,
      patchHighlightMs: 200,
      runningVisibleMs: 400,
      degradedVisibleMs: 1_200,
    });
    expect(degraded.level.state).toBe('degraded');

    const idle = resolveRefineTelemetryState({
      nowMs: 12_500,
      pendingCount: 0,
      lastRefineRunningAtMs: 9_000,
      lastRefineDegradedAtMs: 10_000,
      lastRefinePatch: null,
      patchHighlightMs: 200,
      runningVisibleMs: 400,
      degradedVisibleMs: 1_200,
    });
    expect(idle.level.state).toBe('idle');
  });
});
