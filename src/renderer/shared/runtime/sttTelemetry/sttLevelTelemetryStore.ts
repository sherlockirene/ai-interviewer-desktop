// Shared store for STT level telemetry, consumed by UI hooks.
import {
  buildSttLevelSignature,
  quantizeSttLevel,
  resolveSpeechActive,
} from './sttLevelTelemetry';

export type SttLevelTelemetrySnapshot = {
  level: number;
  speechActive: boolean;
  bufferedSeconds: number;
  cloudBufferedSeconds: number;
  stableBufferedSeconds: number;
  cloudTrackVersion: number;
  waveformBins: number[];
  refineState: 'idle' | 'running' | 'patched' | 'degraded';
  refinePatch?: {
    kind: 'drop' | 'tighten' | 'unchanged';
    startMs: number;
    endMs: number;
    seq?: number;
  };
};

const quantizeBufferedSeconds = (value: number): number =>
  Math.max(0, Math.round(value * 10) / 10);

const EMPTY_SNAPSHOT: SttLevelTelemetrySnapshot = {
  level: 0,
  speechActive: false,
  bufferedSeconds: 0,
  cloudBufferedSeconds: 0,
  stableBufferedSeconds: 0,
  cloudTrackVersion: 0,
  waveformBins: Array.from({ length: 48 }, () => 0),
  refineState: 'idle',
  refinePatch: undefined,
};

let snapshot: SttLevelTelemetrySnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();
const captureActivityListeners = new Set<(speech: boolean) => void>();

/** 中文：订阅真实音频采集心跳，与界面遥测去重独立。 */
export const subscribeSttCaptureActivity = (
  listener: (speech: boolean) => void
): (() => void) => {
  captureActivityListeners.add(listener);
  return () => {
    captureActivityListeners.delete(listener);
  };
};

/** 中文：仅由已通过活动会话校验的采集事件调用。 */
export const publishSttCaptureActivity = (speech: boolean): void => {
  for (const listener of captureActivityListeners) listener(speech);
};

const isSnapshotSame = (
  left: SttLevelTelemetrySnapshot,
  right: SttLevelTelemetrySnapshot
): boolean => {
  return (
    buildSttLevelSignature({
      level: left.level,
      speechActive: left.speechActive,
      bufferedSeconds: left.bufferedSeconds,
      cloudBufferedSeconds: left.cloudBufferedSeconds,
      stableBufferedSeconds: left.stableBufferedSeconds,
      cloudTrackVersion: left.cloudTrackVersion,
      waveformBins: left.waveformBins,
      refineState: left.refineState,
      refinePatch: left.refinePatch,
    }) ===
    buildSttLevelSignature({
      level: right.level,
      speechActive: right.speechActive,
      bufferedSeconds: right.bufferedSeconds,
      cloudBufferedSeconds: right.cloudBufferedSeconds,
      stableBufferedSeconds: right.stableBufferedSeconds,
      cloudTrackVersion: right.cloudTrackVersion,
      waveformBins: right.waveformBins,
      refineState: right.refineState,
      refinePatch: right.refinePatch,
    })
  );
};

export const getSttLevelTelemetrySnapshot = (): SttLevelTelemetrySnapshot =>
  snapshot;

