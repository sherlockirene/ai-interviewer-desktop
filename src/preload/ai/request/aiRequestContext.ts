import type { ProviderRequestIdSource } from '../controlPlane/controlPlanePayloadBuilder';

/**
 * 中文：一次 LLM 出站请求冻结后的控制面上下文。
 *
 * 该类型只描述请求身份、授权结果和诊断信息，不包含任何 report、settle
 * 或 cancel 的执行函数；计费动作统一由公共 MeteredControlPlane 负责。
 */
export type ActiveRequestContext = {
  /** 中文：控制面创建的用量意图标识。 */
  usageIntentId: string;
  /** 中文：控制面返回的链路追踪标识。 */
  traceId: string;
  /** 中文：实际出站 Provider 标识。 */
  provider: string;
  /** 中文：计费平台使用的能力类型。 */
  providerType: 'LLM';
  /** 中文：控制面授权时绑定的 Provider 标识。 */
  providerId: string;
  /** 中文：能力域内的稳定操作名称。 */
  operation: string;
  /** 中文：Provider 请求执行模式。 */
  mode: string;
  /** 中文：客户端生成的本次请求链路标识。 */
  clientTraceId: string;
  /** 中文：控制面授权绑定的请求摘要。 */
  requestDigest: string;
  /** 中文：Provider 原生请求标识；缺失时不伪造。 */
  providerRequestId?: string;
  /** 中文：Provider 请求标识的真实来源。 */
  providerRequestIdSource?: ProviderRequestIdSource;
  /** 中文：控制面签发的出站票据。 */
  egressTicket?: string;
  /** 中文：控制面签发的请求 nonce。 */
  egressNonce?: string;
  /** 中文：出站票据过期时间。 */
  egressExpiresAt?: string;
  /** 中文：控制面下发给 Provider 的认证请求头。 */
  egressProviderHeaders?: Record<string, string>;
  /** 中文：控制面下发给 Provider 的认证查询参数。 */
  egressProviderQuery?: Record<string, string>;
  /** 中文：控制面下发的 Provider 请求地址。 */
  egressBindingEndpoint?: string;
  /** 中文：请求被用户、超时或同作用域新请求取消的原因。 */
  cancelReason?: 'user_interrupt' | 'timeout' | 'superseded';
};
