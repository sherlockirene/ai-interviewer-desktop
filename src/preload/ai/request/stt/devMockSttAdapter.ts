import type {
  SttProviderResult as LegacySttProviderResult,
  SttAudioInput,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';

import {
  DEV_MOCK_STT_PROVIDER_ID,
  DEV_MOCK_STT_SERVICE_ID,
} from './devMockSttConstants';
import {
  type DevMockSttWebSocketAdapterOptions,
  createDevMockSttWebSocketStreamingAdapter,
} from './devMockSttWebSocketAdapter';
import type {
  SttProviderExecutionInput,
  SttProviderResult,
} from './sttExecutionTypes';
import type {
  SttProviderSession,
  SttProviderSessionEvent,
  SttStreamingProviderAdapter,
} from './sttProviderAdapter';
import type {
  SttProviderRuntimeRegistration,
  SttServerSessionFactory,
} from './sttProviderRegistry';
import { normalizeSttProviderResult } from './sttResultNormalizer';

export {
  DEV_MOCK_STT_PROVIDER_ID,
  DEV_MOCK_STT_SERVICE_ID,
} from './devMockSttConstants';

/** 中文：开发 Mock 通过自身注册描述接入公共 STT Registry。 */
export const createDevMockSttRuntimeRegistration = (input: {
  /** 中文：开发 Mock 的云端长连接协议适配器。 */
  streamingAdapter: SttStreamingProviderAdapter;
  /** 中文：开发 Mock 的 Server 长会话计费工厂。 */
  serverSessionFactory: SttServerSessionFactory;
}): SttProviderRuntimeRegistration => ({
  /** 中文：开发 Mock 的 Provider 标识。 */
  providerId: DEV_MOCK_STT_PROVIDER_ID,
  entry: {
    services: [
      {
        /** 中文：开发 Mock 的长连接 Service 标识。 */
        serviceId: DEV_MOCK_STT_SERVICE_ID,
        /** 中文：开发 Mock 的云端长连接协议适配器。 */
        streamingAdapter: input.streamingAdapter,
        /** 中文：开发 Mock 的 Server 计费工厂。 */
        serverSessionFactory: input.serverSessionFactory,
      },
    ],
  },
});

/** 中文：mock STT 服务返回的事件类型。 */
type DevMockSttEvent = {
  /** 中文：模拟云端长连接事件名称。 */
  event?: string;
  /** 中文：本次 mock 会话唯一标识。 */
  session_id?: string;
  /** 中文：模拟 Provider 原生请求标识。 */
  provider_request_id?: string;
  /** 中文：当前分段的识别文本。 */
  text?: string;
  /** 中文：当前识别分段的稳定编号。 */
  segment_id?: unknown;
  /** 中文：当前识别分段的修订版本。 */
  revision?: unknown;
  /** 中文：当前分段是否已经完成一句话。 */
  sentence_end?: boolean;
  /** 中文：累计使用时长，单位为秒。 */
  usage_seconds?: number;
  /** 中文：Provider 失败时的稳定错误码。 */
  error_code?: string;
};

/** 中文：mock 创建会话的响应结构。 */
type DevMockSttSessionResponse = {
  /** 中文：后续音频、事件和停止请求使用的会话标识。 */
  session_id?: unknown;
  /** 中文：Provider 原生请求标识。 */
  provider_request_id?: unknown;
};

/** 中文：mock 停止会话的最终响应结构。 */
type DevMockSttStopResponse = {
  /** 中文：最终识别文本。 */
  text?: unknown;
  /** 中文：最终文本所属的稳定分段编号。 */
  segment_id?: unknown;
  /** 中文：最终文本所属分段的修订版本。 */
  revision?: unknown;
  /** 中文：Provider 原生请求标识。 */
  provider_request_id?: unknown;
  /** 中文：本次会话累计使用时长，单位为秒。 */
  usage_seconds?: unknown;
};

/** 中文：mock 音频片段已接收后的累计用量响应。 */
type DevMockSttAudioResponse = {
  /** 中文：服务端已经接收的累计使用时长，单位为秒。 */
  usage_seconds?: unknown;
};

const asNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const text = value.trim();
  return text.length > 0 ? text : undefined;
};

const asPositiveNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;

const asPositiveInteger = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : undefined;