export const subscribeSttLevelTelemetry = (
  listener: () => void
): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const publishSttLevelTelemetry = (input: {
  level: number;
  speechActive?: boolean;
  bufferedSeconds: number;
  cloudBufferedSeconds?: number;
  stableBufferedSeconds?: number;
  cloudTrackVersion?: number;
  waveformBins?: number[];
  refine?: {
    state: 'idle' | 'running' | 'patched' | 'degraded';
    patch?: {
      kind: 'drop' | 'tighten' | 'unchanged';
      startMs: number;
      endMs: number;
      seq?: number;
    };
  };
}) => {
  const hasCloudTrackBaseline = snapshot.cloudTrackVersion > 0;
  const hasIncomingVersion =
    typeof input.cloudTrackVersion === 'number' &&
    Number.isFinite(input.cloudTrackVersion);
  if (!hasIncomingVersion && hasCloudTrackBaseline) {
    return;
  }
  const nextLevel = quantizeSttLevel(
    Number.isFinite(input.level) ? input.level : 0
  );
  const nextBufferedSeconds = Number.isFinite(input.bufferedSeconds)
    ? quantizeBufferedSeconds(input.bufferedSeconds)
    : 0;
  const nextCloudBufferedSeconds =
    typeof input.cloudBufferedSeconds === 'number' &&
    Number.isFinite(input.cloudBufferedSeconds)
      ? quantizeBufferedSeconds(input.cloudBufferedSeconds)
      : nextBufferedSeconds;
  const nextCloudTrackVersion = hasIncomingVersion
    ? Math.max(0, Math.floor(input.cloudTrackVersion as number))
    : snapshot.cloudTrackVersion;
  const isResetToZero =
    nextLevel === 0 &&
    !resolveSpeechActive({
      speechActive: input.speechActive,
      level: nextLevel,
    }) &&
    nextBufferedSeconds === 0 &&
    nextCloudBufferedSeconds === 0;
  if (
    hasIncomingVersion &&
    nextCloudTrackVersion < snapshot.cloudTrackVersion &&
    !isResetToZero
  ) {
    return;
  }
  const isUnversionedCloudRollback =
    !hasIncomingVersion &&
    hasCloudTrackBaseline &&
    nextCloudBufferedSeconds < snapshot.cloudBufferedSeconds;
  if (isUnversionedCloudRollback && !isResetToZero) {
    return;
  }
  const nextStableBufferedSeconds =
    typeof input.stableBufferedSeconds === 'number' &&
    Number.isFinite(input.stableBufferedSeconds)
      ? quantizeBufferedSeconds(input.stableBufferedSeconds)
      : nextCloudBufferedSeconds;
  const nextSpeechActive = resolveSpeechActive({
    speechActive: input.speechActive,
    level: nextLevel,
  });
  const nextWaveformBins = Array.isArray(input.waveformBins)
    ? input.waveformBins.map(item =>
        Math.max(0, Math.min(1, Number.isFinite(item) ? item : 0))
      )
    : snapshot.waveformBins;
  const nextRefineState = input.refine?.state ?? 'idle';
  const nextRefinePatch =
    input.refine?.patch &&
    Number.isFinite(input.refine.patch.startMs) &&
    Number.isFinite(input.refine.patch.endMs)
      ? {
          kind: input.refine.patch.kind,
          startMs: Math.max(0, Math.floor(input.refine.patch.startMs)),
          endMs: Math.max(0, Math.floor(input.refine.patch.endMs)),
          seq:
            typeof input.refine.patch.seq === 'number' &&
            Number.isFinite(input.refine.patch.seq)
              ? Math.max(0, Math.floor(input.refine.patch.seq))
              : undefined,
        }
      : undefined;
  const nextSnapshot: SttLevelTelemetrySnapshot = {
    level: nextLevel,
    speechActive: nextSpeechActive,
    bufferedSeconds: nextBufferedSeconds,
    cloudBufferedSeconds: nextCloudBufferedSeconds,
    stableBufferedSeconds: nextStableBufferedSeconds,
    cloudTrackVersion: nextCloudTrackVersion,
    waveformBins: nextWaveformBins,
    refineState: nextRefineState,
    refinePatch: nextRefinePatch,
  };
  if (isSnapshotSame(snapshot, nextSnapshot)) {
    return;
  }
  snapshot = nextSnapshot;
  for (const listener of listeners) {
    listener();
  }
};

export const __resetSttLevelTelemetryStoreForTests = () => {
  snapshot = EMPTY_SNAPSHOT;
  listeners.clear();
  captureActivityListeners.clear();
};
