// Provider transport 的统一错误映射；不依赖 preload 适配器。
import type { AppError } from 'shared/appError';

const isAbortError = (
  /** Provider transport 抛出的原始错误。 */
  error: unknown
): boolean => error instanceof Error && error.name === 'AbortError';

const getErrorStatus = (
  /** Provider transport 抛出的原始错误。 */
  error: unknown
): number | undefined => {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === 'number' ? status : undefined;
  }
  return undefined;
};

const getErrorMessage = (
  /** Provider transport 抛出的原始错误。 */
  error: unknown
): string => {
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : '';
};

const getProviderCode = (
  /** Provider transport 抛出的原始错误。 */
  error: unknown
): string | undefined => {
  if (error && typeof error === 'object' && 'providerCode' in error) {
    const code = (error as { providerCode?: unknown }).providerCode;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
};

export const mapOpenAiError = (
  /** OpenAI-compatible Provider 抛出的原始错误。 */
  error: unknown
): AppError => {
  if (isAbortError(error)) return { code: 'retryable', reason: 'cancelled' };
  const status = getErrorStatus(error);
  if (status === 401 || status === 403)
    return { code: 'provider_not_configured' };
  if (status === 429 || (status !== undefined && status >= 500)) {
    return { code: 'retryable' };
  }
  return { code: 'retryable' };
};

export const mapClaudeError = (
  /** Anthropic Provider 抛出的原始错误。 */
  error: unknown
): AppError => {
  if (isAbortError(error)) return { code: 'retryable', reason: 'cancelled' };
  const status = getErrorStatus(error);
  if (status === 401 || status === 403)
    return { code: 'provider_not_configured' };
  if (status === 429 || (status !== undefined && status >= 500)) {
    return { code: 'retryable' };
  }
  return { code: 'retryable' };
};

export const mapVolcengineError = (
  /** Volcengine Provider 抛出的原始错误。 */
  error: unknown
): AppError => {
  if (isAbortError(error)) return { code: 'retryable', reason: 'cancelled' };
  const status = getErrorStatus(error);
  if (status === 401 || status === 403)
    return { code: 'provider_not_configured' };
  if (status === 429 || (status !== undefined && status >= 500)) {
    return { code: 'retryable' };
  }
  return { code: 'retryable' };
};

export const mapOllamaError = (
  /** Ollama Provider 抛出的原始错误。 */
  error: unknown
): AppError => {
  if (isAbortError(error)) return { code: 'retryable', reason: 'cancelled' };
  const status = getErrorStatus(error);
  const message = getErrorMessage(error).toLowerCase();
  if (status === 400 && message.includes('does not support generate')) {
    return {
      code: 'provider_not_configured',
      reason: 'ollama_model_not_chat_capable',
    };
  }
  if (status === 404) return { code: 'provider_not_configured' };
  if (
    message.includes('failed to fetch') ||
    message.includes('connection refused') ||
    message.includes('econnrefused') ||
    message.includes('enotfound') ||
    message.includes('networkerror')
  ) {
    return {
      code: 'provider_not_configured',
      reason: 'ollama_connection_refused',
    };
  }
  if (status !== undefined && status >= 500) return { code: 'retryable' };
  return { code: 'retryable' };
};

export const mapAliyunError = (
  /** DashScope Provider 抛出的原始错误。 */
  error: unknown
): AppError => {
  if (isAbortError(error)) return { code: 'retryable', reason: 'cancelled' };
  const status = getErrorStatus(error);
  const providerCode = getProviderCode(error);
  const message = getErrorMessage(error);
  if (
    status === 400 &&
    /range of input length should be|total message token length exceed model limit/i.test(
      message
    )
  ) {
    return { code: 'retryable', reason: 'provider_context_limit' };
  }
  if (status === 404) {
    return {
      code: 'permission_denied',
      reason: 'aliyun_provider_endpoint_not_found',
      message:
        '阿里云服务商接口返回 404，请联系管理员检查 DashScope 请求地址。',
    };
  }
  if (
    status === 403 &&
    (providerCode === 'AllocationQuota.FreeTierOnly' ||
      message.includes('AllocationQuota.FreeTierOnly'))
  ) {
    return {
      code: 'permission_denied',
      reason: 'aliyun_free_tier_only',
      message:
        '阿里云 DashScope 免费额度已用尽，请在阿里云百炼控制台关闭 free tier only 模式或联系管理员。',
    };
  }
  if (status === 401 || status === 403) {
    return { code: 'provider_not_configured' };
  }
  if (status === 429 || (status !== undefined && status >= 500)) {
    return { code: 'retryable' };
  }
  return { code: 'retryable' };
};
