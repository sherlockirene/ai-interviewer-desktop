// Error mapping utilities for converting technical failures to product statuses.
import type { AppError, AppErrorCode } from 'shared/appError';
import type { InterviewProductStatus } from '../types/InterviewApplicationTypes';

const PRODUCT_STATUS_BY_ERROR: Record<AppErrorCode, InterviewProductStatus> = {
  invalid_ai_result: 'retryable_error',
  permission_denied: 'permission_denied',
  provider_not_configured: 'provider_not_configured',
  provider_source_not_selected: 'provider_not_configured',
  retryable: 'retryable_error',
  timeout: 'retryable_error',
  fatal: 'fatal_error',
  credential_storage_unavailable: 'fatal_error',
  credential_save_failed: 'fatal_error',
};

function isAppError(error: unknown): error is AppError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  );
}

/**
 * Maps technical errors into product-level status values for UI rendering.
 */
export function mapErrorToProductStatus(
  error: unknown,
  fallback: InterviewProductStatus
): InterviewProductStatus {
  if (isAppError(error)) {
    return PRODUCT_STATUS_BY_ERROR[error.code] ?? 'fatal_error';
  }
  return fallback;
}

export type { AppError, AppErrorCode };
