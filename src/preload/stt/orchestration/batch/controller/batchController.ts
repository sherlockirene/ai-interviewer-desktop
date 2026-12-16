// batchController coordinates batch STT transcription in preload.
import type { AudioCaptureSession } from 'lib/audio/capture/AudioCaptureSession';
import {
  type AiCapabilityExecutionScope,
  createAiCapabilityExecutionScope,
} from 'preload/ai/request/aiCapabilityExecutionScope';
import { createClientTraceId } from 'preload/ai/request/aiRequestHelpers';
import {
  type SttDeliveryEvent,
  type SttSessionContext,
  type SttSessionOperation,
  createSttExecutionRoute,
} from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServiceResolver } from 'preload/ai/request/stt/sttProviderRegistry';
import { createSttTextProjector } from 'preload/ai/request/stt/sttTextProjector';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { preloadLogger } from 'preload/logger';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { AudioEvidenceFailureStage } from 'shared/audio/audioEvidenceError';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import {
  STT_TUNING_DEFAULTS,
  type SttTuningConfig,
} from 'shared/stt/sttTuningConfig';
import type {
  SttEventContext,
  SttListenConfig,
  SttSessionEventContext,
  SttSessionMode,
} from 'shared/stt/types';

import type { AudioEvidenceCapture } from 'lib/audio-core/pipeline/AudioEvidenceCapture';
import { createSttSessionEventDelivery } from '../../../api/sttSessionEventDelivery';
import type { ReturnTypeOfCreateSttEventHandlers } from '../../../api/sttStateSync';
import { DEFAULT_CAPTURE_CONFIG } from '../../../config/resolver';
import { isAbortError, mapSttProviderError } from '../../../errors/errorMapper';
import { createSttOnlineProcessingEngine } from '../../../runtime/online/processingEngine';
import { createSttBatchCommitPreviewActions } from '../actions/commitPreviewActions';
import { createSttBatchCaptureChunkHandler } from '../capture/captureChunkHandler';
import { createCaptureHandoff } from '../capture/captureHandoff';
import { SttBatchBuffer } from '../infra/buffer';
import { createSttBatchClient } from '../infra/client';
import {
  type ResampleStats,
  createSttBatchRuntimeState,
} from '../infra/runtimeState';
import { SttBatchScheduler } from '../infra/scheduler';
import { createSttBatchRefineRuntime } from '../refine/refineRuntime';
import type { TimelineChunk } from '../shared/audioTimeline';
import { createSttBatchTelemetryEmitter } from '../shared/telemetryEmitter';
import { computeWaveformBinsFromPcm } from '../shared/waveformBins';
import {
  DEFAULT_SENTENCE_VAD_CONFIG,
  DEFAULT_SENTENCE_WINDOW_CONFIG,
  type SentenceVadConfig,
  type SentenceWindowConfig,
} from './defaults';
import { createSttBatchControllerSessionLifecycle } from './sessionLifecycleBinding';

const STALE_CHUNK_DRAIN_GUARD_MS = 250;

// --- debug: cloudTrack lifecycle ---
const CLOUD_TRACK_DEBUG_KEY = '__stt_debug_cloudtrack';
const isCloudTrackDebugEnabled = (): boolean => {
  try {
    if (process.env.E2E_TEST === 'true') {
      if (!localStorage.getItem(CLOUD_TRACK_DEBUG_KEY)) {
        localStorage.setItem(CLOUD_TRACK_DEBUG_KEY, '[]');
      }
    }
    return localStorage.getItem(CLOUD_TRACK_DEBUG_KEY) !== null;
  } catch {
    return false;
  }
};
const pushCloudTrackDebug = (entry: unknown) => {
  if (!isCloudTrackDebugEnabled()) return;
  try {
    const arr = JSON.parse(localStorage.getItem(CLOUD_TRACK_DEBUG_KEY) || '[]');
    arr.push(entry);
    if (arr.length > 2000) arr.splice(0, arr.length - 1500);
    localStorage.setItem(CLOUD_TRACK_DEBUG_KEY, JSON.stringify(arr));
  } catch {
    try {
      localStorage.setItem(CLOUD_TRACK_DEBUG_KEY, '[]');
    } catch {}
  }
};
// --- end cloudTrack debug ---

