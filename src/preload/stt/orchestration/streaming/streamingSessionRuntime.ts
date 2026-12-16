import { normalizeSttAudioChunk } from 'preload/ai/request/stt/sttExecutionPrimitives';
import type {
  SttDeliveryEvent,
  SttExecutionResult,
} from 'preload/ai/request/stt/sttExecutionTypes';
import { executeSttSession } from 'preload/ai/request/stt/sttSessionExecution';
import { mapCaptureError } from 'preload/stt/errors/errorMapper';
import type { AudioChunk } from 'shared/audio/types';
import {
  createInitialAudio,
  createLifecycleDeliveryEvent,
  createSendFailureEvent,
  isTerminalFailure,
  toDeliveryEvent,
  toProviderAudio,
} from './streamingSessionRuntimeSupport';
import type {
  SttStreamingSessionRuntime,
  SttStreamingSessionRuntimeOptions,
  SttStreamingSessionTerminalReason,
} from './streamingSessionRuntimeTypes';

export type {
  SttAudioInputPort,
  SttStreamingSessionRuntime,
  SttStreamingSessionRuntimeOptions,
  SttStreamingSessionTerminalReason,
} from './streamingSessionRuntimeTypes';

const createRuntimeAbortError = (): Error => {
  const error = new Error('STT streaming session stopped');
  error.name = 'AbortError';
  return error;
};

/**
 * 创建 STT 长连接运行时。
 *
 * 该运行时只负责把统一音频输入端口接到 `executeSttSession`；Provider
 * 协议、Server 计费、取消和超时仍由 Registry 与公共 AI 会话完成。
 */
