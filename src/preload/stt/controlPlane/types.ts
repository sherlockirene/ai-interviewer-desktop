// Shared types for Tencent STT control-plane lifecycle modules.
import type { TencentSttOperation } from './sttMeteringPolicy';

/** 中文：腾讯一句话 HTTP 识别使用的临时凭证。 */
export type TencentTempCredential = {
  /** 中文：腾讯云临时 SecretId。 */
  tmpSecretId: string;
  /** 中文：腾讯云临时 SecretKey。 */
  tmpSecretKey: string;
  /** 中文：腾讯云临时 Token。 */
  token?: string;
  /** 中文：凭证过期时间。 */
  expiredAt: string;
  /** 中文：腾讯云产品服务名。 */
  service: 'asr';
  /** 中文：腾讯云区域。 */
  region: string;
  /** 中文：腾讯云 HTTP API 域名。 */
  endpoint: string;
  /** 中文：腾讯云 HTTP API 操作名。 */
  action: string;
  /** 中文：腾讯云 HTTP API 版本。 */
  version: string;
};

/** 中文：腾讯实时 WebSocket 使用的短期凭证，不携带一句话 HTTP 字段。 */
export type TencentRealtimeCredential = {
  /** 中文：腾讯云应用 ID，拼接实时 WebSocket 路径时必需。 */
  appId: string;
  /** 中文：腾讯云临时 SecretId。 */
  tmpSecretId: string;
  /** 中文：腾讯云临时 SecretKey。 */
  tmpSecretKey: string;
  /** 中文：腾讯云临时 Token；BYOK 长期密钥场景可以为空。 */
  token?: string;
  /** 中文：凭证过期时间。 */
  expiredAt: string;
};

export type SttRequestContext = {
  /** 中文：Server 预留的用量意图标识。 */
  usageIntentId: string;
  /** 中文：控制面返回的链路追踪标识。 */
  traceId: string;
  /** 中文：控制面使用的计费能力类型。 */
  providerType: 'STT';
  /** 中文：控制面使用的 Tencent 计费 Provider 标识。 */
  providerId: typeof TENCENT_BILLING_PROVIDER_ID;
  /** 中文：Tencent 计费操作名称。 */
  operation: TencentSttOperation;
  /** 中文：绑定 Provider 请求内容的摘要。 */
  requestDigest: string;
  /** 中文：控制面签发的一次性出站凭证。 */
  egressTicket: string;
  /** 中文：控制面签发的请求 nonce。 */
  nonce: string;
  /** 中文：出站凭证过期时间。 */
  expiresAt: string;
  /** 中文：本地请求追踪标识。 */
  clientTraceId: string;
  /** 中文：Provider 原生或客户端生成的请求标识。 */
  providerRequestId: string;
};

/** 中文：设置、Registry 和公共执行链使用的 Tencent 运行时标识。 */
export const TENCENT_RUNTIME_PROVIDER_ID = 'tencent-asr' as const;
/** 中文：控制面和计费接口使用的 Tencent Provider 标识。 */
export const TENCENT_BILLING_PROVIDER_ID = 'real-tencent-asr' as const;