type BatchControllerOptions = {
  /** 中文：负责采集系统或设备音频的会话。 */
  session: AudioCaptureSession;
  /** 中文：向 Renderer 发出 partial/final/error/level 事件的处理器。 */
  eventHandlers: ReturnTypeOfCreateSttEventHandlers;
  /** 中文：将统一会话事件交给 Preload 业务事件桥。 */
  onSessionEvent?: (event: SttDeliveryEvent) => void;
  /** 中文：Server STT 获取临时凭证和账户状态的会话存储。 */
  authStore?: AuthSessionStore;
  /** 中文：Server STT 的控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：Server STT 预留和授权接口的基础地址。 */
  reserveApiBaseUrl: string;
  /** 中文：Server STT 默认预留用量。 */
  reserveAmount: number;
  /** 中文：Server STT 预留有效期，单位为秒。 */
  reserveExpiresInSeconds: number;
  /** 中文：本次 Preload 运行时共享的 STT Provider Registry。 */
  registry: SttServiceResolver;
  /** 中文：独立于 Provider track 的公共音频证据捕获端口。 */
  audioEvidenceCapture?: AudioEvidenceCapture;
  /** 中文：公共证据失败通知协调器；不决定 Provider 或 UI 状态。 */
  onAudioEvidenceError?: (
    /** 中文：公共音频证据失败发生的生命周期阶段。 */
    stage: AudioEvidenceFailureStage,
    /** 中文：底层证据捕获、处理或保存异常。 */
    error: unknown
  ) => void;
  /** 中文：Provider 失败或超时后通知协调器封存公共音频证据。 */
  onSessionTerminal?: (
    /** 中文：当前 Batch 会话已经确认的终态原因。 */
    reason: 'failed' | 'timeout'
  ) => void | Promise<void>;
  /** 中文：跨能力用量事件观察器；不参与 Batch 文本投影。 */
  onUsageEvent?: AiCapabilityUsageObserver;
};

type ActiveSttSessionRoute = {
  /** 中文：设置层在本次会话开始时冻结的完整 STT 路由。 */
  executionRoute: SttCapabilityRoute<string>;
  /** 中文：本次会话对应的 Renderer 代际，用于给异步结果打身份标签。 */
  sessionGeneration?: SttEventContext['sessionGeneration'];
  /** 中文：本次实时会话冻结的识别语言。 */
  language?: string;
  /** 中文：本次实时会话的并发隔离键。 */
  scopeKey: string;
  /** 中文：本次实时会话的跨进程唯一标识。 */
  sessionId: string;
};

type BatchTranscriptionResult = {
  /** 中文：Provider 归一化后交给实时 STT 业务的文本。 */
  text: string;
};

/** 中文：Batch 业务事件的无上下文部分；上下文由通用作用域统一注入。 */
type BatchSessionEvent = Omit<SttDeliveryEvent, 'context'>;

/** 中文：实时 Batch 的业务编排作用域，不负责 Provider 终态或计费收口。 */
type ActiveSttSessionScope = AiCapabilityExecutionScope<
  SttSessionContext,
  SttSessionOperation,
  BatchTranscriptionResult,
  BatchSessionEvent
>;

