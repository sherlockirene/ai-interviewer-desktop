/**
 * 中文：开发环境 DashScope 风格 STT WebSocket 协议适配器。
 *
 * 该模块只负责 WebSocket 连接、控制帧和服务端事件转换；取消、超时、
 * Server 计费以及业务交付仍由公共 STT Session 执行链负责。
 *
 * File Size and Split Recommendation
 *
 * 当前文件处于 300 行以上的拆分评估区；协议字段已拆到
 * devMockSttWebSocketProtocol，剩余内容集中在单一 WebSocket Session 的
 * 生命周期上。若未来接入真实厂商协议，应把会话状态机再拆为独立 Session
 * 实现，保持 Adapter 只负责装配连接和协议转换。
 */

import type {
  SttProviderResult as LegacySttProviderResult,
  SttAudioInput,
  SttFinalizedTurn,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import { DEV_MOCK_STT_PROVIDER_ID } from './devMockSttConstants';
import {
  type DevMockSttWebSocket,
  type DevMockSttWebSocketFactory,
  createFinishTaskMessage,
  createRunTaskMessage,
  parseDevMockSttServerEvent,
  resolveDevMockSttWebSocketUrl,
} from './devMockSttWebSocketProtocol';
import type {
  SttProviderExecutionInput,
  SttProviderResult,
} from './sttExecutionTypes';
import type {
  SttProviderSession,
  SttProviderSessionEvent,
  SttStreamingProviderAdapter,
} from './sttProviderAdapter';
import { normalizeSttProviderResult } from './sttResultNormalizer';

const WEBSOCKET_OPEN = 1;
const WEBSOCKET_CLOSED = 3;
const TURN_TIMEOUT_MS = 10_000;

const createMockProviderError = (
  /** 中文：需要交给公共执行层的稳定 Provider 失败原因。 */
  reason: string
): Error & { code: string; reason: string } => {
  const error = new Error(reason) as Error & {
    code: string;
    reason: string;
  };
  error.code = 'retryable';
  error.reason = reason;
  return error;
};

const createAbortError = (): Error =>
  new DOMException('STT session cancelled', 'AbortError') as Error;

const asNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
};

const toUsage = (seconds: number | undefined): SttProviderResult['usage'] =>
  seconds === undefined ? undefined : { seconds };

const createDefaultWebSocket: DevMockSttWebSocketFactory = url =>
  new globalThis.WebSocket(url) as unknown as DevMockSttWebSocket;

/** 中文：WebSocket Adapter 的可替换依赖，测试不触碰真实网络。 */
export type DevMockSttWebSocketAdapterOptions = {
  /** 中文：创建 WebSocket 连接的工厂；默认使用运行时 WebSocket。 */
  createWebSocket?: DevMockSttWebSocketFactory;
};

/** 中文：构造公共 STT 终态结果，Provider 原生字段不泄漏到业务层。 */
const createProviderResult = (
  /** 中文：本次请求的完整公共输入快照。 */
  input: SttProviderExecutionInput,
  /** 中文：当前会话最后确认的文本。 */
  text: string,
  /** 中文：当前会话最后确认的 Provider 任务标识。 */
  providerRequestId: string | undefined,
  /** 中文：当前会话最后确认的用量。 */
  usage: SttProviderResult['usage'] | undefined
): SttProviderResult => ({
  value: normalizeSttProviderResult(input.request.audio, {
    text,
    ...(providerRequestId ? { providerRequestId } : {}),
    ...(usage?.seconds !== undefined ? { usageSeconds: usage.seconds } : {}),
  } satisfies LegacySttProviderResult),
  ...(providerRequestId ? { providerRequestId } : {}),
  ...(usage ? { usage } : {}),
});

/**
 * 创建开发环境 Mock STT 的 WebSocket 长连接 Adapter。
 *
 * Adapter 与具体业务无关：任何实现了同一 DashScope 风格事件协议的长
 * 连接 Provider 都可以复用公共 Session、文本投影、取消和计费生命周期。
 */
