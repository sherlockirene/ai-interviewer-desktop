import type { MeteredOperationDescriptor } from 'preload/controlPlane/metered/meteredOperationDescriptor';

export type CreateEmbeddingOperationDescriptorInput = {
  /** 中文：本次 Embedding 请求选择的 Provider。 */
  providerId: string;
  /** 中文：本次 Embedding 请求使用的模型。 */
  model: string;
  /** 中文：本次请求是否由 Server 控制面负责计费。 */
  isServerManaged: boolean;
  /** 中文：输入文本的 token 估算，用于 Server 预留或本地遥测。 */
  estimatedInputTokens: number;
  /** 中文：授权阶段使用的请求摘要初始值。 */
  requestDigest?: string;
  /** 中文：Server 预留的有效期，缺省使用 Embedding 的默认值。 */
  reserveExpiresInSeconds?: number;
};

/** 创建 Embedding 使用的公共能力描述，不包含任何 Provider 协议细节。 */
export const createEmbeddingOperationDescriptor = (
  input: CreateEmbeddingOperationDescriptorInput
): MeteredOperationDescriptor => ({
  domain: 'embedding',
  providerType: 'EMBEDDING',
  providerId: input.providerId,
  operation: 'generate_embedding',
  model: input.model,
  mode: 'direct',
  isServerManaged: input.isServerManaged,
  reserve: {
    estimatedInputTokens: input.estimatedInputTokens,
    estimatedOutputTokens: 0,
    expiresInSeconds: input.reserveExpiresInSeconds ?? 300,
    idempotencyKeyPrefix: 'embedding-reserve',
  },
  authorize: {
    requestDigest: input.requestDigest ?? 'pending',
  },
});
