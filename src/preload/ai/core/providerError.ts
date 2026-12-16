// Shared preload errors for provider configuration and validation stages.
import type { AppError } from 'shared/appError';

/** 创建配置/验证阶段使用的统一 Provider 错误。 */
export const createProviderError = (
  /** 需要传递给上层提示和状态机的错误码。 */
  code: AppError['code'],
  /** 中文：可选的稳定原因，用于把选择层的具体失败原因交给统一提示层。 */
  reason?: AppError['reason']
): AppError => ({
  code,
  ...(reason === undefined ? {} : { reason }),
  message: code === 'fatal' ? 'Unexpected provider error.' : undefined,
});
