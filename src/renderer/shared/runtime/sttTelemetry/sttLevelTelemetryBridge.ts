// 将 preload STT 电平事件归一化并发布到 renderer 共享遥测真相源。
import {
  buildSttLevelSignature,
  quantizeSttLevel,
  resolveSpeechActive,
} from './sttLevelTelemetry';
import {
  __resetSttLevelTelemetryStoreForTests,
  publishSttCaptureActivity,
  publishSttLevelTelemetry,
} from './sttLevelTelemetryStore';

/** preload 发出的 STT 电平与句窗事实。 */
export interface SttLevelTelemetryPayload {
  /** 当前归一化输入电平。 */
  level: number;
  /** 当前本地窗口已捕获秒数。 */
  bufferedSeconds: number;
  /** 当前云端有效轨道秒数。 */
  cloudBufferedSeconds?: number;
  /** 当前稳定轨道秒数。 */
  stableBufferedSeconds?: number;
  /** 云端轨道单调版本。 */
  cloudTrackVersion?: number;
  /** 当前累计波形采样。 */
  waveformBins?: number[];
  /** 当前是否检测到有效语音。 */
  speechActive?: boolean;
  /** 中文：本事件来自真实采集片段，而非精炼或状态变化。 */
  captureActivity?: boolean;
  /** 当前窗口精修状态。 */
  refine?: {
    /** 当前精修生命周期。 */
    state: 'idle' | 'running' | 'patched' | 'degraded';
    /** 最近一次精修补丁。 */
    patch?: {
      /** 精修对窗口产生的变化。 */
      kind: 'drop' | 'tighten' | 'unchanged';
      /** 补丁起点，单位毫秒。 */
      startMs: number;
      /** 补丁终点，单位毫秒。 */
      endMs: number;
      /** 补丁单调序号。 */
      seq?: number;
    };
  };
}

/** 共享 STT 遥测桥接参数。 */
export interface BindSttLevelTelemetrySourceInput {
  /** 订阅 preload STT 电平事件。 */
  subscribe?: (
    /** 接收一帧 STT 电平与句窗事实。 */
    listener: (payload: SttLevelTelemetryPayload) => void
  ) => () => void;
  /** 当前消费者是否拥有遥测发布权。 */
  isActive?: () => boolean;
  /** 发布有效电平后的领域回调。 */
  onLevel?: (/** 归一化后的输入电平。 */ level: number) => void;
  /** 发布语音活动后的领域回调。 */
  onSpeechActive?: (/** 当前是否检测到语音。 */ active: boolean) => void;
  /** 发布有效窗口后的领域回调。 */
  onBufferedSeconds?: (
    /** 当前可用于业务提交的累计秒数。 */ seconds: number
  ) => void;
}

let lastAppliedSttLevelSignature: string | null = null;

const quantizeBufferedSeconds = (value: number): number =>
  Math.max(0, Math.round(value * 10) / 10);

/** 重置跨监听器的去重状态，仅供确定性测试使用。 */
export const resetSttLevelTelemetryBridgeForTests = (): void => {
  lastAppliedSttLevelSignature = null;
  __resetSttLevelTelemetryStoreForTests();
};

