// 中文：保留模型目录限流响应的等待时间，供自动刷新退避。
import type { AppError } from 'shared/appError';

/** 保留 HTTP 限流响应的 Retry-After，避免丢失服务商要求的等待时间。 */
export function modelCatalogHttpError(
  status: number,
  retryAfter: string | null,
  mapError: (error: unknown) => AppError
): AppError {
  const error = mapError({ status });
  if (status !== 429 || !retryAfter) return error;
  const value = retryAfter.trim();
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(seconds) && seconds >= 0
    ? { ...error, retryAfterSeconds: seconds }
    : error;
}
