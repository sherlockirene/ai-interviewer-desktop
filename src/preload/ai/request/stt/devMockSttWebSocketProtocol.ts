/**
 * 中文：开发 STT Mock WebSocket 的协议边界。
 *
 * 这里仅负责 DashScope 风格信封、URL 和客户端控制帧的转换；会话状态、
 * 取消和公共结果交付由 devMockSttWebSocketAdapter 负责。
 */

import type { SttProviderExecutionInput } from './sttExecutionTypes';

/** 中文：浏览器 WebSocket 的最小可替换端口，测试可注入确定性替身。 */
export type DevMockSttWebSocket = {
  /** 中文：当前连接状态；1 表示 OPEN，3 表示 CLOSED。 */
  readyState: number;
  /** 中文：要求底层二进制帧按 ArrayBuffer 语义接收。 */
  binaryType: string;
  /** 中文：WebSocket 建立成功时触发。 */
  onopen: (() => void) | null;
  /** 中文：收到服务端文本 JSON 事件时触发。 */
  onmessage: ((event: { data: string }) => void) | null;
  /** 中文：底层连接发生传输错误时触发。 */
  onerror: (() => void) | null;
  /** 中文：底层连接关闭时触发。 */
  onclose: (() => void) | null;
  /** 中文：发送控制 JSON 或二进制音频帧。 */
  send: (data: string | Uint8Array) => void;
  /** 中文：关闭底层 WebSocket 连接。 */
  close: (code?: number, reason?: string) => void;
};

/** 中文：创建一个 WebSocket 连接；生产适配器可替换为 Node 原生实现。 */
export type DevMockSttWebSocketFactory = (
  /** 中文：包含短时 egress 查询凭证的 WebSocket URL。 */
  url: string
) => DevMockSttWebSocket;

/** 中文：服务端返回的 DashScope 风格 STT 事件原始结构。 */
export type DevMockSttServerEvent = {
  /** 中文：服务端事件类型和 Provider 请求身份。 */
  header?: {
    task_id?: unknown;
    event?: unknown;
    error_code?: unknown;
    error_message?: unknown;
  };
  /** 中文：识别句子和服务端用量所在的嵌套负载。 */
  payload?: {
    /** 中文：开发 Mock 当前轮确认的幂等编号、文本和分段水位。 */
    turn_id?: unknown;
    text?: unknown;
    segment_id?: unknown;
    output?: {
      sentence?: {
        text?: unknown;
        begin_time?: unknown;
        end_time?: unknown;
        sentence_end?: unknown;
        heartbeat?: unknown;
      };
    };
    /** 中文：最终结果的累计计费用量；中间结果通常为 null。 */
    usage?: { duration?: unknown } | null;
  };
};

/** 中文：适配器消费的协议无关事件字段，保留 raw 供开发诊断。 */
export type DevMockSttParsedEvent = {
  /** 中文：服务端事件类型。 */
  event: string;
  /** 中文：Provider 原生任务标识。 */
  providerRequestId?: string;
  /** 中文：Provider 失败时的稳定错误码。 */
  errorCode?: string;
  /** 中文：当前识别句的文本和句子边界。 */
  sentence?: {
    /** 中文：当前句的文本快照。 */
    text?: string;
    /** 中文：当前句的开始时间，单位为毫秒；用于推导稳定分段身份。 */
    beginTimeMs?: number;
    /** 中文：是否为当前句的最终结果。 */
    sentenceEnd: boolean;
    /** 中文：是否为无文本心跳。 */
    heartbeat: boolean;
  };
  /** 中文：服务端报告的累计使用时长，单位为秒。 */
  usageSeconds?: number;
  /** 中文：未改写的协议事件，仅用于 Debug 观察。 */
  raw: DevMockSttServerEvent;
};

const asString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
};

const asPositiveNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;

const asNonNegativeNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** 中文：把公共 Server 授权绑定转换为 WebSocket 出站地址。 */
export const resolveDevMockSttWebSocketUrl = (
  /** 中文：包含冻结路由、授权绑定和短时查询凭证的公共输入。 */
  input: SttProviderExecutionInput
): string => {
  const binding = input.context.authorize?.binding;
  const endpoint = binding?.endpoint?.trim().replace(/\/+$/, '');
  if (!endpoint || binding?.path !== '/ws') {
    throw {
      code: 'provider_not_configured',
      reason: 'stt_mock_websocket_binding_missing',
    };
  }

  const url = new URL(endpoint.endsWith('/ws') ? endpoint : `${endpoint}/ws`);
  if (url.protocol === 'http:') {
    url.protocol = 'ws:';
  } else if (url.protocol === 'https:') {
    url.protocol = 'wss:';
  }
  for (const [key, value] of Object.entries(
    input.context.authorize?.providerAuth.query ?? {}
  )) {
    url.searchParams.set(key, value);
  }
  return url.toString();
};

