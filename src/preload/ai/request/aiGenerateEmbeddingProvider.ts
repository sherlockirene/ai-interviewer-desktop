import type { MeteredProviderResult } from 'preload/controlPlane/metered/meteredOperationDescriptor';
// Provider helpers for embedding request execution and response parsing.
import type { AppError } from 'shared/appError';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import type { EmbeddingProviderAdapter } from './embedding/embeddingProviderAdapter';
import type { EmbeddingProviderRegistry } from './embedding/embeddingProviderRegistry';
import type { GenerateEmbeddingOperationResult } from './embedding/embeddingTypes';

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/** 中文：把 Registry 缺少 Embedding Adapter 的装配错误转换为公共错误契约。 */
const resolveEmbeddingAdapter = (
  /** 中文：本次冻结路由指定的 Embedding Provider 标识。 */
  providerId: string,
  /** 中文：本次应用实例注入的唯一 Embedding Registry。 */
  providerRegistry: EmbeddingProviderRegistry
): EmbeddingProviderAdapter => {
  try {
    return providerRegistry.resolve(providerId);
  } catch {
    throw {
      /** 中文：未注册 Adapter 时不允许生成可执行能力或进入计费。 */
      code: 'provider_not_configured',
      /** 中文：稳定说明失败发生在运行时能力装配边界。 */
      reason: 'embedding_provider_not_registered',
    } satisfies AppError;
  }
};

/** 中文：读取已注册适配器声明的 BYOK 凭据要求，不复制 Provider 判断。 */
export const embeddingProviderRequiresApiKey = (
  /** 中文：当前 Embedding 请求的 Provider 标识。 */
  providerId: string,
  /** 中文：本次应用实例注入的 Embedding Provider Registry。 */
  providerRegistry: EmbeddingProviderRegistry
): boolean =>
  resolveEmbeddingAdapter(providerId, providerRegistry).requiresApiKey;

export const resolveProviderEndpoint = (input: {
  /** 中文：本次请求已经冻结的 Embedding 路由。 */
  route: Pick<EmbeddingCapabilityRoute, 'providerId'>;
  /** 中文：Provider 的基础地址；由 Route 或 Server 授权绑定提供。 */
  baseUrl: string;
  /** 中文：本次请求是否使用批量 Embedding 协议路径。 */
  isBatch?: boolean;
  /** 中文：Preload 装配根注入的 Embedding Provider Registry。 */
  providerRegistry: EmbeddingProviderRegistry;
}): string =>
  resolveEmbeddingAdapter(
    input.route.providerId,
    input.providerRegistry
  ).buildRequest({
    model: '',
    text: input.isBatch ? [] : '',
    baseUrl: input.baseUrl,
  }).endpoint;

export const appendQuery = (
  url: string,
  query?: Record<string, string>
): string => {
  if (!query || Object.keys(query).length === 0) {
    return url;
  }
  const target = new URL(url);
  for (const [key, value] of Object.entries(query)) {
    target.searchParams.set(key, value);
  }
  return target.toString();
};

const toMeteredUsage = (
  /** 中文：Embedding Adapter 返回的 Provider 原生或估算用量。 */
  usage: GenerateEmbeddingOperationResult['usage']
): MeteredProviderResult<GenerateEmbeddingOperationResult>['usage'] => {
  if (!usage) {
    return undefined;
  }
  return {
    inputTokens: usage.inputQuantity,
    outputTokens: usage.outputQuantity,
    totalTokens: usage.quantity,
  };
};

const isAbortError = (
  /** 中文：需要原样交给公共取消/超时生命周期处理的错误。 */
  error: unknown
): boolean => {
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { __aiTimeout?: unknown }).__aiTimeout === true
  );
};

const readErrorCode = (
  /** 中文：Provider 错误中可安全交给公共层的分类码。 */
  error: unknown
): string | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
};

export const executeEmbeddingProviderCall = async (input: {
  /** 中文：本次请求已经冻结的完整 Embedding 路由。 */
  route: EmbeddingCapabilityRoute;
  /** 中文：Server 授权后覆盖 Route 基础地址的绑定地址。 */
  baseUrl?: string;
  /** 中文：当前能力请求的公共取消或超时信号。 */
  signal?: AbortSignal;
  /** 中文：需要交给 Provider 转换为向量的单条或批量文本。 */
  text: string | readonly string[];
  /** 中文：BYOK 或 Server 控制面提供的认证请求头。 */
  headers?: Record<string, string>;
  /** 中文：控制面授权要求追加到 Provider 地址的查询参数。 */
  query?: Record<string, string>;
  /** 中文：Preload 装配根注入的 Embedding Provider Registry。 */
  providerRegistry: EmbeddingProviderRegistry;
}): Promise<MeteredProviderResult<GenerateEmbeddingOperationResult>> => {
  const adapter = resolveEmbeddingAdapter(
    input.route.providerId,
    input.providerRegistry
  );
  const isBatch = Array.isArray(input.text);
  try {
    const request = adapter.buildRequest({
      model: input.route.model,
      text: input.text,
      baseUrl: input.baseUrl ?? input.route.baseUrl,
      headers: input.headers,
    });
    const endpoint = appendQuery(request.endpoint, input.query);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify(request.payload),
      signal: input.signal,
    });
    let payload: unknown = null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    }
    if (!response.ok) {
      throw adapter.parseError(response.status);
    }
    const parsed = adapter.parseResponse(payload, { isBatch });
    if (!parsed) {
      throw {
        code: 'fatal',
        message: 'Invalid embedding response: missing vector data.',
      } satisfies AppError;
    }
    return {
      value: parsed,
      usage: toMeteredUsage(parsed.usage),
    };
  } catch (error) {
    if (adapter.failurePolicy === 'degrade_to_empty' && !isAbortError(error)) {
      return {
        /** 中文：保留 Ollama 记忆能力的空向量降级结果，并保持批量数量。 */
        value:
          typeof input.text === 'string'
            ? { embedding: [] }
            : { embeddings: input.text.map(() => []) },
        /** 中文：让公共计费生命周期记录 Provider 失败，而不把降级伪装成成功。 */
        finishReason: 'failed',
        /** 中文：保留 Provider 的公共错误分类，供状态栏和 Debug 使用。 */
        errorCode: readErrorCode(error),
      };
    }
    throw error;
  }
};
