// Start/stop lifecycle orchestration for STT batch session.
import type { AudioCaptureSession } from 'lib/audio/capture/AudioCaptureSession';
import type { AppError } from 'shared/appError';
import type { AudioChunk } from 'shared/audio/types';
import type { SttListenConfig, SttSessionMode } from 'shared/stt/types';

export const createSttBatchSessionLifecycle = (input: {
  /** 中文：判断当前冻结路由是否满足启动前的授权/配置条件。 */
  canStart: () => boolean;
  /** 中文：提供当前冻结 Provider 标识，仅用于日志和诊断，不参与流程分支。 */
  getProviderId: () => string;
  /** 中文：返回当前请求冻结后实际使用的唯一 STT 会话模式。 */
  getSessionMode: () => SttSessionMode;
  getActiveLanguage: () => string | undefined;
  setActiveLanguage: (value: string | undefined) => void;
  isListening: () => boolean;
  setListening: (value: boolean) => void;
  prepareBeforeStart: (config?: SttListenConfig) => void;
  applyStartRuntime: (config?: SttListenConfig) => void;
  session: Pick<AudioCaptureSession, 'onData' | 'offData' | 'start' | 'stop'>;
  handleChunk: (chunk: AudioChunk) => void;
  resolveCaptureConfig: (config?: SttListenConfig) => {
    /** 中文：统一音频来源解析后的采集模式。 */
    mode: 'system' | 'device';
    /** 中文：设备采集模式下使用的系统设备标识。 */
    deviceId?: string;
  };
  mapCaptureError: (error: unknown) => AppError;
  startFallbackRefineTimer: () => void;
  stopFallbackRefineTimer: () => void;
  startPartialTimer: () => void;
  clearPartialTimer: () => void;
  /** 中文：停止前取消所有未完成的 Provider 请求，阻止旧结果进入下一会话。 */
  cancelPendingRequests: () => void;
  runFinalTranscription: () => Promise<void>;
  releaseActivePreview: () => void;
  discardPendingAudio?: () => Promise<void> | void;
  resetAfterStop: () => void;
  logInfo: (message: string, payload: Record<string, unknown>) => void;
  logWarn: (message: string, payload: Record<string, unknown>) => void;
}) => {
  let stopInFlight: Promise<void> | null = null;

  const start = async (config?: SttListenConfig) => {
    if (stopInFlight) {
      await stopInFlight;
    }
    if (!input.canStart()) {
      const error: AppError = { code: 'provider_not_configured' };
      throw error;
    }
    if (input.isListening()) {
      return;
    }

    input.prepareBeforeStart(config);
    input.setActiveLanguage(config?.language);
    input.applyStartRuntime(config);
    if (input.getSessionMode() === 'sentence_window_commit') {
      input.startFallbackRefineTimer();
    } else {
      input.stopFallbackRefineTimer();
    }
    input.session.onData(input.handleChunk);
    input.setListening(true);
    const captureConfig = input.resolveCaptureConfig(config);

    try {
      input.logInfo('[stt] capture start', {
        providerId: input.getProviderId(),
        captureMode: captureConfig.mode,
        captureDeviceId:
          'deviceId' in captureConfig ? captureConfig.deviceId : null,
        language: input.getActiveLanguage() ?? null,
      });
      await input.session.start(captureConfig);
    } catch (error) {
      const rawName =
        error && typeof error === 'object'
          ? (error as { name?: unknown }).name
          : undefined;
      const rawMessage =
        error && typeof error === 'object'
          ? (error as { message?: unknown }).message
          : undefined;
      const rawConstraint =
        error && typeof error === 'object'
          ? (error as { constraint?: unknown }).constraint
          : undefined;
      input.logWarn('[stt] capture start failed', {
        providerId: input.getProviderId(),
        captureMode: captureConfig.mode,
        requestedDeviceId:
          'deviceId' in captureConfig ? captureConfig.deviceId : null,
        errorName:
          error instanceof Error
            ? error.name
            : typeof rawName === 'string'
              ? rawName
              : undefined,
        errorMessage:
          error instanceof Error
            ? error.message
            : typeof rawMessage === 'string'
              ? rawMessage
              : undefined,
        errorConstraint:
          typeof rawConstraint === 'string' ? rawConstraint : undefined,
      });
      input.setListening(false);
      input.session.offData(input.handleChunk);
      throw input.mapCaptureError(error);
    }
    if (input.getSessionMode() === 'continuous_stream') {
      input.startPartialTimer();
    }
  };

  const stop = async () => {
    if (stopInFlight) {
      await stopInFlight;
      return;
    }
    if (!input.isListening()) {
      return;
    }
    const stopping = (async () => {
      input.setListening(false);
      input.cancelPendingRequests();
      input.clearPartialTimer();
      input.stopFallbackRefineTimer();
      input.session.offData(input.handleChunk);
      let stopError: unknown;
      try {
        await input.session.stop();
      } catch (error) {
        stopError = error;
      }

      let cleanupError: unknown;
      try {
        await input.discardPendingAudio?.();
      } catch (error) {
        cleanupError = error;
      }

      try {
        if (input.getSessionMode() === 'continuous_stream') {
          await input.runFinalTranscription();
        }
      } catch (error) {
        if (cleanupError === undefined) {
          cleanupError = error;
        }
      }

      input.releaseActivePreview();
      input.resetAfterStop();

      if (stopError !== undefined) {
        throw stopError;
      }
      if (cleanupError !== undefined) {
        throw cleanupError;
      }
    })();
    stopInFlight = stopping;
    try {
      await stopping;
    } finally {
      if (stopInFlight === stopping) {
        stopInFlight = null;
      }
    }
  };

  return {
    start,
    stop,
  };
};