export const createDevMockSttWebSocketStreamingAdapter = (
  /** 中文：可替换的 WebSocket 连接依赖。 */
  options: DevMockSttWebSocketAdapterOptions = {}
): SttStreamingProviderAdapter => {
  const createWebSocket = options.createWebSocket ?? createDefaultWebSocket;

  return {
    /** 中文：该协议 Adapter 绑定的开发 Mock Provider 标识。 */
    providerId: DEV_MOCK_STT_PROVIDER_ID,
    open: input => {
      const taskId = input.request.requestId;
      const socket = createWebSocket(resolveDevMockSttWebSocketUrl(input));
      socket.binaryType = 'arraybuffer';

      const listeners = new Set<(event: SttProviderSessionEvent) => void>();
      let readyResolve: (() => void) | undefined;
      let readyReject: ((error: unknown) => void) | undefined;
      let finishedResolve: (() => void) | undefined;
      let finishedReject: ((error: unknown) => void) | undefined;
      const readyPromise = new Promise<void>((resolve, reject) => {
        readyResolve = resolve;
        readyReject = reject;
      });
      const finishedPromise = new Promise<void>((resolve, reject) => {
        finishedResolve = resolve;
        finishedReject = reject;
      });
      void readyPromise.catch(() => undefined);
      void finishedPromise.catch(() => undefined);

      let started = false;
      let finishSent = false;
      let socketClosed = false;
      let terminal = false;
      let cancelled = false;
      let failure: Error | undefined;
      let latestText = '';
      let latestProviderRequestId: string | undefined;
      let latestUsage: SttProviderResult['usage'] | undefined;
      const segmentIdsByBeginTime = new Map<number, number>();
      const segmentRevisions = new Map<number, number>();
      let nextSegmentId = 1;
      let stopPromise: Promise<SttProviderResult> | null = null;
      let cancelPromise: Promise<void> | null = null;
      let nextTurnNumber = 1;
      let retryTurnId: string | null = null;
      /** 中文：一次等待服务端确认的轮次；超时后保留编号供幂等重试。 */
      let pendingTurn: {
        id: string;
        resolve: (value: SttFinalizedTurn) => void;
        reject: (error: Error) => void;
        timer: ReturnType<typeof setTimeout>;
      } | null = null;
      const rejectPendingTurn = (error: Error): void => {
        if (!pendingTurn) return;
        clearTimeout(pendingTurn.timer);
        const current = pendingTurn;
        pendingTurn = null;
        current.reject(error);
      };
      let onParentAbort: () => void = () => undefined;

      const emit = (event: SttProviderSessionEvent): void => {
        for (const listener of listeners) {
          try {
            listener(event);
          } catch {
            // 中文：单个业务订阅者异常不能阻断其他订阅者和公共收口。
          }
        }
      };

      const toSegmentIdentity = (
        /** 中文：真实 STT sentence 的开始时间，单位为毫秒。 */
        beginTimeMs: number | undefined
      ): SttTranscriptSegmentIdentity | undefined => {
        if (beginTimeMs === undefined) {
          return undefined;
        }
        const segmentId =
          segmentIdsByBeginTime.get(beginTimeMs) ?? nextSegmentId++;
        segmentIdsByBeginTime.set(beginTimeMs, segmentId);
        const revision = (segmentRevisions.get(segmentId) ?? 0) + 1;
        segmentRevisions.set(segmentId, revision);
        return {
          /** 中文：单个 WebSocket 会话内的事件使用同一身份基线。 */
          sessionId: input.request.sessionId ?? input.request.requestId,
          /** 中文：由 sentence 开始时间映射出的公共分段编号。 */
          segmentId,
          /** 中文：同一分段的 partial/final 修订号单调递增。 */
          revision,
        };
      };

      const closeSocket = (code = 1000, reason = 'stt session closed') => {
        if (socketClosed || socket.readyState === WEBSOCKET_CLOSED) {
          socketClosed = true;
          return;
        }
        socketClosed = true;
        socket.close(code, reason);
      };

      const fail = (reason: string, raw?: unknown): void => {
        if (terminal) {
          return;
        }
        terminal = true;
        failure = createMockProviderError(reason);
        rejectPendingTurn(failure);
        removeParentAbort();
        readyReject?.(failure);
        finishedReject?.(failure);
        emit({
          phase: 'failed',
          text: '',
          errorCode: reason,
          ...(latestProviderRequestId
            ? { providerRequestId: latestProviderRequestId }
            : {}),
          ...(raw ? { raw } : {}),
        });
        closeSocket(1011, reason);
      };

      const handleServerMessage = (data: string): void => {
        const event = parseDevMockSttServerEvent(data);
        if (!event) {
          fail('stt_mock_websocket_event_invalid');
          return;
        }
        if (event.providerRequestId) {
          latestProviderRequestId = event.providerRequestId;
        }
        if (event.usageSeconds !== undefined) {
          latestUsage = toUsage(event.usageSeconds);
        }
        if (event.event === 'task-started') {
          started = true;
          readyResolve?.();
          return;
        }
        if (event.event === 'task-failed') {
          fail(event.errorCode ?? 'stt_mock_provider_failed', event.raw);
          return;
        }
        if (event.event === 'task-finished') {
          if (!terminal) {
            rejectPendingTurn(
              createMockProviderError('stt_turn_session_closed')
            );
            terminal = true;
            removeParentAbort();
            finishedResolve?.();
            closeSocket();
          }
          return;
        }
        if (event.event === 'turn-finalized') {
          const payload = event.raw.payload;
          if (!pendingTurn || payload?.turn_id !== pendingTurn.id) return;
          if (
            typeof payload.text !== 'string' ||
            !Number.isSafeInteger(payload.segment_id) ||
            (payload.segment_id as number) < 0
          ) {
            rejectPendingTurn(
              createMockProviderError('stt_turn_response_invalid')
            );
            return;
          }
          const current = pendingTurn;
          pendingTurn = null;
          retryTurnId = null;
          clearTimeout(current.timer);
          current.resolve({
            text: payload.text,
            boundary: {
              sessionId: input.request.sessionId ?? input.request.requestId,
              segmentId: payload.segment_id as number,
            },
          });
          return;
        }
        if (event.event !== 'result-generated' || !event.sentence) {
          return;
        }
        if (event.sentence.heartbeat) {
          return;
        }
        const text = asNonEmptyString(event.sentence.text);
        if (!text) {
          return;
        }
        latestText = text;
        const segmentIdentity = toSegmentIdentity(event.sentence.beginTimeMs);
        const providerEvent: SttProviderSessionEvent = {
          phase: event.sentence.sentenceEnd ? 'final' : 'partial',
          text,
          ...(latestUsage ? { usage: latestUsage } : {}),
          ...(latestProviderRequestId
            ? { providerRequestId: latestProviderRequestId }
            : {}),
          ...(segmentIdentity ? { segmentIdentity } : {}),
          raw: event.raw,
        };
        emit(providerEvent);
      };

      const handleCancel = (): void => {
        if (terminal || cancelled) {
          return;
        }
        cancelled = true;
        terminal = true;
        const error = createAbortError();
        rejectPendingTurn(error);
        readyReject?.(error);
        finishedReject?.(error);
        closeSocket(1000, 'stt session cancelled');
      };

      onParentAbort = () => handleCancel();
      const removeParentAbort = () => {
        input.context.signal?.removeEventListener('abort', onParentAbort);
      };
      if (input.context.signal?.aborted) {
        handleCancel();
      } else {
        input.context.signal?.addEventListener('abort', onParentAbort, {
          once: true,
        });
      }

      socket.onopen = () => {
        if (terminal) {
          return;
        }
        try {
          socket.send(createRunTaskMessage(input, taskId));
        } catch {
          fail('stt_mock_websocket_run_task_failed');
        }
      };
      socket.onmessage = event => handleServerMessage(event.data);
      socket.onerror = () => {
        fail('stt_mock_websocket_error');
      };
      socket.onclose = () => {
        if (!terminal && !cancelled) {
          fail('stt_mock_websocket_closed');
        }
      };

      const providerSession: SttProviderSession = {
        finalizeCurrentTurn: async () => {
          if (terminal || !started || socket.readyState !== WEBSOCKET_OPEN)
            throw failure ?? createMockProviderError('stt_mock_session_closed');
          if (pendingTurn)
            throw createMockProviderError('stt_audio_boundary_in_progress');
          const turnId = retryTurnId ?? `${taskId}-turn-${nextTurnNumber++}`;
          retryTurnId = turnId;
          return await new Promise<SttFinalizedTurn>((resolve, reject) => {
            const timer = setTimeout(
              () =>
                rejectPendingTurn(createMockProviderError('stt_turn_timeout')),
              TURN_TIMEOUT_MS
            );
            pendingTurn = { id: turnId, resolve, reject, timer };
            try {
              socket.send(
                JSON.stringify({
                  header: { action: 'finalize-turn', task_id: taskId },
                  payload: { turn_id: turnId },
                })
              );
            } catch {
              rejectPendingTurn(
                createMockProviderError('stt_turn_send_failed')
              );
            }
          });
        },
        sendAudio: async (audio: SttAudioInput) => {
          await readyPromise;
          if (terminal || !started || socket.readyState !== WEBSOCKET_OPEN) {
            throw failure ?? createMockProviderError('stt_mock_session_closed');
          }
          try {
            socket.send(audio.audio);
          } catch {
            fail('stt_mock_websocket_audio_failed');
            throw (
              failure ??
              createMockProviderError('stt_mock_websocket_audio_failed')
            );
          }
        },
        stop: () => {
          if (stopPromise) {
            return stopPromise;
          }
          stopPromise = (async () => {
            if (failure) {
              throw failure;
            }
            if (cancelled) {
              throw createAbortError();
            }
            if (!started) {
              await readyPromise;
            }
            if (failure) {
              throw failure;
            }
            if (!finishSent) {
              try {
                socket.send(createFinishTaskMessage(taskId));
                finishSent = true;
              } catch {
                fail('stt_mock_websocket_finish_task_failed');
                throw (
                  failure ??
                  createMockProviderError(
                    'stt_mock_websocket_finish_task_failed'
                  )
                );
              }
            }
            await finishedPromise;
            if (failure) {
              throw failure;
            }
            return createProviderResult(
              input,
              latestText,
              latestProviderRequestId,
              latestUsage
            );
          })();
          return stopPromise;
        },
        getUsage: () => latestUsage,
        cancel: () => {
          if (!cancelPromise) {
            cancelPromise = Promise.resolve().then(() => {
              handleCancel();
              removeParentAbort();
            });
          }
          return cancelPromise;
        },
        onEvent: listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };

      return readyPromise.then(() => providerSession);
    },
  };
};
