// Telemetry emitter for STT batch level and refine status.
import type { ReturnTypeOfCreateSttEventHandlers } from '../../../api/sttStateSync';
import type { SttBatchRuntimeState } from '../infra/runtimeState';
import { resolveRefineTelemetryState } from '../refine/refineTelemetryState';

const ONLINE_REFINE_DEGRADED_VISIBLE_MS = 1200;
const ONLINE_REFINE_RUNNING_VISIBLE_MS = 400;
const DEFAULT_LEVEL_EMIT_INTERVAL_MS = 80;
const BUFFER_RESET_EPSILON_SECONDS = 0.05;
const isBufferResetToZero = (
  previous: number | null,
  current: number
): boolean => previous !== null && previous > 0 && current === 0;
const isBufferBacktrack = (previous: number | null, current: number): boolean =>
  previous !== null && current + BUFFER_RESET_EPSILON_SECONDS < previous;

export const createSttBatchTelemetryEmitter = (input: {
  eventHandlers: Pick<ReturnTypeOfCreateSttEventHandlers, 'emitLevel'>;
  runtimeState: Pick<
    SttBatchRuntimeState,
    | 'lastLevel'
    | 'lastSpeechActive'
    | 'lastRefineRunningAtMs'
    | 'lastRefineDegradedAtMs'
    | 'lastRefinePatch'
  >;
  getBufferedSeconds: () => number;
  getCloudBufferedSeconds: () => number;
  getStableBufferedSeconds?: () => number;
  getCloudTrackVersion?: () => number;
  getCloudWaveformBins?: () => number[];
  getRefinePendingCount: () => number;
  getPatchHighlightMs: () => number;
  getMinEmitIntervalMs?: () => number;
  now: () => number;
}) => {
  let lastEmitAtMs: number | null = null;
  let lastEmittedSpeechActive: boolean | null = null;
  let lastEmittedRefineState:
    | 'idle'
    | 'running'
    | 'patched'
    | 'degraded'
    | null = null;
  let lastEmittedRefinePatchSeq: number | null = null;
  let lastEmittedBufferedSeconds: number | null = null;
  let lastEmittedCloudBufferedSeconds: number | null = null;
  const getMinEmitIntervalMs =
    input.getMinEmitIntervalMs ?? (() => DEFAULT_LEVEL_EMIT_INTERVAL_MS);

  const resolveRefineLevelTelemetry = () => {
    const telemetry = resolveRefineTelemetryState({
      nowMs: input.now(),
      pendingCount: input.getRefinePendingCount(),
      lastRefineRunningAtMs: input.runtimeState.lastRefineRunningAtMs,
      lastRefineDegradedAtMs: input.runtimeState.lastRefineDegradedAtMs,
      lastRefinePatch: input.runtimeState.lastRefinePatch,
      patchHighlightMs: input.getPatchHighlightMs(),
      runningVisibleMs: ONLINE_REFINE_RUNNING_VISIBLE_MS,
      degradedVisibleMs: ONLINE_REFINE_DEGRADED_VISIBLE_MS,
    });
    input.runtimeState.lastRefineRunningAtMs =
      telemetry.nextLastRefineRunningAtMs;
    return telemetry.level;
  };

  return {
    emit: (payload?: {
      level?: number;
      speechActive?: boolean;
      captureActivity?: boolean;
    }) => {
      if (typeof payload?.level === 'number') {
        input.runtimeState.lastLevel = payload.level;
      }
      if (typeof payload?.speechActive === 'boolean') {
        input.runtimeState.lastSpeechActive = payload.speechActive;
      }
      const refineLevel = resolveRefineLevelTelemetry();
      const nowMs = input.now();
      const bufferedSeconds = input.getBufferedSeconds();
      const cloudBufferedSeconds = input.getCloudBufferedSeconds();
      const cloudTrackVersion =
        typeof input.getCloudTrackVersion === 'function'
          ? input.getCloudTrackVersion()
          : 0;
      const waveformBins =
        typeof input.getCloudWaveformBins === 'function'
          ? input.getCloudWaveformBins()
          : undefined;
      const stableBufferedSeconds =
        typeof input.getStableBufferedSeconds === 'function'
          ? input.getStableBufferedSeconds()
          : cloudBufferedSeconds;
      const nextRefinePatchSeq =
        refineLevel.state === 'patched' &&
        typeof refineLevel.patch.seq === 'number'
          ? refineLevel.patch.seq
          : null;
      const bufferedResetToZero = isBufferResetToZero(
        lastEmittedBufferedSeconds,
        bufferedSeconds
      );
      const cloudBufferedResetToZero = isBufferResetToZero(
        lastEmittedCloudBufferedSeconds,
        cloudBufferedSeconds
      );
      const bufferedBacktrack = isBufferBacktrack(
        lastEmittedBufferedSeconds,
        bufferedSeconds
      );
      const cloudBufferedBacktrack = isBufferBacktrack(
        lastEmittedCloudBufferedSeconds,
        cloudBufferedSeconds
      );
      const shouldBypassThrottle =
        lastEmittedSpeechActive === null ||
        lastEmittedRefineState === null ||
        lastEmittedSpeechActive !== input.runtimeState.lastSpeechActive ||
        lastEmittedRefineState !== refineLevel.state ||
        lastEmittedRefinePatchSeq !== nextRefinePatchSeq ||
        bufferedResetToZero ||
        cloudBufferedResetToZero ||
        bufferedBacktrack ||
        cloudBufferedBacktrack;
      const minEmitIntervalMs = Math.max(0, Math.floor(getMinEmitIntervalMs()));
      const elapsedMs =
        lastEmitAtMs === null ? Number.POSITIVE_INFINITY : nowMs - lastEmitAtMs;
      if (!shouldBypassThrottle && elapsedMs < minEmitIntervalMs) {
        return;
      }

      input.eventHandlers.emitLevel?.({
        level: input.runtimeState.lastLevel,
        bufferedSeconds,
        cloudBufferedSeconds,
        stableBufferedSeconds,
        cloudTrackVersion,
        waveformBins,
        speechActive: input.runtimeState.lastSpeechActive,
        captureActivity: payload?.captureActivity === true,
        refine: refineLevel,
      });
      lastEmitAtMs = nowMs;
      lastEmittedSpeechActive = input.runtimeState.lastSpeechActive;
      lastEmittedRefineState = refineLevel.state;
      lastEmittedRefinePatchSeq = nextRefinePatchSeq;
      lastEmittedBufferedSeconds = bufferedSeconds;
      lastEmittedCloudBufferedSeconds = cloudBufferedSeconds;
    },
  };
};