export const createSttStreamingSessionRuntime = (
  /** 中文：当前 STT 会话的采集、冻结请求和公共执行依赖。 */
  options: SttStreamingSessionRuntimeOptions
): SttStreamingSessionRuntime => {
  let active = false;
  let inputStarted = false;
  let inputListenerAttached = false;
  let terminalReason: SttStreamingSessionTerminalReason | null = null;
  let terminalNotification: Promise<void> | null = null;
  let startPromise: Promise<void> | null = null;
  let stopPromise: Promise<SttExecutionResult | undefined> | null = null;
  let cancelPromise: Promise<void> | null = null;
  /** 中文：正常 stop 时允许已排队音频发送完成；cancel 不排空队列。 */
  let drainingQueuedAudio = false;
  let sendQueue: Promise<void> = Promise.resolve();
  /** 中文：公共失败/超时终态最多向业务交付一次，避免 Provider 和生命周期双报错。 */
  let terminalEventDelivered = false;
  /** 中文：同一会话只允许一个音频边界正在建立。 */
  let boundaryInFlight = false;
  /** 中文：仅由当前冻结的云端会话声明，不能按 Provider 名称推测。 */
  let turnFinalizer:
    | (() => Promise<import('shared/stt/types').SttFinalizedTurn>)
    | null = null;

  const emitDeliveryEvent = (event: SttDeliveryEvent): void => {
    const isTerminalEvent =
      event.phase === 'error' ||
      event.phase === 'failed' ||
      event.phase === 'cancelled' ||
      event.phase === 'timeout';
    if (isTerminalEvent) {
      if (terminalEventDelivered) {
        return;
      }
      terminalEventDelivered = true;
    }
    try {
      options.onEvent(event);
    } catch {
      // 中文：业务观察器异常不能阻断 Provider 取消和计费收口。
    }
  };

  const releaseInput = async (): Promise<void> => {
    active = false;
    if (inputListenerAttached) {
      options.audioInput.offData(handleAudioChunk);
      inputListenerAttached = false;
    }
    if (inputStarted) {
      inputStarted = false;
      try {
        await options.audioInput.stop();
      } catch (error) {
        // 中文：采集释放失败不能阻断 Provider 取消和 Server 计费收口。
        preloadSafeConsume(error);
      }
    }
  };

  const notifyTerminal = (
    /** 中文：公共生命周期确认的失败、取消或超时原因。 */
    reason: SttStreamingSessionTerminalReason
  ): Promise<void> => {
    if (terminalNotification) {
      return terminalNotification;
    }
    terminalReason = reason;
    terminalNotification = (async () => {
      await releaseInput();
      try {
        await options.onTerminal?.(reason);
      } catch (error) {
        // 中文：页面状态清理观察器失败不能产生未处理拒绝。
        preloadSafeConsume(error);
      }
    })();
    return terminalNotification;
  };

  function handleAudioChunk(chunk: AudioChunk): void {
    if (!active || terminalReason) {
      return;
    }
    const normalizedChunk = normalizeSttAudioChunk(chunk);
    try {
      options.onAudioChunk?.(normalizedChunk);
    } catch (error) {
      // 中文：独立复盘记录失败不能阻断 STT Provider 音频发送，但必须显式交付。
      try {
        options.onAudioEvidenceError?.('append', error);
      } catch (callbackError) {
        preloadSafeConsume(callbackError);
      }
    }
    const audio = toProviderAudio(
      normalizedChunk,
      options.sessionContext.sessionId,
      options.request.route.audioSource
    );
    const nextSend = sendQueue.then(async () => {
      if ((active || drainingQueuedAudio) && !terminalReason) {
        await providerSession.send(audio);
      }
    });
    sendQueue = nextSend.catch(async error => {
      if (!terminalReason) {
        emitDeliveryEvent(
          createSendFailureEvent(
            error,
            options.sessionContext,
            options.request.route.providerId
          )
        );
        await notifyTerminal('failed');
        await providerSession.cancel().catch(() => undefined);
      }
      preloadSafeConsume(error);
    });
  }

  const audioConfig = {
    ...options.audioConfig,
    /** 中文：运行时把冻结 Route 来源传到 Source，避免采集配置丢失来源身份。 */
    audioSource: options.request.route.audioSource,
  };
  const providerSession = (() => {
    const request = {
      ...options.request,
      /** 中文：打开阶段冻结采集来源，避免 system 音频被误标为 device。 */
      initialAudio:
        options.request.initialAudio ??
        createInitialAudio(
          options.audioConfig,
          options.audioConfig.mode === 'system' ? 'system' : 'device',
          options.sessionContext.sessionId,
          options.request.route.audioSource
        ),
    };
    return executeSttSession(request, {
      ...options.dependencies,
      onStreamingTurnFinalizer: finalizer => {
        turnFinalizer = finalizer;
      },
      /** 中文：公共会话事件统一转换为 STT 业务交付事件。 */
      onSessionEvent: event => {
        emitDeliveryEvent(
          toDeliveryEvent(
            event,
            options.sessionContext,
            options.request.route.providerId
          )
        );
      },
      /** 中文：保留外部生命周期观察，同时在终态释放采集资源。 */
      onLifecycleEvent: event => {
        options.dependencies.onLifecycleEvent?.(event);
        if (isTerminalFailure(event)) {
          if (event.state === 'failed' || event.state === 'timeout') {
            emitDeliveryEvent(
              createLifecycleDeliveryEvent(event, options.sessionContext)
            );
          }
          void notifyTerminal(event.state);
        }
      },
    });
  })();

  const start = (): Promise<void> => {
    if (startPromise) {
      return startPromise;
    }
    startPromise = (async () => {
      await providerSession.ready;
      if (terminalReason) {
        throw createRuntimeAbortError();
      }
      active = true;
      options.audioInput.onData(handleAudioChunk);
      inputListenerAttached = true;
      inputStarted = true;
      try {
        await options.audioInput.start(audioConfig);
        if (!active || terminalReason) {
          throw createRuntimeAbortError();
        }
      } catch (error) {
        await releaseInput();
        await providerSession.cancel().catch(() => undefined);
        // 中文：这里只归一化音频输入启动错误；Provider 打开错误仍保留其自身语义。
        throw mapCaptureError(error);
      }
    })();
    return startPromise;
  };

  const stop = (): Promise<SttExecutionResult | undefined> => {
    if (stopPromise) {
      return stopPromise;
    }
    stopPromise = (async () => {
      if (!active) {
        await providerSession.cancel();
        await sendQueue.catch(() => undefined);
        return undefined;
      }
      drainingQueuedAudio = true;
      await releaseInput();
      await sendQueue.catch(() => undefined);
      drainingQueuedAudio = false;
      // 中文：STT final 投影和 stop 结果补发由 executeSttSession 唯一负责。
      return await providerSession.stop();
    })();
    return stopPromise;
  };

  const cancel = (): Promise<void> => {
    if (cancelPromise) {
      return cancelPromise;
    }
    cancelPromise = (async () => {
      await releaseInput();
      await providerSession.cancel();
      await sendQueue.catch(() => undefined);
    })();
    return cancelPromise;
  };

  const runAtAudioBoundary = async <T>(
    operation: () => Promise<T>
  ): Promise<T> => {
    if (!active || terminalReason) throw createRuntimeAbortError();
    if (boundaryInFlight) throw new Error('stt_audio_boundary_in_progress');
    if (!options.audioInput.flushPendingAudio)
      throw new Error('stt_audio_flush_unsupported');
    boundaryInFlight = true;
    try {
      await options.audioInput.flushPendingAudio();
      if (!active || terminalReason) throw createRuntimeAbortError();
      const boundary = sendQueue.then(async () => {
        if (!active || terminalReason) throw createRuntimeAbortError();
        return operation();
      });
      // 中文：新音频继续排队，Provider 收尾结束后再按顺序交付。
      sendQueue = boundary.then(
        () => undefined,
        () => undefined
      );
      return await boundary;
    } finally {
      boundaryInFlight = false;
    }
  };

  return {
    start,
    runAtAudioBoundary,
    canFinalizeCurrentTurn: () => active && turnFinalizer !== null,
    finalizeCurrentTurn: async () => {
      const finalize = turnFinalizer;
      if (!active || !finalize)
        throw {
          code: 'provider_not_configured',
          reason: 'stt_turn_finalization_unsupported',
        };
      return await runAtAudioBoundary(finalize);
    },
    stop,
    cancel,
    isActive: () => active,
  };
};

const preloadSafeConsume = (
  /** 中文：消费发送队列中的迟到错误。 */ _error: unknown
): void => {
  // 中文：发送失败已经通过公共会话终态交付，这里只防止 Promise 未处理拒绝。
};