/** 中文：构造云端长连接启动控制帧，参数来自已经冻结的 STT 请求。 */
export const createRunTaskMessage = (
  /** 中文：本次请求的公共 STT 输入快照。 */
  input: SttProviderExecutionInput,
  /** 中文：本次 WebSocket 任务的客户端关联 ID。 */
  taskId: string
): string => {
  const mimeType = input.request.audio.mimeType.toLowerCase();
  const format = mimeType.includes('wav')
    ? 'wav'
    : mimeType.includes('mpeg') || mimeType.includes('mp3')
      ? 'mp3'
      : 'pcm';
  const parameters: Record<string, unknown> = {
    /** 中文：沿用设置层冻结的音频采样率。 */
    sample_rate: input.request.audio.format.sampleRate,
    /** 中文：沿用设置层冻结的音频声道数。 */
    channels: input.request.audio.format.channels,
    /** 中文：告知 Mock 发送的是 PCM/WAV 音频帧。 */
    format,
  };
  if (input.request.route.language) {
    /** 中文：DashScope 使用 language_hints 表达可选识别语言。 */
    parameters.language_hints = [input.request.route.language];
  }
  return JSON.stringify({
    header: {
      /** 中文：DashScope 风格的双工任务启动动作。 */
      action: 'run-task',
      /** 中文：所有服务端事件通过该 ID 与本次请求关联。 */
      task_id: taskId,
      /** 中文：duplex 表示启动后继续发送二进制音频帧。 */
      streaming: 'duplex',
    },
    payload: {
      /** 中文：DashScope 音频任务固定使用 audio/asr/recognition 三元组。 */
      task_group: 'audio',
      task: 'asr',
      function: 'recognition',
      /** 中文：沿用设置层冻结的 STT 模型标识。 */
      model: input.request.route.model,
      input: {},
      parameters,
    },
  });
};

/** 中文：构造云端长连接正常结束控制帧。 */
export const createFinishTaskMessage = (
  /** 中文：需要结束的 WebSocket 任务关联 ID。 */
  taskId: string
): string =>
  JSON.stringify({
    header: {
      /** 中文：DashScope 风格的双工任务结束动作。 */
      action: 'finish-task',
      task_id: taskId,
      streaming: 'duplex',
    },
    payload: { input: {} },
  });

/** 中文：把一条服务端 JSON 文本事件解析为 Adapter 可消费的字段。 */
export const parseDevMockSttServerEvent = (
  /** 中文：WebSocket 文本消息中的 JSON 字符串。 */
  data: string
): DevMockSttParsedEvent | null => {
  let raw: DevMockSttServerEvent;
  try {
    const parsed = JSON.parse(data) as unknown;
    const record = asRecord(parsed);
    if (!record) {
      return null;
    }
    raw = record as DevMockSttServerEvent;
  } catch {
    return null;
  }

  const event = asString(raw.header?.event);
  if (!event) {
    return null;
  }
  const output = raw.payload?.output;
  const sentence = output?.sentence;
  const sentenceText = asString(sentence?.text);
  const duration = asPositiveNumber(raw.payload?.usage?.duration);
  const beginTimeMs = asNonNegativeNumber(sentence?.begin_time);
  return {
    event,
    ...(asString(raw.header?.task_id)
      ? { providerRequestId: asString(raw.header?.task_id) }
      : {}),
    ...(asString(raw.header?.error_code)
      ? { errorCode: asString(raw.header?.error_code) }
      : {}),
    ...(sentence
      ? {
          sentence: {
            ...(sentenceText ? { text: sentenceText } : {}),
            ...(beginTimeMs !== undefined ? { beginTimeMs } : {}),
            sentenceEnd: sentence.sentence_end === true,
            heartbeat: sentence.heartbeat === true,
          },
        }
      : {}),
    ...(duration !== undefined ? { usageSeconds: duration } : {}),
    raw,
  };
};
