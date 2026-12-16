import type {
  EmbeddingAdapterRequest,
  EmbeddingAdapterRequestInput,
  EmbeddingAdapterResponseContext,
  EmbeddingProviderAdapter,
} from './embeddingProviderAdapter';
import { parseEmbeddingProviderError } from './embeddingProviderError';
import type {
  GenerateEmbeddingBatchResult,
  GenerateEmbeddingResult,
} from './embeddingTypes';

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const parseUsage = (
  /** 中文：Provider 返回的原始响应体，用于读取可靠的评估 token 数量。 */
  body: Record<string, unknown>
): GenerateEmbeddingResult['usage'] => {
  if (!isFiniteNumber(body.prompt_eval_count)) {
    return undefined;
  }
  // 中文：0 也是 Provider 明确报告的值，只有字段缺失时才表示未知。
  const promptTokens = isFiniteNumber(body.prompt_eval_count)
    ? Math.max(0, body.prompt_eval_count)
    : undefined;
  if (promptTokens === undefined) {
    return undefined;
  }
  return {
    unit: 'token' as const,
    quantity: promptTokens,
    inputQuantity: promptTokens,
    outputQuantity: 0,
  };
};

const parseVector = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter(isFiniteNumber) : [];

const parseOllamaResponse = (
  payload: unknown,
  context: EmbeddingAdapterResponseContext
): GenerateEmbeddingResult | GenerateEmbeddingBatchResult | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const body = payload as Record<string, unknown>;
  const usage = parseUsage(body);
  if (context.isBatch) {
    const embeddings = Array.isArray(body.embeddings)
      ? body.embeddings.map(parseVector)
      : [];
    if (
      embeddings.length === 0 ||
      embeddings.some(vector => vector.length === 0)
    ) {
      return null;
    }
    return { embeddings, usage };
  }
  const vector = parseVector(body.embedding);
  if (vector.length === 0) {
    return null;
  }
  return {
    embedding: vector,
    usage,
  };
};

/** 创建 Ollama Embedding 协议适配器。 */
export const createOllamaEmbeddingAdapter = (): EmbeddingProviderAdapter => ({
  providerId: 'ollama',
  requiresApiKey: false,
  failurePolicy: 'degrade_to_empty',
  buildRequest: (
    input: EmbeddingAdapterRequestInput
  ): EmbeddingAdapterRequest => {
    const isBatch = Array.isArray(input.text);
    return {
      endpoint: `${input.baseUrl.trim().replace(/\/+$/, '')}${
        isBatch ? '/api/embed' : '/api/embeddings'
      }`,
      payload: isBatch
        ? { model: input.model, input: input.text }
        : { model: input.model, prompt: input.text },
      headers: {
        'Content-Type': 'application/json',
        ...(input.headers ?? {}),
      },
    };
  },
  parseResponse: parseOllamaResponse,
  parseError: parseEmbeddingProviderError,
});
