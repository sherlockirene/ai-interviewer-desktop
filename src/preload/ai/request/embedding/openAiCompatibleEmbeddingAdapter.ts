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
import { parseEmbeddingUsage } from './embeddingUsage';

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const parseVector = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter(isFiniteNumber) : [];

const parseCompatibleResponse = (
  payload: unknown,
  context: EmbeddingAdapterResponseContext
): GenerateEmbeddingResult | GenerateEmbeddingBatchResult | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const body = payload as Record<string, unknown>;
  const data = Array.isArray(body.data) ? body.data : [];
  const vectors = data.map(item =>
    item && typeof item === 'object'
      ? parseVector((item as Record<string, unknown>).embedding)
      : []
  );
  if (vectors.length === 0 || vectors.some(vector => vector.length === 0)) {
    return null;
  }
  const usage = parseEmbeddingUsage(body);
  if (context.isBatch) {
    return { embeddings: vectors, usage };
  }
  return {
    embedding: vectors[0] ?? [],
    usage,
  };
};

/** 创建使用 OpenAI-compatible Embedding 协议的 Provider 适配器。 */
export const createOpenAiCompatibleEmbeddingAdapter = (
  /** 中文：明确注册的 Provider 标识，例如 openai 或 aliyun。 */
  providerId: string
): EmbeddingProviderAdapter => ({
  providerId,
  requiresApiKey: true,
  failurePolicy: 'throw',
  buildRequest: (
    input: EmbeddingAdapterRequestInput
  ): EmbeddingAdapterRequest => ({
    endpoint: `${input.baseUrl.trim().replace(/\/+$/, '')}/embeddings`,
    payload: { model: input.model, input: input.text },
    headers: {
      'Content-Type': 'application/json',
      ...(input.headers ?? {}),
    },
  }),
  parseResponse: parseCompatibleResponse,
  parseError: parseEmbeddingProviderError,
});
