import type { AppError } from 'shared/appError';
import type { GenerateEmbeddingOperationResult } from './embeddingTypes';

export type EmbeddingAdapterRequestInput = {
  /** 中文：本次 Embedding 请求使用的模型。 */
  model: string;
  /** 中文：需要转换为向量的单条文本或一批文本。 */
  text: string | readonly string[];
  /** 中文：Provider 的基础地址，不包含本次操作路径。 */
  baseUrl: string;
  /** 中文：由公共层或控制面提供的认证请求头。 */
  headers?: Record<string, string>;
};

export type EmbeddingAdapterResponseContext = {
  /** 中文：本次响应是否对应批量输入；由公共请求层根据输入形态传入。 */
  isBatch: boolean;
};

export type EmbeddingAdapterRequest = {
  /** 中文：适配器根据 Provider 协议拼出的最终请求地址。 */
  endpoint: string;
  /** 中文：适配器根据 Provider 协议拼出的请求体。 */
  payload: Record<string, unknown>;
  /** 中文：适配器需要发送的认证和内容类型请求头。 */
  headers: Record<string, string>;
};

export type EmbeddingProviderAdapter = {
  /** 中文：明确注册该适配器负责的 Provider 标识。 */
  providerId: string;
  /** 中文：该协议是否必须在 BYOK 请求中携带 API Key。 */
  requiresApiKey: boolean;
  /** 中文：Provider 请求失败时的领域降级策略。 */
  failurePolicy: 'throw' | 'degrade_to_empty';
  /** 中文：把领域输入转换为该 Provider 的请求协议。 */
  buildRequest: (
    input: EmbeddingAdapterRequestInput
  ) => EmbeddingAdapterRequest;
  /** 中文：把 Provider 原始响应解析成 Embedding 领域结果。 */
  parseResponse: (
    payload: unknown,
    context: EmbeddingAdapterResponseContext
  ) => GenerateEmbeddingOperationResult | null;
  /** 中文：把 HTTP 状态映射为统一的 Provider 错误。 */
  parseError: (status: number) => AppError;
};