const toSegmentIdentity = (
  /** 中文：mock Provider 事件或停止响应中的分段字段。 */
  event: Pick<DevMockSttEvent, 'segment_id' | 'revision'> &
    Partial<Pick<DevMockSttEvent, 'session_id'>>,
  /** 中文：公共会话创建后冻结的服务端会话标识。 */
  expectedSessionId: string
): SttTranscriptSegmentIdentity | undefined => {
  const segmentId = asPositiveInteger(event.segment_id);
  if (segmentId === undefined) {
    return undefined;
  }
  const eventSessionId = asNonEmptyString(event.session_id);
  if (eventSessionId && eventSessionId !== expectedSessionId) {
    return undefined;
  }
  const revision = asPositiveInteger(event.revision);
  return {
    /** 中文：统一使用创建会话时确认的公共会话身份。 */
    sessionId: expectedSessionId,
    /** 中文：保留 Provider 归一化后的稳定分段编号。 */
    segmentId,
    ...(revision !== undefined ? { revision } : {}),
  };
};

const createMockProviderError = (
  /** 中文：mock HTTP 或 SSE 失败的稳定原因。 */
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

const resolveEndpoint = (
  /** 中文：公共 egress 授权和 Provider 请求上下文。 */
  input: SttProviderExecutionInput
): string => {
  const binding = input.context.authorize?.binding;
  const endpoint = binding?.endpoint?.trim().replace(/\/+$/, '');
  if (!endpoint || binding?.path !== '/sessions') {
    throw {
      code: 'provider_not_configured',
      reason: 'stt_mock_egress_binding_missing',
    };
  }
  return endpoint;
};

const mergeHeaders = (
  /** 中文：公共 egress 交给 Adapter 的授权请求头。 */
  input: SttProviderExecutionInput,
  /** 中文：本次 mock HTTP 请求额外需要的请求头。 */
  extra: Record<string, string> = {}
): Record<string, string> => ({
  ...input.context.authorize?.providerAuth.headers,
  ...extra,
});

const parseJsonResponse = async <T>(
  /** 中文：mock Provider endpoint 返回的 HTTP 响应。 */
  response: Response,
  /** 中文：失败日志和错误提示使用的请求阶段。 */
  stage: string
): Promise<T> => {
  const body = (await response.json().catch(() => null)) as T | null;
  if (!response.ok || body === null) {
    throw createMockProviderError(`stt_mock_${stage}_${response.status}`);
  }
  return body;
};

const createEventParser = (input: {
  /** 中文：收到一条完整 SSE 事件时的归一化处理回调。 */
  onEvent: (event: DevMockSttEvent) => void;
}) => {
  let eventName = '';
  let dataLines: string[] = [];
  /** 中文：保留网络分片末尾未完成的一行，避免 SSE 被跨 chunk 截断。 */
  let lineBuffer = '';

  const dispatch = () => {
    if (dataLines.length === 0) {
      eventName = '';
      return;
    }
    const data = dataLines.join('\n');
    dataLines = [];
    try {
      const event = JSON.parse(data) as DevMockSttEvent;
      input.onEvent({ ...event, event: event.event ?? eventName });
    } catch {
      // 中文：单条损坏的 mock 事件不应把原始 JSON 泄漏到业务层。
    }
    eventName = '';
  };

  const processLine = (rawLine: string): void => {
    const line = rawLine.replace(/\r$/, '');
    if (line.length === 0) {
      dispatch();
    } else if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trimStart());
    }
  };

  return {
    /** 中文：向解析器追加一段可能包含半行 SSE 的文本。 */
    push: (chunk: string) => {
      lineBuffer += chunk;
      const lines = lineBuffer.split('\n');
      lineBuffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        processLine(rawLine);
      }
    },
    /** 中文：流结束时处理没有额外空行的最后一帧。 */
    finish: () => {
      if (lineBuffer.length > 0) {
        processLine(lineBuffer);
        lineBuffer = '';
      }
      dispatch();
    },
  };
};

const toUsage = (seconds: unknown): SttProviderResult['usage'] | undefined => {
  const value = asPositiveNumber(seconds);
  return value === undefined ? undefined : { seconds: value };
};

/**
 * File Size and Split Recommendation
 *
 * 本文件保留 HTTP/SSE 兼容适配器和 Mock 运行时注册入口。WebSocket 协议
 * 已拆到 devMockSttWebSocketAdapter 与 devMockSttWebSocketProtocol；如果后续
 * 再增加第三种传输，应继续按传输协议拆分，公共入口保持在本文件导出。
 */
