import type { GenerateEmbeddingResult } from './embeddingTypes';

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** 中文：读取 OpenAI-compatible 与 DashScope Native 共用的 token 用量字段。 */
export const parseEmbeddingUsage = (
  /** 中文：Provider 返回的原始响应体，用于读取可靠的 token 字段。 */
  body: Record<string, unknown>
): GenerateEmbeddingResult['usage'] => {
  const usage = body.usage as Record<string, unknown> | undefined;
  const inputTokens = isFiniteNumber(usage?.prompt_tokens)
    ? Math.max(0, usage.prompt_tokens)
    : undefined;
  const reportedTotalTokens = isFiniteNumber(usage?.total_tokens)
    ? Math.max(0, usage.total_tokens)
    : undefined;
  if (inputTokens === undefined && reportedTotalTokens === undefined) {
    return undefined;
  }
  const totalTokens = reportedTotalTokens ?? inputTokens;
  if (totalTokens === undefined) {
    return undefined;
  }
  return {
    unit: 'token' as const,
    quantity: totalTokens,
    inputQuantity: inputTokens,
    outputQuantity: 0,
  };
};
