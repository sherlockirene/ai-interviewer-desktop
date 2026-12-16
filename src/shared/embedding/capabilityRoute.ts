// Embedding 设置选择与公共执行层之间的不可变路由契约。
import type { AiCapabilityRoute } from 'shared/ai/capabilityRoute';

/** 中文：Embedding 路由固定属于 embedding 能力域，Provider 协议留在 Adapter。 */
export type EmbeddingCapabilityRoute = AiCapabilityRoute & {
  /** 中文：本次请求所属的 Embedding 能力域。 */
  domain: 'embedding';
  /** 中文：设置层最终选定的 Embedding Provider。 */
  providerId: string;
  /** 中文：本次请求使用 BYOK 直连还是 Server 计费来源。 */
  source: 'byok' | 'server';
  /** 中文：本次请求最终使用的 Embedding 模型。 */
  model: string;
  /** 中文：BYOK 路由冻结的安全存储档案 ID；Server 路由不携带。 */
  secretsProfileId?: string;
  /** 中文：BYOK 路由冻结的具体安全凭据 ID；不包含明文密钥。 */
  credentialId?: string;
  /** 中文：本次请求最终使用的 Provider 或控制面绑定地址。 */
  baseUrl: string;
};

/** 中文：生成 Embedding 选择的稳定身份，供执行、Debug 和元数据复用。 */
export const createEmbeddingCapabilitySelectionKey = (
  /** 中文：本次请求最终使用的 Provider 标识。 */
  providerId: string,
  /** 中文：本次请求最终使用的 BYOK 或 Server 来源。 */
  source: EmbeddingCapabilityRoute['source'],
  /** 中文：本次请求最终使用的模型标识。 */
  model: string
): string => ['embedding', providerId, source, model].join(':');