/** 复用统一的量化、回滚保护和共享 store 发布链路。 */
export const bindSttLevelTelemetrySource = (
  input: BindSttLevelTelemetrySourceInput
): (() => void) | undefined => {
  if (!input.subscribe) return undefined;
  let disposed = false;
  let pending = false;
  let lastAcceptedCloudTrackVersion: number | null = null;
  let lastAcceptedCloudBufferedSeconds: number | null = null;
  let latestPayload: SttLevelTelemetryPayload | null = null;

  const publishIdleTelemetrySnapshot = () => {
    publishSttLevelTelemetry({
      level: 0,
      speechActive: false,
      bufferedSeconds: 0,
      cloudBufferedSeconds: 0,
      stableBufferedSeconds: 0,
      cloudTrackVersion: 0,
      waveformBins: Array.from({ length: 48 }, () => 0),
      refine: { state: 'idle' },
    });
    input.onLevel?.(0);
    input.onSpeechActive?.(false);
    input.onBufferedSeconds?.(0);
    lastAppliedSttLevelSignature = null;
    lastAcceptedCloudTrackVersion = null;
    lastAcceptedCloudBufferedSeconds = null;
  };

  const unsubscribe = input.subscribe(payload => {
    latestPayload = payload;
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (disposed || !latestPayload) return;
      const next = latestPayload;
      latestPayload = null;
      if (input.isActive && !input.isActive()) {
        publishIdleTelemetrySnapshot();
        return;
      }
      const nextLevel = quantizeSttLevel(
        Number.isFinite(next.level) ? next.level : 0
      );
      const nextBufferedSeconds = Number.isFinite(next.bufferedSeconds)
        ? quantizeBufferedSeconds(next.bufferedSeconds)
        : 0;
      const nextCloudBufferedSeconds =
        typeof next.cloudBufferedSeconds === 'number' &&
        Number.isFinite(next.cloudBufferedSeconds)
          ? quantizeBufferedSeconds(next.cloudBufferedSeconds)
          : nextBufferedSeconds;
      const nextStableBufferedSeconds =
        typeof next.stableBufferedSeconds === 'number' &&
        Number.isFinite(next.stableBufferedSeconds)
          ? quantizeBufferedSeconds(next.stableBufferedSeconds)
          : nextCloudBufferedSeconds;
      const nextCloudTrackVersion =
        typeof next.cloudTrackVersion === 'number' &&
        Number.isFinite(next.cloudTrackVersion)
          ? Math.max(0, Math.floor(next.cloudTrackVersion))
          : 0;
      const hasIncomingCloudTrackVersion =
        typeof next.cloudTrackVersion === 'number' &&
        Number.isFinite(next.cloudTrackVersion);
      if (
        !hasIncomingCloudTrackVersion &&
        lastAcceptedCloudTrackVersion !== null
      ) {
        return;
      }
      if (hasIncomingCloudTrackVersion && nextCloudTrackVersion === 0) {
        lastAcceptedCloudTrackVersion = 0;
      }
      if (
        hasIncomingCloudTrackVersion &&
        lastAcceptedCloudTrackVersion !== null &&
        nextCloudTrackVersion < lastAcceptedCloudTrackVersion
      ) {
        return;
      }
      if (
        !hasIncomingCloudTrackVersion &&
        lastAcceptedCloudTrackVersion !== null &&
        typeof lastAcceptedCloudBufferedSeconds === 'number' &&
        nextCloudBufferedSeconds < lastAcceptedCloudBufferedSeconds
      ) {
        return;
      }
      const nextSpeechActive = resolveSpeechActive({
        speechActive: next.speechActive,
        level: nextLevel,
      });
      if (next.captureActivity) publishSttCaptureActivity(nextSpeechActive);
      const nextSignature = buildSttLevelSignature({
        level: nextLevel,
        bufferedSeconds: nextBufferedSeconds,
        cloudBufferedSeconds: nextCloudBufferedSeconds,
        stableBufferedSeconds: nextStableBufferedSeconds,
        cloudTrackVersion: nextCloudTrackVersion,
        waveformBins: next.waveformBins,
        speechActive: nextSpeechActive,
        refineState: next.refine?.state ?? 'idle',
        refinePatch: next.refine?.patch,
      });
      if (nextSignature === lastAppliedSttLevelSignature) return;
      lastAppliedSttLevelSignature = nextSignature;
      if (hasIncomingCloudTrackVersion) {
        lastAcceptedCloudTrackVersion = nextCloudTrackVersion;
        lastAcceptedCloudBufferedSeconds = nextCloudBufferedSeconds;
      }
      publishSttLevelTelemetry({
        level: nextLevel,
        speechActive: nextSpeechActive,
        bufferedSeconds: nextBufferedSeconds,
        cloudBufferedSeconds: nextCloudBufferedSeconds,
        stableBufferedSeconds: nextStableBufferedSeconds,
        cloudTrackVersion: nextCloudTrackVersion,
        waveformBins: next.waveformBins,
        refine: next.refine,
      });
      input.onLevel?.(nextLevel);
      input.onSpeechActive?.(nextSpeechActive);
      input.onBufferedSeconds?.(nextCloudBufferedSeconds);
    });
  });

  return () => {
    disposed = true;
    latestPayload = null;
    unsubscribe();
  };
};
