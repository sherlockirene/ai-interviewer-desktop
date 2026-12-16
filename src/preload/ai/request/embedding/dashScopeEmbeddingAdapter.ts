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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const parseVector = (value: unknown): number[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is number =>
          typeof item === 'number' && Number.isFinite(item)
      )
    : [];

const parseDashScopeResponse = (
  /** 中文：DashScope Native 接口返回的原始响应体。 */
  payload: unknown,
  /** 中文：公共 Embedding 执行层传入的单条或批量响应上下文。 */
  context: EmbeddingAdapterResponseContext
): GenerateEmbeddingResult | GenerateEmbeddingBatchResult | null => {
  if (!isRecord(payload) || !isRecord(payload.output)) {
    return null;
  }
  const items = Array.isArray(payload.output.embeddings)
    ? payload.output.embeddings
    : [];
  const vectors = items.map(item =>
    isRecord(item) ? parseVector(item.embedding) : []
  );
  if (vectors.length === 0 || vectors.some(vector => vector.length === 0)) {
    return null;
  }
  const usage = parseEmbeddingUsage(payload);
  if (context.isBatch) {
    return { embeddings: vectors, usage };
  }
  return { embedding: vectors[0] ?? [], usage };
};

/** 创建使用 DashScope Native 文本向量接口的 Provider 适配器。 */
export const createDashScopeEmbeddingAdapter =
  (): EmbeddingProviderAdapter => ({
    providerId: 'aliyun',
    requiresApiKey: true,
    failurePolicy: 'throw',
    buildRequest: (
      /** 中文：公共层传入的模型、文本、原生 Base URL 与认证请求头。 */
      input: EmbeddingAdapterRequestInput
    ): EmbeddingAdapterRequest => ({
      endpoint: `${input.baseUrl.trim().replace(/\/+$/, '')}/services/embeddings/text-embedding/text-embedding`,
      payload: {
        model: input.model,
        input: {
          texts:
            typeof input.text === 'string' ? [input.text] : [...input.text],
        },
        parameters: { output_type: 'dense' },
      },
      headers: {
        'Content-Type': 'application/json',
        ...(input.headers ?? {}),
      },
    }),
    parseResponse: parseDashScopeResponse,
    parseError: parseEmbeddingProviderError,
  });
