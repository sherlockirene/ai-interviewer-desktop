/**
 * 中文：腾讯实时语音识别 WebSocket 协议转换。
 *
 * 本文件只处理 URL、签名和服务端事件解析；连接生命周期与公共 STT
 * 事件交付由 tencentRealtimeSttAdapter 负责。
 */

import { createHmac } from 'node:crypto';

import type { TencentRealtimeCredential } from 'preload/stt/controlPlane/types';

const TENCENT_REALTIME_HOST = 'asr.cloud.tencent.com';
const TENCENT_REALTIME_PATH_PREFIX = '/asr/v2';

/** 中文：腾讯实时 WebSocket 连接使用的临时鉴权参数。 */
export type TencentRealtimeConnectionParams = {
  /** 中文：腾讯云应用 ID，放在 WebSocket 路径中。 */
  appId: string;
  /** 中文：实时识别使用的模型，例如 16k_zh。 */
  engineModelType: string;
  /** 中文：腾讯云 SecretId 或临时 SecretId。 */
  secretId: string;
  /** 中文：腾讯云临时 Token；没有时不加入查询串。 */
  token?: string;
  /** 中文：Unix 秒级签名时间。 */
  timestamp: number;
  /** 中文：凭证和连接有效期截止 Unix 秒。 */
  expired: number;
  /** 中文：腾讯协议要求的随机 nonce。 */
  nonce: number;
  /** 中文：每个实时请求的唯一 voice_id。 */
  voiceId: string;
  /** 中文：音频编码格式，1 表示 PCM。 */
  voiceFormat: number;
  /** 中文：是否启用服务端 VAD。 */
  needVad: number;
  /** 中文：是否过滤空识别结果。 */
  filterEmptyResult: number;
};

/** 中文：腾讯实时协议解析后的服务端事件。 */
export type TencentRealtimeParsedEvent = {
  /** 中文：服务端错误码；0 表示成功。 */
  code: number;
  /** 中文：服务端错误消息。 */
  message?: string;
  /** 中文：腾讯 voice_id，也是本次 Provider 请求标识。 */
  voiceId?: string;
  /** 中文：结果类型；0/1 为 partial，2 为 final。 */
  sliceType?: number;
  /** 中文：当前识别分段编号。 */
  segmentId?: number;
  /** 中文：当前分段文本快照。 */
  text?: string;
  /** 中文：服务端是否确认整个实时请求结束。 */
  final: boolean;
  /** 中文：未改写的腾讯事件，仅用于诊断。 */
  raw: unknown;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
};

const asFiniteNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** 中文：按腾讯文档要求对查询参数做稳定排序和 URL 编码。 */
const createTencentRealtimeSignText = (
  /** 中文：腾讯云 AppID，仅拼接到 URL 路径，不作为查询参数。 */
  appId: string,
  /** 中文：不包含 signature 的腾讯实时查询参数。 */
  params: Readonly<Record<string, string>>
): string => {
  const query = Object.keys(params)
    .sort()
    .map(key => `${key}=${encodeURIComponent(params[key] ?? '')}`)
    .join('&');
  return `${TENCENT_REALTIME_HOST}${TENCENT_REALTIME_PATH_PREFIX}/${appId}?${query}`;
};

/** 中文：创建腾讯实时 WebSocket 所需的原始 HMAC-SHA1 Base64 签名。 */
export const createTencentRealtimeSignature = (input: {
  /** 中文：腾讯云 AppID，参与路径签名但不出现在查询参数中。 */
  appId: string;
  /** 中文：用于 HMAC-SHA1 的腾讯 SecretKey。 */
  secretKey: string;
  /** 中文：不包含 signature 的查询参数。 */
  params: Readonly<Record<string, string>>;
}): string => {
  const signText = createTencentRealtimeSignText(input.appId, input.params);
  return createHmac('sha1', input.secretKey).update(signText).digest('base64');
};

/** 中文：构造 Tencent 实时识别 WebSocket 地址和签名查询参数。 */
export const createTencentRealtimeWebSocketUrl = (input: {
  /** 中文：腾讯实时临时或 BYOK 凭证。 */
  credential: TencentRealtimeCredential;
  /** 中文：本次使用的识别模型。 */
  engineModelType?: string;
  /** 中文：当前时间，单位为毫秒；测试时固定该值。 */
  now?: number;
  /** 中文：连接随机数；测试时固定该值。 */
  nonce?: number;
  /** 中文：本次连接唯一 voice_id；测试时固定该值。 */
  voiceId?: string;
}): string => {
  const nowMs = input.now ?? Date.now();
  const timestamp = Math.floor(nowMs / 1000);
  const expiredAtMs = Date.parse(input.credential.expiredAt);
  const credentialExpired = Number.isFinite(expiredAtMs)
    ? Math.floor(expiredAtMs / 1000)
    : timestamp + 1_800;
  const params: Record<string, string> = {
    engine_model_type: input.engineModelType?.trim() || '16k_zh',
    expired: String(Math.max(timestamp + 1, credentialExpired)),
    filter_empty_result: '1',
    needvad: '1',
    nonce: String(input.nonce ?? Math.floor(Math.random() * 1_000_000_000)),
    secretid: input.credential.tmpSecretId,
    timestamp: String(timestamp),
    voice_format: '1',
    voice_id: input.voiceId ?? globalThis.crypto?.randomUUID?.() ?? `voice-${timestamp}`,
  };
  if (input.credential.token) {
    params.token = input.credential.token;
  }
  const signature = createTencentRealtimeSignature({
    appId: input.credential.appId,
    secretKey: input.credential.tmpSecretKey,
    params,
  });
  const query = new URLSearchParams(params);
  return `wss://${TENCENT_REALTIME_HOST}${TENCENT_REALTIME_PATH_PREFIX}/${encodeURIComponent(input.credential.appId)}?${query.toString()}&signature=${encodeURIComponent(signature)}`;
};

/** 中文：解析 Tencent 实时 WebSocket 的 JSON 结果。 */
export const parseTencentRealtimeEvent = (
  /** 中文：WebSocket 文本帧或已解析的腾讯事件。 */
  data: string
): TencentRealtimeParsedEvent | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  const root = asRecord(parsed);
  if (!root) {
    return null;
  }
  const result = asRecord(root.result);
  const code = asFiniteNumber(root.code);
  if (code === undefined) {
    return null;
  }
  const sliceType = asFiniteNumber(result?.slice_type);
  const segmentId = asFiniteNumber(result?.index);
  return {
    code,
    ...(asString(root.message) ? { message: asString(root.message) } : {}),
    ...(asString(root.voice_id) ? { voiceId: asString(root.voice_id) } : {}),
    ...(sliceType !== undefined ? { sliceType } : {}),
    ...(segmentId !== undefined ? { segmentId } : {}),
    ...(asString(result?.voice_text_str)
      ? { text: asString(result?.voice_text_str) }
      : {}),
    final: root.final === 1 || root.final === true,
    raw: parsed,
  };
};

export const TENCENT_REALTIME_HOSTNAME = TENCENT_REALTIME_HOST;