const createDevMockSttHttpStreamingAdapter =
  (): SttStreamingProviderAdapter => ({
    /** 中文：该协议 Adapter 绑定的 Provider 标识。 */
    providerId: DEV_MOCK_STT_PROVIDER_ID,
    open: async input => {
      const endpoint = resolveEndpoint(input);
      const headers = mergeHeaders(input, {
        'content-type': 'application/json',
      });
      const createResponse = await fetch(`${endpoint}/sessions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          /** 中文：沿用设置层冻结的 STT 模型。 */
          model: input.request.route.model,
          /** 中文：沿用请求启动时冻结的识别语言。 */
          language: input.request.route.language,
        }),
        signal: input.context.signal,
      });
      const created = await parseJsonResponse<DevMockSttSessionResponse>(
        createResponse,
        'create_session'
      );
      const sessionId = asNonEmptyString(created.session_id);
      const providerRequestId = asNonEmptyString(created.provider_request_id);
      if (!sessionId) {
        throw createMockProviderError('stt_mock_session_id_missing');
      }

      const eventAbortController = new AbortController();
      const onParentAbort = () => eventAbortController.abort();
      if (input.context.signal?.aborted) {
        eventAbortController.abort();
      } else {
        input.context.signal?.addEventListener('abort', onParentAbort, {
          once: true,
        });
      }

      const listeners = new Set<(event: SttProviderSessionEvent) => void>();
      let closed = false;
      /** 中文：已经交付过的最终事件身份，避免 stop 响应重复交付。 */
      const deliveredFinalKeys = new Set<string>();
      let failed = false;
      let latestText = '';
      let latestUsage: SttProviderResult['usage'] | undefined;
      let latestProviderRequestId = providerRequestId;
      let latestSegmentIdentity: SttTranscriptSegmentIdentity | undefined;

      const emit = (event: SttProviderSessionEvent): void => {
        for (const listener of listeners) {
          try {
            listener(event);
          } catch {
            // 中文：业务订阅者异常不能阻断其他订阅者或公共会话收口。
          }
        }
      };

      const emitFinal = (
        /** 中文：当前分段最终可交付的完整文本。 */
        text: string,
        /** 中文：最终事件携带的累计用量。 */
        usage?: SttProviderResult['usage'],
        /** 中文：最终事件所属的稳定分段身份。 */
        segmentIdentity?: SttTranscriptSegmentIdentity
      ) => {
        const normalizedText = asNonEmptyString(text);
        if (!normalizedText) {
          return;
        }
        const finalKey = segmentIdentity
          ? `segment:${segmentIdentity.segmentId}`
          : `text:${normalizedText}`;
        if (deliveredFinalKeys.has(finalKey)) {
          return;
        }
        deliveredFinalKeys.add(finalKey);
        latestText = normalizedText;
        latestUsage = usage ?? latestUsage;
        emit({
          phase: 'final',
          text: normalizedText,
          ...(latestUsage ? { usage: latestUsage } : {}),
          ...(latestProviderRequestId
            ? { providerRequestId: latestProviderRequestId }
            : {}),
          ...(segmentIdentity ? { segmentIdentity } : {}),
        });
      };

      const handleProviderEvent = (event: DevMockSttEvent): void => {
        const eventProviderRequestId = asNonEmptyString(
          event.provider_request_id
        );
        if (eventProviderRequestId) {
          latestProviderRequestId = eventProviderRequestId;
        }
        const usage = toUsage(event.usage_seconds);
        if (usage) {
          latestUsage = usage;
        }
        if (event.event === 'result-generated') {
          const text = asNonEmptyString(event.text);
          if (!text) {
            return;
          }
          const segmentIdentity = toSegmentIdentity(event, sessionId);
          if (segmentIdentity) {
            latestSegmentIdentity = segmentIdentity;
          }
          latestText = text;
          if (event.sentence_end) {
            emitFinal(text, usage, segmentIdentity ?? latestSegmentIdentity);
          } else {
            emit({
              phase: 'partial',
              text,
              ...(usage ? { usage } : {}),
              ...(latestProviderRequestId
                ? { providerRequestId: latestProviderRequestId }
                : {}),
              ...(segmentIdentity ? { segmentIdentity } : {}),
            });
          }
          return;
        }
        if (event.event === 'task-failed') {
          closed = true;
          failed = true;
          emit({
            phase: 'failed',
            text: '',
            ...(latestUsage ? { usage: latestUsage } : {}),
            errorCode: event.error_code ?? 'stt_mock_provider_failed',
            ...(latestProviderRequestId
              ? { providerRequestId: latestProviderRequestId }
              : {}),
          });
          eventAbortController.abort();
          return;
        }
        if (event.event === 'task-finished') {
          closed = true;
          eventAbortController.abort();
        }
      };

      const eventsResponse = await fetch(
        `${endpoint}/sessions/${encodeURIComponent(sessionId)}/events`,
        {
          method: 'GET',
          headers: mergeHeaders(input),
          signal: eventAbortController.signal,
        }
      );
      const eventStream = eventsResponse.body;
      if (!eventsResponse.ok || !eventStream) {
        throw createMockProviderError(
          `stt_mock_events_${eventsResponse.status}`
        );
      }

      const eventLoop = (async () => {
        const parser = createEventParser({ onEvent: handleProviderEvent });
        const reader = eventStream.getReader();
        const decoder = new TextDecoder();
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) {
              parser.finish();
              return;
            }
            parser.push(decoder.decode(chunk.value, { stream: true }));
          }
        } catch (error) {
          if (!eventAbortController.signal.aborted && !closed) {
            closed = true;
            failed = true;
            emit({
              phase: 'failed',
              text: '',
              errorCode: 'stt_mock_events_failed',
              ...(latestProviderRequestId
                ? { providerRequestId: latestProviderRequestId }
                : {}),
            });
          }
          if (!eventAbortController.signal.aborted) {
            throw error;
          }
        }
      })();
      void eventLoop.catch(() => undefined);

      const baseSessionPath = `${endpoint}/sessions/${encodeURIComponent(sessionId)}`;
      const providerSession: SttProviderSession = {
        sendAudio: async (audio: SttAudioInput) => {
          if (closed || eventAbortController.signal.aborted) {
            throw createMockProviderError('stt_mock_session_closed');
          }
          const response = await fetch(`${baseSessionPath}/audio`, {
            method: 'POST',
            headers: mergeHeaders(input, {
              'content-type': 'application/octet-stream',
            }),
            body: audio.audio as BodyInit,
            signal: input.context.signal,
          });
          const accepted = await parseJsonResponse<DevMockSttAudioResponse>(
            response,
            'send_audio'
          );
          latestUsage = toUsage(accepted.usage_seconds) ?? latestUsage;
        },
        stop: async () => {
          if (closed && failed) {
            throw createMockProviderError('stt_mock_session_closed');
          }
          if (!closed) {
            const response = await fetch(`${baseSessionPath}/stop`, {
              method: 'POST',
              headers: mergeHeaders(input),
              signal: input.context.signal,
            });
            const stopped = await parseJsonResponse<DevMockSttStopResponse>(
              response,
              'stop_session'
            );
            const text = asNonEmptyString(stopped.text) ?? latestText;
            latestProviderRequestId =
              asNonEmptyString(stopped.provider_request_id) ??
              latestProviderRequestId;
            latestUsage = toUsage(stopped.usage_seconds) ?? latestUsage;
            const stopSegmentIdentity = toSegmentIdentity(
              {
                segment_id: stopped.segment_id,
                revision: stopped.revision,
              },
              sessionId
            );
            latestSegmentIdentity =
              stopSegmentIdentity ?? latestSegmentIdentity;
            emitFinal(text, latestUsage, latestSegmentIdentity);
            closed = true;
            eventAbortController.abort();
          }
          return {
            value: normalizeSttProviderResult(input.request.audio, {
              text: latestText,
              ...(latestProviderRequestId
                ? { providerRequestId: latestProviderRequestId }
                : {}),
              ...(latestUsage?.seconds
                ? { usageSeconds: latestUsage.seconds }
                : {}),
            } satisfies LegacySttProviderResult),
            ...(latestProviderRequestId
              ? { providerRequestId: latestProviderRequestId }
              : {}),
            ...(latestUsage ? { usage: latestUsage } : {}),
          };
        },
        getUsage: () => latestUsage,
        cancel: async () => {
          if (closed) {
            return;
          }
          closed = true;
          eventAbortController.abort();
          input.context.signal?.removeEventListener('abort', onParentAbort);
          await fetch(`${baseSessionPath}`, {
            method: 'DELETE',
            headers: mergeHeaders(input),
          }).catch(() => undefined);
        },
        onEvent: listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };

      return providerSession;
    },
  });

/**
 * 创建开发环境 Mock STT 长连接 Adapter。
 *
 * 传输方式由 Server 授权返回的绑定路径决定；HTTP/SSE 与 WebSocket
 * 只由各自协议 Adapter 负责，公共 STT 会话和计费链不分叉。
 */
export const createDevMockSttStreamingAdapter = (
  /** 中文：可替换的 WebSocket 连接依赖，供测试验证传输选择。 */
  options: DevMockSttWebSocketAdapterOptions = {}
): SttStreamingProviderAdapter => {
  const httpAdapter = createDevMockSttHttpStreamingAdapter();
  const webSocketAdapter = createDevMockSttWebSocketStreamingAdapter(options);
  return {
    /** 中文：Mock 的 Provider 身份在两种传输下保持一致。 */
    providerId: DEV_MOCK_STT_PROVIDER_ID,
    open: input => {
      /**
       * 中文：Server 授权绑定才是本次请求实际获得的厂商传输入口；
       * Route 不得决定底层传输协议，避免设置层和协议层重新耦合。
       */
      const useWebSocket = input.context.authorize?.binding?.path === '/ws';
      return useWebSocket
        ? webSocketAdapter.open(input)
        : httpAdapter.open(input);
    },
  };
};
