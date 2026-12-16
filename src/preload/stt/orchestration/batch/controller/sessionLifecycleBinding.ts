// Session lifecycle binding for STT batch controller runtime.
import type { AudioCaptureSession } from 'lib/audio/capture/AudioCaptureSession';
import type { SttListenConfig, SttSessionMode } from 'shared/stt/types';
import { resolveCaptureConfig } from '../../../config/resolver';
import { mapCaptureError } from '../../../errors/errorMapper';
import {
  type SttOnlineProcessingEngine,
  createSttOnlineProcessingEngine,
} from '../../../runtime/online/processingEngine';
import { applySentenceVadConfig } from '../capture/runtimeConfig';
import { applySttBatchStartRuntime } from '../capture/startRuntimeApplier';
import { resolveStartRuntimeConfig } from '../capture/startRuntimeConfig';
import type { SttBatchRuntimeState } from '../infra/runtimeState';
import { createSttBatchSessionLifecycle } from '../infra/sessionLifecycle';

export const createSttBatchControllerSessionLifecycle = (input: {
  /** 中文：判断当前冻结路由是否满足启动前的授权/配置条件。 */
  canStart: () => boolean;
  /** 中文：提供当前冻结 Provider 标识，仅用于日志和诊断。 */
  getProviderId: () => string;
  session: Pick<
    AudioCaptureSession,
    'onData' | 'offData' | 'start' | 'stop' | 'discardPendingAudio'
  >;
  handleChunk: Parameters<
    typeof createSttBatchSessionLifecycle
  >[0]['handleChunk'];
  /** 中文：返回当前请求冻结后实际使用的唯一 STT 会话模式。 */
  getSessionMode: () => SttSessionMode;
  getActiveLanguage: () => string | undefined;
  setActiveLanguage: (value: string | undefined) => void;
  getIsListening: () => boolean;
  setIsListening: (value: boolean) => void;
  resetCaptureBuffers: () => void;
  resetRefineRuntimeState: (fallbackStarvationSince: number | null) => void;
  runtimeState: Pick<
    SttBatchRuntimeState,
    'resetTelemetryAndResample' | 'resampleStats'
  >;
  defaults: {
    sentenceWindowConfig: {
      windowSeconds: number;
      trimLeadingSilence: boolean;
      minSpeechMs: number;
    };
    sentenceVadConfig: {
      engine: 'energy' | 'silero';
      compactEnabled: boolean;
    };
    sampleRate: number;
    channels: number;
    bitDepth: 16;
  };
  setMutable: {
    setTuningConfig: (value: unknown) => void;
    setSentenceWindowConfig: (value: {
      windowSeconds: number;
      trimLeadingSilence: boolean;
      minSpeechMs: number;
    }) => void;
    setSentenceVadConfig: (value: {
      engine: 'energy' | 'silero';
      compactEnabled: boolean;
    }) => void;
    setOnlineProcessing: (value: SttOnlineProcessingEngine) => void;
  };
  setBufferMaxSeconds: (value: number) => void;
  resetRefineHealth: () => void;
  setRefineAnalyzer: (input: {
    source: 'system' | 'device';
    minSpeechMs: number;
  }) => void;
  startFallbackRefineTimer: () => void;
  stopFallbackRefineTimer: () => void;
  startPartialTimer: () => void;
  clearPartialTimer: () => void;
  /** 中文：停止前取消未完成的 Provider 请求，隔离旧会话结果。 */
  cancelPendingRequests: () => void;
  runFinalTranscription: () => Promise<void>;
  releaseActivePreview: () => void;
  resetAfterStop: () => void;
  logInfo: (message: string, payload: Record<string, unknown>) => void;
  logWarn: (message: string, payload: Record<string, unknown>) => void;
}) => {
  const lifecycle = createSttBatchSessionLifecycle({
    canStart: input.canStart,
    getProviderId: input.getProviderId,
    getSessionMode: input.getSessionMode,
    getActiveLanguage: input.getActiveLanguage,
    setActiveLanguage: input.setActiveLanguage,
    isListening: input.getIsListening,
    setListening: input.setIsListening,
    prepareBeforeStart: () => {
      input.resetCaptureBuffers();
      input.resetRefineRuntimeState(Date.now());
      input.runtimeState.resetTelemetryAndResample();
    },
    applyStartRuntime: (config?: SttListenConfig) => {
      const startRuntimeConfig = resolveStartRuntimeConfig({
        config,
        defaults: {
          windowSeconds: input.defaults.sentenceWindowConfig.windowSeconds,
          trimLeadingSilence:
            input.defaults.sentenceWindowConfig.trimLeadingSilence,
          minSpeechMs: input.defaults.sentenceWindowConfig.minSpeechMs,
          vadEngine: input.defaults.sentenceVadConfig.engine,
          vadCompactEnabled: input.defaults.sentenceVadConfig.compactEnabled,
        },
      });
      applySttBatchStartRuntime({
        startRuntimeConfig,
        setTuningConfig: value => {
          input.setMutable.setTuningConfig(value);
        },
        setSentenceWindowConfig: value => {
          input.setMutable.setSentenceWindowConfig(value);
        },
        setSentenceVadConfig: value => {
          input.setMutable.setSentenceVadConfig(value);
        },
        resetRefineHealth: input.resetRefineHealth,
        applySentenceVad: value => {
          applySentenceVadConfig(value);
        },
        setBufferMaxSeconds: input.setBufferMaxSeconds,
        createOnlineProcessing: processingInput =>
          createSttOnlineProcessingEngine({
            maxSeconds: processingInput.maxSeconds,
            format: {
              sampleRate: input.defaults.sampleRate,
              channels: input.defaults.channels,
              bitDepth: input.defaults.bitDepth,
            },
            source: processingInput.source,
            sileroRefineEnabled: processingInput.sileroRefineEnabled,
            paddingMs: 80,
            vad: {
              minSpeechMs: processingInput.minSpeechMs,
              preRollMs: processingInput.preRollMs,
              hangoverMs: processingInput.hangoverMs,
              mergeGapMs: processingInput.mergeGapMs,
              frameMs: 20,
            },
          }),
        setOnlineProcessing: value => {
          input.setMutable.setOnlineProcessing(
            value as SttOnlineProcessingEngine
          );
        },
        setRefineAnalyzer: input.setRefineAnalyzer,
      });
    },
    session: input.session,
    handleChunk: input.handleChunk,
    resolveCaptureConfig,
    mapCaptureError,
    startFallbackRefineTimer: input.startFallbackRefineTimer,
    stopFallbackRefineTimer: input.stopFallbackRefineTimer,
    startPartialTimer: input.startPartialTimer,
    clearPartialTimer: input.clearPartialTimer,
    cancelPendingRequests: input.cancelPendingRequests,
    runFinalTranscription: input.runFinalTranscription,
    releaseActivePreview: input.releaseActivePreview,
    discardPendingAudio: () => input.session.discardPendingAudio(),
    resetAfterStop: input.resetAfterStop,
    logInfo: input.logInfo,
    logWarn: input.logWarn,
  });

  return {
    start: lifecycle.start,
    stop: lifecycle.stop,
  };
};
