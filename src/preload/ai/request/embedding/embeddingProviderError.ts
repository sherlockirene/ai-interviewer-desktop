import type { AppError } from 'shared/appError';

/** 把 Embedding Provider 的 HTTP 状态转换为公共 Provider 错误。 */
export const parseEmbeddingProviderError = (status: number): AppError => {
  if (status === 401 || status === 403) {
    return { code: 'provider_not_configured' };
  }
  if (status === 429 || status >= 500) {
    return { code: 'retryable' };
  }
  return {
    code: 'fatal',
    message: `Unexpected embedding provider response: status ${status}`,
  };
};
