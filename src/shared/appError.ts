// Shared error contract for product-level error mapping across layers.

/**
 * Enumerates application-level error codes surfaced to UI.
 */
export type AppErrorCode =
  | 'permission_denied'
  | 'provider_not_configured'
  | 'credential_storage_unavailable'
  | 'credential_save_failed'
  | 'provider_source_not_selected'
  | 'invalid_ai_result'
  | 'retryable'
  | 'timeout'
  | 'fatal';

/**
 * Normalized error shape shared between preload/main and renderer mapping.
 */
export type AppError = {
  code: AppErrorCode;
  reason?: string;
  message?: string;
  retryAfterSeconds?: number;
  retryAfterMode?: 'exact' | 'upper_bound';
  retryAt?: string;
  limitCategory?:
    | 'rate_window'
    | 'daily_quota'
    | 'pending'
    | 'concurrency'
    | 'infra';
  limitSnapshot?: Record<string, unknown>;
  limitPolicy?: string;
  limitReason?: string;
  planId?: string;
};
