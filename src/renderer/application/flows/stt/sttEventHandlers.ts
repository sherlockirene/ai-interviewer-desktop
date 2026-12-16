import type { Logger } from 'lib/logger/Logger';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { stopQuestionSpeech } from 'renderer/application/domain/speech/speechAudioFocus';
// STT Event Handlers - Event handling logic for STT flow.
import type { SttServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import type { AppError } from 'shared/appError';
import type { AudioCaptureConfig } from 'shared/audio/types';
import {
  STT_LIVE_CAPABILITY_REQUIREMENT,
  type SttCapabilityRequirement,
  type SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import type {
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from '../../domain/replay/audioBindings';
import { emitSttFlowNotification } from './sttFlowNotifications';

import { getCurrentSessionId } from '../../domain/billing/getCurrentSessionId';
import {
  incrementAttemptOrPending,
  incrementSuccessOrPending,
} from '../../domain/billing/sttBillingStorage';
import {
  LOCAL_AUDIO_DEVICE_CONFLICT_NOTIFICATION,
  LOCAL_AUDIO_DEVICE_IDENTITY_UNKNOWN_NOTIFICATION,
  LOCAL_AUDIO_DEVICE_REQUIRED_NOTIFICATION,
  STT_BILLING_INCREMENT_FAILED_NOTIFICATION,
  STT_CLEAR_WINDOW_FAILED_NOTIFICATION,
  STT_COMMIT_WINDOW_FAILED_NOTIFICATION,
  STT_DEBUG_REFINE_FAILED_NOTIFICATION,
  STT_PREVIEW_FAILED_NOTIFICATION,
  STT_RESET_FAILED_NOTIFICATION,
  STT_STOP_FAILED_NOTIFICATION,
} from '../../domain/notification/mappings/shared/notificationMappingCatalog';
import { mapErrorToProductStatus } from '../../mapping/InterviewErrorMapper';
import type { InterviewProductStatus } from '../../types/InterviewApplicationTypes';
import type { SttStreamingMode } from '../shared/streamingFlow';
import { SttErrorHandler } from './sttErrorHandler';
import { parseSttFlowError } from './sttFlowErrors';
import { resolveSttListenConfig } from './sttFlowSteps';
import {
  canCommitWindow,
  canDebugRefineWindow,
  canPreviewWindow,
} from './sttStateMachine';

/** 本地音频捕获配置；只描述是否伴随 STT Start 打开己方设备。 */
export type LocalAudioCaptureFlowConfig = {
  /** 是否在下一次 STT Start 时伴随捕获己方音频。 */
  enabled: boolean;
  /** 己方音频设备 ID；必须与 remoteDeviceId 不同。 */
  deviceId: string | null;
  /** remote 主链路设备 ID；用于避免两路捕获同一设备。 */
  remoteDeviceId: string | null;
  /** 中文：启动时重新枚举并判断两路输入是否指向同一设备。 */
  checkConflict?: () => Promise<'same' | 'different' | 'unknown'>;
};

/** 本地音频捕获端口；由 preload audioRecording 适配，flow 只管理生命周期。 */
export type LocalAudioCapturePort = {
  /** 启动己方音频捕获。 */
  start: (config: AudioCaptureConfig) => Promise<void>;
  /** 停止己方音频捕获；返回可绑定到卡片的音频片段。 */
  stop: () => Promise<LocalAudioSegmentInput | null>;
  /** 当前是否存在可封存的 local 录音会话。 */
  isCapturing?: () => boolean;
  /** 中文：订阅己方音频公共证据失败，不停止 remote STT。 */
  onAudioEvidenceError?: (
    /** 中文：接收已经归一化的公共音频证据错误。 */
    listener: (error: AppError) => void
  ) => () => void;
};

export type SttFlowDeps = {
  sttFacade: SttServiceFacade;
  /** 中文：调用方在会话边界冻结的 STT 路由；实现层不得重新读取设置。 */
  getSttRoute: (
    /** 中文：业务可选的 STT Service 执行形态要求。 */
    requirement?: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  sttStreamingMode: SttStreamingMode;
  getSttAutoCommitConfig: () => {
    silenceMs: number;
    minChars: number;
    sentenceWindowSec?: number;
    sentenceTrimLeadingSilence?: boolean;
    sentenceMinSpeechMs?: number;
    vadEngine?: 'energy' | 'silero';
    vadCompactEnabled?: boolean;
  };
  sttController: {
    startListening: () => boolean;
    stopListening: () => void;
    reset: () => void;
    clearTranscript: () => void;
    setWindowBufferedSec?: (value: number) => boolean;
    getState: () => {
      status: string;
      finalText?: string | null;
      commitInFlight?: boolean;
      windowBufferedSec?: number;
    };
    setWindowDurationSec?: (value: number) => boolean;
    setCommitInFlight?: (value: boolean) => boolean;
    setCommitFailed?: (value: boolean) => boolean;
    markWindowCommitCompleted?: (timestamp?: number) => boolean;
    /** 标记启停操作，防止外层重复触发底层音频 IO。 */
    setOperation?: (value: 'idle' | 'starting' | 'stopping') => boolean;
  };
  /** 中文：建立绑定当前 STT 路由的流式事件订阅。 */
  startStreamingSession: (route: SttCapabilityRoute) => void;
  stopStreamingSession: () => Promise<void>;
  cancelStreamingSession: () => Promise<void>;
  notify: () => void;
  logger?: Logger;
  notificationCenter?: Pick<NotificationCenter, 'notify'>;
  getSttProviderId?: () => string;
  getSttSessionMode?: () => string;
  setProductStatusOverride: (status?: InterviewProductStatus) => void;
  setLastAutoTriggeredFinalText: (value: string | null) => void;
  onCommitCaptured?: (bufferedSec: number) => void;
  localAudioCapture?: LocalAudioCapturePort;
  getLocalAudioCaptureConfig?: () => LocalAudioCaptureFlowConfig;
  onLocalAudioSegmentFinalized?: (
    segment: LocalAudioSegmentInput
  ) => Promise<void> | void;
  /** STT Stop 后接收封存的 remote 音频尾段。 */
  onRemoteAudioSegmentFinalized?: (
    /** 已封存且尚未决定卡片归属的 remote 音频片段。 */
    segment: CapturedAudioSegmentInput
  ) => Promise<void> | void;
};

type SttRouteResolutionDeps = Pick<
  SttFlowDeps,
  | 'getSttRoute'
  | 'setProductStatusOverride'
  | 'notify'
  | 'notificationCenter'
  | 'logger'
>;

/** 中文：启动前路由解析结果；区分无可用能力和已提示的配置异常。 */
export type SttStartRouteResolution = {
  /** 中文：设置层解析出的冻结路由；没有可用能力时为空。 */
  route: SttCapabilityRoute | null;
  /** 中文：解析异常是否已经完成日志、消息和状态栏收口。 */
  errorHandled: boolean;
};

/**
 * 中文：统一处理 STT 启动前的路由解析。
 *
 * 不可用路由继续由调用方保持原有状态语义；解析器抛出的配置异常在这里
 * 转换为消息中心和状态栏错误，避免每个 STT 入口重复写一套 catch。
 */
export const resolveSttRouteForStart = (
  /** 中文：启动入口使用的路由解析和错误交付依赖。 */
  deps: SttRouteResolutionDeps,
  /** 中文：本次业务要求的 STT Service 执行形态。 */
  requirement: SttCapabilityRequirement = STT_LIVE_CAPABILITY_REQUIREMENT
): SttStartRouteResolution => {
  try {
    return {
      route: deps.getSttRoute(requirement),
      errorHandled: false,
    };
  } catch (error) {
    const parsedError = parseSttFlowError(error);
    deps.logger?.warn('stt.route.resolve.failed', {
      code: parsedError.code,
      reason: parsedError.reason,
      message: parsedError.message,
    });
    emitSttFlowNotification(deps.notificationCenter, error, deps.logger);
    deps.setProductStatusOverride('provider_not_configured');
    deps.notify();
    return { route: null, errorHandled: true };
  }
};

type SttFlowHandlers = {
  errorHandler: SttErrorHandler;
};

/** 中文：识别启动期间的取消异常只表示清理完成，不应覆盖真实 Provider 错误。 */
const isAbortError = (error: unknown): boolean =>
  (error instanceof Error && error.name === 'AbortError') ||
  (typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError');

const createSttFlowHandlers = (deps: SttFlowDeps): SttFlowHandlers => {
  const errorHandler = new SttErrorHandler({
    getNotificationCapabilityContext: () => {
      try {
        const route = deps.getSttRoute();
        return route
          ? {
              domain: 'stt',
              providerId: route.providerId,
              serviceId: route.serviceId,
              source: route.source,
            }
          : { domain: 'stt' };
      } catch {
        return { domain: 'stt' };
      }
    },
    getSttProviderId: deps.getSttProviderId,
    getSttSessionMode: deps.getSttSessionMode,
    logger: deps.logger,
    notificationCenter: deps.notificationCenter,
    setProductStatusOverride: deps.setProductStatusOverride,
    setLastAutoTriggeredFinalText: deps.setLastAutoTriggeredFinalText,
    notify: deps.notify,
    sttController: deps.sttController,
    sttFacade: deps.sttFacade,
    cancelStreamingSession: deps.cancelStreamingSession,
  });

  return { errorHandler };
};

const resolveLocalAudioStartConfig = (
  input: LocalAudioCaptureFlowConfig | undefined
): AudioCaptureConfig | null => {
  if (!input?.enabled || !input.deviceId) {
    return null;
  }
  if (input.remoteDeviceId && input.deviceId === input.remoteDeviceId) {
    return null;
  }
  return {
    mode: 'device',
    deviceId: input.deviceId,
  };
};

const stopAllAudioStreams = async (
  deps: SttFlowDeps
): Promise<{
  hadStopFailure: boolean;
  localAudioSegment: LocalAudioSegmentInput | null;
  remoteAudioSegment: CapturedAudioSegmentInput | null;
}> => {
  const tasks: Array<Promise<unknown>> = [
    deps.stopStreamingSession(),
    deps.sttFacade.stopListening(),
  ];
  if (deps.localAudioCapture) {
    tasks.push(deps.localAudioCapture.stop());
  }
  const results = await Promise.allSettled(tasks);
  return {
    hadStopFailure: results.some(result => result.status === 'rejected'),
    remoteAudioSegment:
      results[1]?.status === 'fulfilled'
        ? ((results[1].value as CapturedAudioSegmentInput | null | undefined) ??
          null)
        : null,
    localAudioSegment:
      results.length > 2 && results[2]?.status === 'fulfilled'
        ? ((results[2].value as LocalAudioSegmentInput | null) ?? null)
        : null,
  };
};

/** 发送瞬间封存的双方音频；结果仍不包含卡片或模式归属。 */
export type ReplayAudioSegmentsForSend = {
  /** 当前 local 捕获封存的己方音频。 */
  local: LocalAudioSegmentInput | null;
  /** 当前 remote STT 捕获旋转出的对方音频。 */
  remote: CapturedAudioSegmentInput | null;
};

/**
 * 在发送边界封存 local 音频，但保持 remote STT 会话持续运行。
 */
export const finalizeLocalAudioSegmentForSend = async (
  deps: SttFlowDeps
): Promise<LocalAudioSegmentInput | null> => {
  if (!deps.localAudioCapture) {
    return null;
  }
  if (deps.localAudioCapture.isCapturing?.() === false) {
    return null;
  }

  let segment: LocalAudioSegmentInput | null;
  try {
    segment = await deps.localAudioCapture.stop();
  } catch (error) {
    deps.logger?.warn('stt.local_audio.finalize_for_send.failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }

  const localAudioStartConfig = resolveLocalAudioStartConfig(
    deps.getLocalAudioCaptureConfig?.()
  );
  if (
    deps.sttController.getState().status === 'listening' &&
    localAudioStartConfig
  ) {
    try {
      await deps.localAudioCapture.start(localAudioStartConfig);
    } catch (error) {
      deps.logger?.warn('stt.local_audio.restart_after_send.failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return segment;
};

/**
 * 在同一发送边界发起双方音频封存，但不停止或重置实时 STT。
 */
export const finalizeReplayAudioSegmentsForSend = async (
  /** 当前 STT flow 依赖；封存失败只返回空片段并记录安全日志。 */
  deps: SttFlowDeps
): Promise<ReplayAudioSegmentsForSend> => {
  const [localResult, remoteResult] = await Promise.allSettled([
    finalizeLocalAudioSegmentForSend(deps),
    deps.sttFacade.finalizeRemoteAudioSegment?.() ?? Promise.resolve(null),
  ]);
  if (remoteResult.status === 'rejected') {
    deps.logger?.warn('stt.remote_audio.finalize_for_send.failed', {
      message:
        remoteResult.reason instanceof Error
          ? remoteResult.reason.message
          : String(remoteResult.reason),
    });
  }
  return {
    local: localResult.status === 'fulfilled' ? localResult.value : null,
    remote: remoteResult.status === 'fulfilled' ? remoteResult.value : null,
  };
};

export const handleSttStart = async (deps: SttFlowDeps): Promise<void> => {
  // 中文：在任何异步授权或音频 IO 之前取得一次路由，后续只使用这份快照。
  const routeResolution = resolveSttRouteForStart(
    deps,
    STT_LIVE_CAPABILITY_REQUIREMENT
  );
  const route = routeResolution.route;
  if (!route) {
    if (!routeResolution.errorHandled) {
      const routeUnavailableError = {
        /** 中文：路由为空表示当前设置没有可执行的 STT 能力。 */
        code: 'provider_not_configured' as const,
        /** 中文：稳定原因供消息映射和诊断使用。 */
        reason: 'stt_route_unavailable' as const,
      };
      deps.logger?.warn('stt.route.unavailable', routeUnavailableError);
      emitSttFlowNotification(
        deps.notificationCenter,
        routeUnavailableError,
        deps.logger
      );
      deps.setProductStatusOverride('provider_not_configured');
      deps.notify();
    }
    return;
  }
  deps.setProductStatusOverride(undefined);
  if (deps.sttController.setOperation?.('starting') === false) {
    return;
  }
  deps.notify();
  const localAudioCaptureConfig = deps.getLocalAudioCaptureConfig?.();
  if (localAudioCaptureConfig?.enabled && !localAudioCaptureConfig.deviceId) {
    deps.notificationCenter?.notify(LOCAL_AUDIO_DEVICE_REQUIRED_NOTIFICATION);
    deps.logger?.warn('stt.local_audio.device.required');
    deps.sttController.setOperation?.('idle');
    deps.notify();
    return;
  }
  if (!deps.sttController.startListening()) {
    deps.sttController.setOperation?.('idle');
    deps.notify();
    return;
  }
  deps.notify();
  stopQuestionSpeech();
  deps.startStreamingSession(route);
  let startAborted = false;
  try {
    const autoCommitConfig = deps.getSttAutoCommitConfig();
    const startTasks: Array<Promise<unknown>> = [
      deps.sttFacade.startListeningWithRoute(
        route,
        resolveSttListenConfig(autoCommitConfig)
      ),
    ];
    if (localAudioCaptureConfig?.enabled && deps.localAudioCapture) {
      const capture = deps.localAudioCapture;
      startTasks.push(
        (async () => {
          const config = localAudioCaptureConfig;
          let identity: 'same' | 'different' | 'unknown' | undefined;
          if (config.deviceId === config.remoteDeviceId) identity = 'same';
          else if (config.checkConflict) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
              identity = await Promise.race([
                config.checkConflict().catch(() => 'unknown' as const),
                new Promise<'unknown'>(resolve => {
                  timer = setTimeout(() => resolve('unknown'), 1500);
                }),
              ]);
            } finally {
              if (timer) clearTimeout(timer);
            }
          }
          if (startAborted) return;
          if (identity === 'same') {
            deps.notificationCenter?.notify(
              LOCAL_AUDIO_DEVICE_CONFLICT_NOTIFICATION
            );
            return;
          }
          if (identity === 'unknown')
            deps.notificationCenter?.notify(
              LOCAL_AUDIO_DEVICE_IDENTITY_UNKNOWN_NOTIFICATION
            );
          const localConfig = resolveLocalAudioStartConfig(config);
          if (!localConfig) return;
          try {
            await capture.start(localConfig);
          } catch (error) {
            deps.logger?.warn('stt.local_audio.start.failed', {
              message: error instanceof Error ? error.message : String(error),
            });
          }
        })()
      );
    }
    await Promise.all(startTasks);
    deps.sttController.setOperation?.('idle');
    deps.notify();
  } catch (error) {
    startAborted = true;
    deps.sttController.stopListening();
    await deps.localAudioCapture?.stop().catch(stopError => {
      deps.logger?.warn('stt.local_audio.stop_after_start_failed.failed', {
        message:
          stopError instanceof Error ? stopError.message : String(stopError),
      });
    });
    if (isAbortError(error)) {
      deps.logger?.debug('stt.start.cancelled', {
        providerId: deps.getSttProviderId?.() ?? 'unknown',
        sttMode: deps.getSttSessionMode?.() ?? 'unknown',
      });
    } else {
      const parsedError = parseSttFlowError(error);
      deps.logger?.warn('stt.start.failed', {
        providerId: deps.getSttProviderId?.() ?? 'unknown',
        sttMode: deps.getSttSessionMode?.() ?? 'unknown',
        code: parsedError.code,
        reason: parsedError.reason,
        message: parsedError.message,
      });
      emitSttFlowNotification(deps.notificationCenter, error, deps.logger);
      deps.setProductStatusOverride(
        mapErrorToProductStatus(error, 'permission_denied')
      );
    }
    await deps.stopStreamingSession();
    deps.sttController.setOperation?.('idle');
    deps.notify();
  }
};

export const handleSttStop = async (deps: SttFlowDeps): Promise<void> => {
  deps.setProductStatusOverride(undefined);
  if (deps.sttController.setOperation?.('stopping') === false) {
    return;
  }
  deps.notify();
  try {
    const { hadStopFailure, localAudioSegment, remoteAudioSegment } =
      await stopAllAudioStreams(deps);
    deps.sttController.stopListening();
    deps.setLastAutoTriggeredFinalText(null);
    if (localAudioSegment) {
      try {
        await deps.onLocalAudioSegmentFinalized?.(localAudioSegment);
      } catch (error) {
        deps.logger?.warn('stt.local_audio.stop_tail.persist.failed', {
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (remoteAudioSegment) {
      try {
        await deps.onRemoteAudioSegmentFinalized?.(remoteAudioSegment);
      } catch (error) {
        deps.logger?.warn('stt.remote_audio.stop_tail.persist.failed', {
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (hadStopFailure) {
      deps.setProductStatusOverride('retryable_error');
      deps.notificationCenter?.notify(STT_STOP_FAILED_NOTIFICATION);
    }
    deps.sttController.setOperation?.('idle');
    deps.notify();
  } catch (error) {
    deps.sttController.stopListening();
    deps.setLastAutoTriggeredFinalText(null);
    deps.setProductStatusOverride(
      mapErrorToProductStatus(error, 'retryable_error')
    );
    deps.notificationCenter?.notify(STT_STOP_FAILED_NOTIFICATION);
    deps.sttController.setOperation?.('idle');
    deps.notify();
  }
};

export const handleSttCommitWindow = async (
  deps: SttFlowDeps
): Promise<void> => {
  deps.setProductStatusOverride(undefined);
  const sttState = deps.sttController.getState();
  const transitionCheck = canCommitWindow(sttState);
  if (!transitionCheck.allowed) {
    return;
  }
  // Auto-commit path: billing is handled here at the entry point
  // where bufferedSec is correctly captured before commit resets it.
  // === 计费：捕获 audio duration（清零前） ===
  const committedBufferedSec =
    deps.sttController.getState().windowBufferedSec ?? 0;
  try {
    const sessionId = getCurrentSessionId();
    incrementAttemptOrPending(sessionId);
  } catch (err) {
    console.warn('[stt] billing attempt increment failed:', err);
    deps.notificationCenter?.notify(STT_BILLING_INCREMENT_FAILED_NOTIFICATION);
  }
  // ========================================
  try {
    if (!deps.sttFacade.commitWindowNow) {
      deps.setProductStatusOverride('provider_not_configured');
      deps.notify();
      return;
    }
    if (deps.sttController.setCommitInFlight?.(true)) {
      deps.notify();
    }
    deps.sttController.setCommitFailed?.(false);
    const committedText = await deps.sttFacade.commitWindowNow();
    if (committedText === undefined) {
      throw { code: 'retryable', reason: 'stt_commit_window_failed' };
    }
    deps.onCommitCaptured?.(committedBufferedSec);
    // === 计费：success with pre-captured duration ===
    const sessionId = getCurrentSessionId();
    incrementSuccessOrPending(sessionId, committedBufferedSec);
    // ========================================
    if (deps.sttController.markWindowCommitCompleted?.(Date.now())) {
      deps.notify();
    } else if (deps.sttController.setCommitInFlight?.(false)) {
      deps.notify();
    }
  } catch (error) {
    deps.sttController.setCommitInFlight?.(false);
    deps.sttController.setCommitFailed?.(true);
    deps.setProductStatusOverride(
      mapErrorToProductStatus(error, 'retryable_error')
    );
    deps.notificationCenter?.notify(STT_COMMIT_WINDOW_FAILED_NOTIFICATION);
    deps.notify();
  }
};

export const handleSttDebugRefineWindow = async (
  deps: SttFlowDeps
): Promise<void> => {
  deps.setProductStatusOverride(undefined);
  const sttState = deps.sttController.getState();
  const transitionCheck = canDebugRefineWindow(sttState);
  if (!transitionCheck.allowed) {
    return;
  }
  try {
    if (!deps.sttFacade.debugRefineWindowNow) {
      deps.setProductStatusOverride('provider_not_configured');
      deps.notify();
      return;
    }
    await deps.sttFacade.debugRefineWindowNow();
  } catch (error) {
    deps.setProductStatusOverride(
      mapErrorToProductStatus(error, 'retryable_error')
    );
    deps.notificationCenter?.notify(STT_DEBUG_REFINE_FAILED_NOTIFICATION);
    deps.notify();
  }
};

export const handleSttPreviewWindow = async (
  deps: SttFlowDeps,
  input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }
): Promise<void> => {
  deps.setProductStatusOverride(undefined);
  const sttState = deps.sttController.getState();
  const transitionCheck = canPreviewWindow(sttState);
  if (!transitionCheck.allowed) {
    return;
  }
  try {
    if (!deps.sttFacade.previewWindowAudio) {
      deps.setProductStatusOverride('provider_not_configured');
      deps.notify();
      return;
    }
    await deps.sttFacade.previewWindowAudio(input);
  } catch (error) {
    deps.setProductStatusOverride(
      mapErrorToProductStatus(error, 'retryable_error')
    );
    deps.notificationCenter?.notify(STT_PREVIEW_FAILED_NOTIFICATION);
    deps.notify();
  }
};

export const handleReset = async (deps: SttFlowDeps): Promise<void> => {
  deps.setProductStatusOverride(undefined);
  try {
    await deps.cancelStreamingSession();
    await deps.sttFacade.stopListening();
  } catch (error) {
    deps.setProductStatusOverride(
      mapErrorToProductStatus(error, 'retryable_error')
    );
    deps.notificationCenter?.notify(STT_RESET_FAILED_NOTIFICATION);
  }
  deps.sttController.reset();
  deps.setLastAutoTriggeredFinalText(null);
  deps.notify();
};

export const handleResetStt = async (deps: SttFlowDeps): Promise<void> => {
  deps.setProductStatusOverride(undefined);
  await deps.cancelStreamingSession();
  if (deps.sttController.getState().status !== 'idle') {
    try {
      await deps.sttFacade.stopListening();
    } catch (error) {
      deps.setProductStatusOverride(
        mapErrorToProductStatus(error, 'retryable_error')
      );
      deps.notificationCenter?.notify(STT_RESET_FAILED_NOTIFICATION);
    }
  }
  deps.sttController.reset();
  deps.setLastAutoTriggeredFinalText(null);
  deps.notify();
};

export const handleClearSttTranscript = async (
  deps: SttFlowDeps
): Promise<void> => {
  if (globalThis.process?.env?.E2E_TEST === 'true') {
    console.log(
      '[E2E][handleClearSttTranscript] called at',
      new Date().toISOString(),
      'stack:',
      new Error().stack
    );
    try {
      const logs = JSON.parse(
        localStorage.getItem('__stt_debug_clear_stack') || '[]'
      );
      logs.push({
        ts: Date.now(),
        stack: new Error().stack,
      });
      localStorage.setItem('__stt_debug_clear_stack', JSON.stringify(logs));
    } catch {
      // localStorage may be unavailable in some contexts
    }
  }
  deps.setProductStatusOverride(undefined);
  deps.sttController.clearTranscript();
  deps.sttController.setWindowBufferedSec?.(0);
  deps.setLastAutoTriggeredFinalText(null);
  deps.notify();

  if (!deps.sttFacade?.clearWindowNow) {
    return;
  }
  const shouldClearSentenceWindow =
    deps.getSttSessionMode?.() === 'sentence_window_commit';
  if (!shouldClearSentenceWindow) {
    return;
  }
  try {
    await deps.sttFacade.clearWindowNow();
  } catch (error) {
    deps.setProductStatusOverride(
      mapErrorToProductStatus(error, 'retryable_error')
    );
    deps.notificationCenter?.notify(STT_CLEAR_WINDOW_FAILED_NOTIFICATION);
    deps.notify();
  }
};

export const handleSttError = async (
  deps: SttFlowDeps,
  error: unknown
): Promise<void> => {
  const handlers = createSttFlowHandlers(deps);
  await handlers.errorHandler.handle(error);
};