/** 创建只依赖冻结路由的公共 Batch STT 控制器。 */
export const createSttBatchController = ({
  session,
  eventHandlers,
  onSessionEvent,
  authStore,
  controlPlaneClient,
  reserveApiBaseUrl,
  reserveAmount,
  reserveExpiresInSeconds,
  registry,
  audioEvidenceCapture,
  onAudioEvidenceError,
  onSessionTerminal,
  onUsageEvent,
}: BatchControllerOptions) => {
  /** 中文：控制器整个生命周期只使用装配根注入的这一份 Provider Registry。 */
  /** 中文：控制器只消费运行时装配根显式注入的这一份 Registry。 */
  const runtimeProviderRegistry = registry;
  const buffer = new SttBatchBuffer(
    DEFAULT_SENTENCE_WINDOW_CONFIG.windowSeconds
  );
  let isListening = false;
  let activeLanguage: string | undefined;
  /** 中文：下一次实时会话使用的设置路由；启动时复制到活动会话快照。 */
  let configuredExecutionRoute: SttCapabilityRoute<string> | null = null;
  /** 中文：下一次实时会话使用的完整身份；启动时复制到活动会话快照。 */
  let configuredSessionContext: SttSessionEventContext | undefined;
  /** 中文：运行中的实时会话路由快照；配置变化只影响下一次会话。 */
  let activeSessionRoute: ActiveSttSessionRoute | null = null;
  /** 中文：当前实时会话唯一的执行边界；停止后必须丢弃，禁止复用旧上下文。 */
  let activeSessionScope: ActiveSttSessionScope | null = null;
  /** 中文：当前会话的文本投影器由 STT 业务层持有，作用域不理解文本语义。 */
  let activeSessionTextProjector: ReturnType<
    typeof createSttTextProjector
  > | null = null;
  /** 中文：Provider 失败/超时后的物理采集收口回调，待生命周期装配完成后绑定。 */
  /** 中文：防止 Provider 终态和用户 stop 并发重复触发物理清理。 */
  let terminalStopPromise: Promise<void> | null = null;
  let stopAfterSessionTerminal:
    | ((reason: 'failed' | 'timeout') => void)
    | null = null;
  const getActiveProvider = (): string => {
    const providerId =
      activeSessionRoute?.executionRoute.providerId ??
      configuredExecutionRoute?.providerId;
    if (!providerId) {
      throw {
        code: 'provider_not_configured',
        reason: 'stt_route_required',
      };
    }
    return providerId;
  };
  /** 中文：按当前会话冻结的 Route 读取唯一执行模式，不再读取 Provider 默认值。 */
  const getSessionMode = (): SttSessionMode => {
    const route =
      activeSessionRoute?.executionRoute ?? configuredExecutionRoute;
    if (!route) {
      throw {
        code: 'provider_not_configured',
        reason: 'stt_route_required',
      };
    }
    return route.mode;
  };
  let sentenceWindowConfig: SentenceWindowConfig =
    DEFAULT_SENTENCE_WINDOW_CONFIG;
  let sentenceVadConfig: SentenceVadConfig = DEFAULT_SENTENCE_VAD_CONFIG;
  let tuningConfig: SttTuningConfig = STT_TUNING_DEFAULTS;
  const defaultResampleStats: ResampleStats = {
    inputSampleRate: null,
    normalizedSampleRate: null,
    resampledFrames: 0,
    droppedFrames: 0,
  };
  const runtimeState = createSttBatchRuntimeState({
    resampleStats: defaultResampleStats,
  });
  const initialOnlineProcessing = createSttOnlineProcessingEngine({
    maxSeconds: DEFAULT_SENTENCE_WINDOW_CONFIG.windowSeconds,
    format: {
      sampleRate: DEFAULT_CAPTURE_CONFIG.sampleRate,
      channels: DEFAULT_CAPTURE_CONFIG.channels,
      bitDepth: 16,
    },
    source: 'system',
    sileroRefineEnabled: STT_TUNING_DEFAULTS.sileroRefineEnabled,
    paddingMs: 80,
    vad: {
      minSpeechMs: DEFAULT_SENTENCE_WINDOW_CONFIG.minSpeechMs,
      preRollMs: STT_TUNING_DEFAULTS.preRollMs,
      hangoverMs: STT_TUNING_DEFAULTS.hangoverMs,
      mergeGapMs: STT_TUNING_DEFAULTS.mergeGapMs,
      frameMs: 20,
    },
  });
  let cloudTrack = initialOnlineProcessing.cloudTrack;
  let cloudTrackVersion = 0;
  let cloudWaveformBins = Array.from({ length: 48 }, () => 0);
  const clearCloudWaveformBins = () => {
    cloudWaveformBins = Array.from({ length: 48 }, () => 0);
  };
  const recomputeCloudWaveformBins = () => {
    const windowSeconds = Math.max(1, sentenceWindowConfig.windowSeconds);
    const sampleCount = Math.floor(
      windowSeconds *
        DEFAULT_CAPTURE_CONFIG.sampleRate *
        DEFAULT_CAPTURE_CONFIG.channels
    );
    const tailPcm = cloudTrack.getTailPcm(sampleCount);
    cloudWaveformBins = computeWaveformBinsFromPcm({
      pcm: tailPcm,
      sampleRate: DEFAULT_CAPTURE_CONFIG.sampleRate,
      channels: DEFAULT_CAPTURE_CONFIG.channels,
      windowSeconds,
      binCount: 48,
    });
  };
  const bumpCloudTrackVersion = () => {
    cloudTrackVersion += 1;
  };
  const appendCloudSegment = (pcm: Int16Array) => {
    pushCloudTrackDebug({
      event: 'appendCloudSegment',
      samples: pcm.length,
      now: Date.now(),
    });
    cloudTrack.appendSegment(pcm);
    recomputeCloudWaveformBins();
    bumpCloudTrackVersion();
  };
  const replaceCloudRange = (range: {
    startMs: number;
    endMs: number;
    samples: Int16Array;
  }) => {
    const replaced = cloudTrack.replaceRange(range);
    if (replaced) {
      recomputeCloudWaveformBins();
      bumpCloudTrackVersion();
    }
    return replaced;
  };
  const dropCloudRange = (range: { startMs: number; endMs: number }) => {
    const dropped = cloudTrack.dropRange(range);
    if (dropped) {
      recomputeCloudWaveformBins();
      bumpCloudTrackVersion();
    }
    return dropped;
  };
  let onlineVad = initialOnlineProcessing.onlineVad;
  const timelineChunks: TimelineChunk[] = [];
  let timelineCursorMs = 0;
  let latestChunkTimestamp: number | null = null;
  let staleChunkCutoffTimestamp: number | null = null;
  let staleChunkDrainUntilTimestamp: number | null = null;
  let staleChunkDrainUntilWallClockMs: number | null = null;
  const refineHealthState = {
    refineDegradedAtMs: null as number | null,
    refineConsecutiveFailures: 0,
  };
  const logRefineDebug = (
    message: string,
    payload: Record<string, unknown>
  ) => {
    if (!tuningConfig.showRefineDiagnostics) {
      return;
    }
    preloadLogger.debug(message, payload);
  };
  let emitRefineTelemetry = () => {};
  const refineRuntime = createSttBatchRefineRuntime({
    sampleRate: DEFAULT_CAPTURE_CONFIG.sampleRate,
    channels: DEFAULT_CAPTURE_CONFIG.channels,
    bitDepth: 16,
    getIsListening: () => isListening,
    getSessionMode,
    getTuningConfig: () => tuningConfig,
    getTimelineCursorMs: () => timelineCursorMs,
    cloudTrack: {
      appendSegment: pcm => {
        appendCloudSegment(pcm);
      },
      replaceRange: range => replaceCloudRange(range),
      dropRange: range => dropCloudRange(range),
      getBufferedSeconds: () => cloudTrack.getBufferedSeconds(),
      getSnapshot: () => cloudTrack.getSnapshot(),
      getTailPcm: sampleCount => cloudTrack.getTailPcm(sampleCount),
      getStats: () => cloudTrack.getStats(),
    },
    runtimeState,
    refineHealthState,
    telemetryEmit: () => {
      emitRefineTelemetry();
    },
    logRefineDebug,
  });
  const enqueueRefineTask = refineRuntime.enqueueRefineTask;
  const stopFallbackRefineTimer = refineRuntime.stopFallbackRefineTimer;
  const startFallbackRefineTimer = refineRuntime.startFallbackRefineTimer;
  const clearRefineQueue = refineRuntime.clearRefineQueue;
  const telemetryEmitter = createSttBatchTelemetryEmitter({
    eventHandlers,
    runtimeState,
    getBufferedSeconds: () => buffer.getBufferedSeconds(),
    getCloudBufferedSeconds: () => cloudTrack.getBufferedSeconds(),
    getStableBufferedSeconds: () => runtimeState.stablePrefixEndMs / 1000,
    getCloudTrackVersion: () => cloudTrackVersion,
    getCloudWaveformBins: () => cloudWaveformBins,
    getRefinePendingCount: () => refineRuntime.getPendingCount(),
    getPatchHighlightMs: () => tuningConfig.patchHighlightMs,
    now: () => Date.now(),
  });
  emitRefineTelemetry = () => {
    telemetryEmitter.emit();
  };
  const resetCaptureBuffers = (callerHint?: string) => {
    if (process.env.E2E_TEST === 'true') {
      try {
        const fullStack = new Error().stack ?? '';
        const callerLine = fullStack.split('\n').slice(1, 5).join('\n');
        const entry = {
          now: Date.now(),
          callerHint,
          fullStack,
          topFrames: callerLine,
        };
        const existing = JSON.parse(
          globalThis.localStorage?.getItem('__stt_debug_reset_stack') ?? '[]'
        );
        existing.push(entry);
        globalThis.localStorage?.setItem(
          '__stt_debug_reset_stack',
          JSON.stringify(existing)
        );
      } catch {
        /* ignore */
      }
    }
    pushCloudTrackDebug({
      event: 'resetCaptureBuffers',
      callerHint,
      now: Date.now(),
    });
    // 中文：确认交接后的新片段可能有相同的毫秒时间戳，不能再用时间戳判旧。
    staleChunkCutoffTimestamp =
      callerHint === 'commitHandoff' ? null : latestChunkTimestamp;
    if (latestChunkTimestamp === null || callerHint === 'commitHandoff') {
      staleChunkDrainUntilTimestamp = null;
      staleChunkDrainUntilWallClockMs = null;
    } else {
      staleChunkDrainUntilTimestamp =
        latestChunkTimestamp + STALE_CHUNK_DRAIN_GUARD_MS;
      staleChunkDrainUntilWallClockMs = Date.now() + STALE_CHUNK_DRAIN_GUARD_MS;
    }
    buffer.reset();
    cloudTrack.reset();
    clearCloudWaveformBins();
    bumpCloudTrackVersion();
    onlineVad.reset();
    resetAdaptiveGate();
    timelineChunks.length = 0;
    timelineCursorMs = 0;
    // 中文：发送/清空边界同时重置公共文本基线，避免上一题累计文本污染下一题。
    activeSessionTextProjector?.reset();
  };
  const resetRefineRuntimeState = (fallbackStarvationSince: number | null) => {
    runtimeState.resetRefineRuntimeState(fallbackStarvationSince);
  };

  const createBatchClientConfig = (
    /** 中文：本次会话启动时冻结的路由和凭证快照。 */
    route: ActiveSttSessionRoute,
    /** 中文：当前音频操作的公共取消信号；构造执行上下文时为空。 */
    signal?: AbortSignal
  ) => ({
    executionRoute: route.executionRoute,
    language: route.language,
    signal,
    authStore,
    controlPlaneClient,
    reserveApiBaseUrl,
    reserveAmount,
    reserveExpiresInSeconds,
    /** 中文：实时请求与文件请求共享同一份 Provider Registry。 */
    registry: runtimeProviderRegistry,
    onUsageEvent,
  });

  const createActiveSessionScope = (
    /** 中文：启动时冻结的实时会话路由，不读取后续设置变化。 */
    route: ActiveSttSessionRoute
  ): ActiveSttSessionScope => {
    const executionRoute = createSttExecutionRoute(route.executionRoute, {
      /** 中文：会话启动时冻结识别语言。 */
      language: route.language,
    });
    const service = runtimeProviderRegistry.resolve({
      providerId: executionRoute.providerId,
      serviceId: executionRoute.serviceId,
    });
    const textProjector = createSttTextProjector(
      service.capability.textNormalization
    );
    activeSessionTextProjector = textProjector;
    const deliverSessionEvent =
      onSessionEvent ?? createSttSessionEventDelivery(eventHandlers);
    const context: SttSessionContext = Object.freeze({
      /** 中文：业务作用域使用启动时冻结的 STT 路由快照。 */
      route: executionRoute,
      /** 中文：同一实时会话内所有操作共享一个隔离作用域。 */
      scopeKey: route.scopeKey,
      /** 中文：没有 Renderer 代次时使用内部会话代次。 */
      generation: route.sessionGeneration ?? 0,
      /** 中文：跨进程关联实时请求和事件。 */
      sessionId: route.sessionId,
    });
    return createAiCapabilityExecutionScope({
      context: {
        ...context,
      },
      /** 中文：调度器的单次取消信号与实时业务作用域合并。 */
      getOperationSignal: operation => operation.signal,
      executeOperation: (operation, sessionContext, signal) => {
        const request = {
          ...operation,
          route: sessionContext.route,
          scopeKey: sessionContext.scopeKey,
          sessionId: sessionContext.sessionId,
          signal,
        };
        const client = createSttBatchClient(
          createBatchClientConfig(route, signal)
        );
        return client.transcribe(request.audio, {
          /** 中文：沿用通用作用域注入的稳定请求身份。 */
          requestId: request.requestId,
          /** 中文：沿用通用作用域注入的隔离作用域。 */
          scopeKey: request.scopeKey,
          /** 中文：沿用通用作用域注入的跨进程会话身份。 */
          sessionId: request.sessionId,
          /** 中文：保留本次音频操作的模式和阶段。 */
          mode: request.mode,
          operation: request.operation,
        });
      },
      /** 中文：累计文本只在 STT 业务边界投影，通用作用域不解释事件内容。 */
      projectEvent: event => {
        if (event.phase !== 'partial' && event.phase !== 'final') {
          return event;
        }
        const projection = textProjector.project({
          phase: event.phase,
          text: event.text,
          ...(event.textMode ? { textMode: event.textMode } : {}),
          ...(event.segmentIdentity
            ? { segmentId: event.segmentIdentity.segmentId }
            : {}),
        });
        const { text: _rawText, textMode: _rawTextMode, ...rest } = event;
        return {
          ...rest,
          text: projection.text,
          ...(projection.textMode ? { textMode: projection.textMode } : {}),
        };
      },
      /** 中文：云端与本地结果共用同一 STT 业务事件交付器。 */
      onEvent: (event, sessionContext) => {
        deliverSessionEvent({ ...event, context: sessionContext });
      },
    });
  };

  const scheduler = new SttBatchScheduler({
    getProviderId: getActiveProvider,
    /** 中文：句窗限制从当前运行时 Registry 查询，支持新 Provider 的声明。 */
    getMaxAudioBytes: () => {
      const route =
        activeSessionRoute?.executionRoute ?? configuredExecutionRoute;
      if (!route) {
        throw {
          code: 'provider_not_configured',
          reason: 'stt_route_required',
        };
      }
      return runtimeProviderRegistry.resolve({
        providerId: route.providerId,
        serviceId: route.serviceId,
      }).capability.maxAudioBytes;
    },
    buffer,
    executeTranscription: (input, options, requestContext) => {
      const scope = activeSessionScope;
      if (!scope) {
        throw {
          code: 'provider_not_configured',
          reason: 'stt_route_required',
        };
      }
      const mode = options.mode ?? getSessionMode();
      const operation =
        options.operation ??
        (mode === 'continuous_stream' ? 'final' : 'commit');
      return scope.execute({
        /** 中文：优先使用调度器的请求身份，兼容缺失身份的旧测试替身。 */
        requestId:
          options.requestId ??
          requestContext.requestId ??
          createClientTraceId(),
        /** 中文：未显式指定时沿用启动时冻结的 Route 模式。 */
        mode,
        /** 中文：未显式指定时使用该模式的最终交付阶段。 */
        operation,
        /** 中文：业务作用域负责把音频快照交给唯一 Provider 入口。 */
        audio: input,
        /** 中文：调度器取消时立即中止当前底层请求。 */
        signal: requestContext.signal,
      });
    },
    publishEvent: event => {
      const scope = activeSessionScope;
      if (!scope) {
        return false;
      }
      const accepted = scope.publish(event);
      if (accepted && (event.phase === 'failed' || event.phase === 'timeout')) {
        // 中文：失败/超时先关闭业务作用域，再由物理采集生命周期停止输入。
        scope.close();
        stopAfterSessionTerminal?.(event.phase);
      }
      return accepted;
    },
    isAbortError,
    mapProviderError: mapSttProviderError,
  });
  const captureHandoff = createCaptureHandoff(chunk => handleChunk(chunk));
  const commitPreviewActions = createSttBatchCommitPreviewActions({
    isListening: () => isListening,
    getSessionMode,
    onlineVadFlush: tsMs => onlineVad.flush(tsMs),
    getTimelineCursorMs: () => timelineCursorMs,
    getTimelineChunks: () => timelineChunks,
    eventDrivenEnabled: () => tuningConfig.eventDrivenEnabled,
    enqueueRefineTask,
    appendCloudSegment: pcm => {
      appendCloudSegment(pcm);
    },
    drainRefineQueue: () => refineRuntime.drainRefineQueue(),
    clearRefineQueue: () => {
      clearRefineQueue();
    },
    getSendRefineWaitMs: () => tuningConfig.sendRefineWaitMs,
    getCloudSnapshot: () => cloudTrack.getSnapshot(),
    getCloudTotalSamples: () => cloudTrack.getStats().totalSamples,
    getCloudTailPcm: sampleCount => cloudTrack.getTailPcm(sampleCount),
    getSileroRefineEnabled: () => tuningConfig.sileroRefineEnabled,
    getSentenceWindowConfig: () => sentenceWindowConfig,
    runtimeState,
    sampleRate: DEFAULT_CAPTURE_CONFIG.sampleRate,
    scheduler,
    beginCaptureHandoff: captureHandoff.begin,
    flushCapturePendingAudio: () => session.flushPendingAudio?.(),
    discardCapturePendingAudio: () => session.discardPendingAudio(),
    resetCaptureBuffers: () => resetCaptureBuffers('clearNow'),
    resetCaptureBuffersAfterCommit: () => resetCaptureBuffers('commitHandoff'),
    resetRefineRuntimeState,
    emitTelemetryReset: () => {
      telemetryEmitter.emit({
        level: 0,
        speechActive: false,
      });
    },
  });

  const captureChunkHandler = createSttBatchCaptureChunkHandler({
    isListening: () => isListening,
    getSessionMode,
    appendBuffer: chunk => {
      buffer.append(chunk);
    },
    appendEvidenceChunk: chunk => {
      try {
        audioEvidenceCapture?.appendChunk(chunk);
      } catch (error) {
        preloadLogger.warn('stt.audio_evidence.append.failed', {
          message: error instanceof Error ? error.message : String(error),
        });
        try {
          onAudioEvidenceError?.('append', error);
        } catch (callbackError) {
          preloadLogger.warn('stt.audio_evidence.error_callback.failed', {
            message:
              callbackError instanceof Error
                ? callbackError.message
                : String(callbackError),
          });
        }
      }
    },
    getResampleStats: () => runtimeState.resampleStats,
    setResampleStats: stats => {
      runtimeState.resampleStats = stats;
    },
    getTimelineCursorMs: () => timelineCursorMs,
    setTimelineCursorMs: value => {
      timelineCursorMs = value;
    },
    timelineChunks,
    sentenceWindowSeconds: () => sentenceWindowConfig.windowSeconds,
    onlineVadProcess: vadInput => onlineVad.process(vadInput),
    eventDrivenEnabled: () => tuningConfig.eventDrivenEnabled,
    energyGateEnabled: () => tuningConfig.energyGateEnabled,
    sileroRefineEnabled: () => tuningConfig.sileroRefineEnabled,
    adaptiveGateEnabled: () => tuningConfig.adaptiveGateEnabled,
    enqueueRefineTask,
    appendCloudSegment: pcm => {
      appendCloudSegment(pcm);
    },
    emitTelemetry: payload => {
      telemetryEmitter.emit({ ...payload, captureActivity: true });
    },
  });
  const handleCaptureChunk = captureChunkHandler.handleChunk;
  const resetAdaptiveGate = captureChunkHandler.resetAdaptiveGate;

  function handleChunk(chunk: {
    format: { sampleRate: number; channels: number; bitDepth: 16 };
    data: Int16Array;
    timestamp: number;
    source: 'system' | 'device';
  }) {
    // --- debug: chunk trace ---
    const DEBUG_KEY = '__stt_debug_chunks';
    const debugEnabled = (() => {
      try {
        if (process.env.E2E_TEST === 'true') {
          if (!localStorage.getItem(DEBUG_KEY)) {
            localStorage.setItem(DEBUG_KEY, '[]');
          }
        }
        return localStorage.getItem(DEBUG_KEY) !== null;
      } catch {
        return false;
      }
    })();
    const debugPush = (entry: unknown) => {
      if (!debugEnabled) return;
      try {
        const arr = JSON.parse(localStorage.getItem(DEBUG_KEY) || '[]');
        arr.push(entry);
        // cap to avoid localStorage quota
        if (arr.length > 5000) arr.splice(0, arr.length - 4000);
        localStorage.setItem(DEBUG_KEY, JSON.stringify(arr));
      } catch {
        // quota or parse error – reset
        try {
          localStorage.setItem(DEBUG_KEY, '[]');
        } catch {}
      }
    };
    // --- end debug ---

    if (debugEnabled) {
      debugPush({
        event: 'chunk.arrived',
        ts: chunk.timestamp,
        now: Date.now(),
        source: chunk.source,
        len: chunk.data.length,
      });
    }

    if (
      staleChunkDrainUntilWallClockMs !== null &&
      Date.now() <= staleChunkDrainUntilWallClockMs
    ) {
      if (debugEnabled) {
        debugPush({
          event: 'chunk.dropped:wall-clock',
          ts: chunk.timestamp,
          drainUntil: staleChunkDrainUntilWallClockMs,
        });
      }
      return;
    }
    if (
      staleChunkDrainUntilWallClockMs !== null &&
      Date.now() > staleChunkDrainUntilWallClockMs
    ) {
      staleChunkDrainUntilWallClockMs = null;
    }
    if (
      staleChunkCutoffTimestamp !== null &&
      Number.isFinite(chunk.timestamp) &&
      chunk.timestamp <= staleChunkCutoffTimestamp
    ) {
      if (debugEnabled) {
        debugPush({
          event: 'chunk.dropped:timestamp',
          ts: chunk.timestamp,
          cutoff: staleChunkCutoffTimestamp,
        });
      }
      return;
    }
    if (
      staleChunkDrainUntilTimestamp !== null &&
      Number.isFinite(chunk.timestamp) &&
      chunk.timestamp <= staleChunkDrainUntilTimestamp
    ) {
      if (debugEnabled) {
        debugPush({
          event: 'chunk.dropped:drainUntilTs',
          ts: chunk.timestamp,
          drainUntilTs: staleChunkDrainUntilTimestamp,
        });
      }
      return;
    }
    if (Number.isFinite(chunk.timestamp)) {
      latestChunkTimestamp =
        latestChunkTimestamp === null
          ? chunk.timestamp
          : Math.max(latestChunkTimestamp, chunk.timestamp);
    }
    handleCaptureChunk(chunk);
  }

  const sessionLifecycle = createSttBatchControllerSessionLifecycle({
    canStart: () => true,
    getProviderId: getActiveProvider,
    session,
    handleChunk: captureHandoff.accept,
    getSessionMode,
    getActiveLanguage: () => activeLanguage,
    setActiveLanguage: value => {
      activeLanguage = value;
    },
    getIsListening: () => isListening,
    setIsListening: value => {
      isListening = value;
    },
    resetCaptureBuffers,
    resetRefineRuntimeState,
    runtimeState,
    defaults: {
      sentenceWindowConfig: DEFAULT_SENTENCE_WINDOW_CONFIG,
      sentenceVadConfig: DEFAULT_SENTENCE_VAD_CONFIG,
      sampleRate: DEFAULT_CAPTURE_CONFIG.sampleRate,
      channels: DEFAULT_CAPTURE_CONFIG.channels,
      bitDepth: 16,
    },
    setMutable: {
      setTuningConfig: value => {
        tuningConfig = value as SttTuningConfig;
      },
      setSentenceWindowConfig: value => {
        sentenceWindowConfig = value;
        recomputeCloudWaveformBins();
      },
      setSentenceVadConfig: value => {
        sentenceVadConfig = value;
      },
      setOnlineProcessing: value => {
        pushCloudTrackDebug({ event: 'setCloudTrack', now: Date.now() });
        cloudTrack = value.cloudTrack;
        onlineVad = value.onlineVad;
        recomputeCloudWaveformBins();
        bumpCloudTrackVersion();
      },
    },
    setBufferMaxSeconds: value => {
      buffer.setMaxSeconds(value);
    },
    resetRefineHealth: () => {
      refineHealthState.refineConsecutiveFailures = 0;
      refineHealthState.refineDegradedAtMs = null;
    },
    setRefineAnalyzer: value => {
      refineRuntime.setAnalyzerOptions(value);
    },
    startFallbackRefineTimer,
    stopFallbackRefineTimer,
    startPartialTimer: () => {
      scheduler.startPartialTimer();
    },
    clearPartialTimer: () => {
      scheduler.clearPartialTimer();
    },
    cancelPendingRequests: () => {
      commitPreviewActions.invalidateCommit();
      scheduler.cancelRequests();
    },
    runFinalTranscription: () => scheduler.runFinalTranscription(),
    releaseActivePreview: () => {
      commitPreviewActions.releaseActivePreview();
    },
    resetAfterStop: () => {
      clearRefineQueue();
      resetCaptureBuffers('resetAfterStop');
      refineHealthState.refineConsecutiveFailures = 0;
      refineHealthState.refineDegradedAtMs = null;
      resetRefineRuntimeState(null);
      telemetryEmitter.emit({
        level: 0,
        speechActive: false,
      });
    },
    logInfo: (message, payload) => {
      preloadLogger.info(message, payload);
    },
    logWarn: (message, payload) => {
      preloadLogger.warn(message, payload);
    },
  });

  const stop = async () => {
    try {
      return await sessionLifecycle.stop();
    } finally {
      activeSessionScope?.close();
      activeSessionScope = null;
      activeSessionTextProjector = null;
      activeSessionRoute = null;
    }
  };

  stopAfterSessionTerminal = reason => {
    if (!isListening || terminalStopPromise) {
      return;
    }
    terminalStopPromise = (async () => {
      try {
        await stop();
      } catch (error) {
        preloadLogger.warn(
          '[stt] failed to stop capture after session terminal',
          {
            error: error instanceof Error ? error.message : String(error),
          }
        );
      }
      try {
        await onSessionTerminal?.(reason);
      } catch (error) {
        preloadLogger.warn(
          '[stt] failed to close audio evidence after session terminal',
          {
            error: error instanceof Error ? error.message : String(error),
          }
        );
      }
    })().finally(() => {
      terminalStopPromise = null;
    });
    void terminalStopPromise;
  };

  /** 中文：把底层启动配置绑定到当前冻结 Route，避免调用方重新推断音频来源。 */
  const resolveSessionAudioConfig = (
    /** 中文：本次启动可选的采集和 VAD 参数；来源缺失时由冻结 Route 补齐。 */
    config?: SttListenConfig
  ): SttListenConfig => {
    const route =
      activeSessionRoute?.executionRoute ?? configuredExecutionRoute;
    if (!route) {
      throw {
        code: 'provider_not_configured',
        reason: 'stt_route_required',
      };
    }
    if (config?.audioSource && config.audioSource !== route.audioSource) {
      throw new Error(
        `STT audio source mismatch: ${config.audioSource}:${route.audioSource}`
      );
    }
    return {
      ...config,
      /** 中文：来源身份只来自设置层冻结的 Route，不从 mode 或 deviceId 猜测。 */
      audioSource: route.audioSource,
    };
  };

  const start = async (
    config?: Parameters<typeof sessionLifecycle.start>[0]
  ) => {
    const sessionConfig = resolveSessionAudioConfig(config);
    if (isListening && activeSessionRoute) {
      await sessionLifecycle.start(sessionConfig);
      return;
    }
    if (!configuredExecutionRoute) {
      throw {
        code: 'provider_not_configured',
        reason: 'stt_route_required',
      };
    }
    const sessionId =
      configuredSessionContext?.sessionId ??
      `stt-session-${createClientTraceId()}`;
    const scopeKey =
      configuredSessionContext?.scopeKey ?? `stt-scope-${sessionId}`;
    activeSessionRoute = {
      executionRoute: configuredExecutionRoute,
      ...(configuredSessionContext?.sessionGeneration !== undefined
        ? { sessionGeneration: configuredSessionContext.sessionGeneration }
        : {}),
      ...(activeLanguage ? { language: activeLanguage } : {}),
      scopeKey,
      sessionId,
    };
    activeSessionScope = createActiveSessionScope(activeSessionRoute);
    staleChunkCutoffTimestamp = null;
    staleChunkDrainUntilTimestamp = null;
    staleChunkDrainUntilWallClockMs = null;
    latestChunkTimestamp = null;
    try {
      await sessionLifecycle.start(sessionConfig);
    } catch (error) {
      activeSessionScope?.close();
      activeSessionScope = null;
      activeSessionTextProjector = null;
      activeSessionRoute = null;
      throw error;
    }
  };
  const cancel = () => {
    stopFallbackRefineTimer();
    commitPreviewActions.cancel();
  };

  return {
    start,
    stop,
    cancel,
    clearNow: commitPreviewActions.clearNow,
    setLanguage: (language?: string) => {
      activeLanguage = language;
    },
    setExecutionRoute: (route: SttCapabilityRoute<string> | null) => {
      configuredExecutionRoute = route;
    },
    setExecutionSessionContext: (
      /** 中文：设置下一次会话使用的完整跨进程身份；停止或失败时清理。 */
      sessionContext?: SttSessionEventContext
    ) => {
      configuredSessionContext = sessionContext
        ? Object.freeze({ ...sessionContext })
        : undefined;
    },
    commitNow: commitPreviewActions.commitNow,
    previewNow: commitPreviewActions.previewNow,
    debugRefineNow: commitPreviewActions.debugRefineNow,
  };
};
