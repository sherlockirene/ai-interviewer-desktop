// Error mapping helpers for preload auth HTTP and transport failures.
import type { AuthDomainError, AuthDomainErrorCode } from
  'shared/auth/types';

type BackendErrorEnvelope = {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
};

const DOMAIN_CODES: AuthDomainErrorCode[] = [
  'bad_request',
  'invalid_credentials',
  'rate_limited',
  'unauthorized',
  'token_expired',
  'token_invalid',
  'session_revoked',
  'refresh_reused',
  'device_banned',
  'user_banned',
  'network_error',
  'timeout',
  'internal_error',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isDomainCode = (value: unknown): value is AuthDomainErrorCode =>
  typeof value === 'string' &&
  DOMAIN_CODES.includes(value as AuthDomainErrorCode);

const mapBackendCode = (code: string): AuthDomainErrorCode => {
  switch (code) {
    case 'BAD_REQUEST':
      return 'bad_request';
    case 'INVALID_CREDENTIALS':
      return 'invalid_credentials';
    case 'RATE_LIMITED':
      return 'rate_limited';
    case 'UNAUTHORIZED':
      return 'unauthorized';
    case 'token_expired':
      return 'token_expired';
    case 'token_invalid':
      return 'token_invalid';
    case 'session_revoked':
      return 'session_revoked';
    case 'refresh_reused':
      return 'refresh_reused';
    case 'DEVICE_BANNED':
      return 'device_banned';
    case 'USER_BANNED':
      return 'user_banned';
    default:
      return 'internal_error';
  }
};

const getErrorMessage = (payload: unknown): string | undefined => {
  if (!isRecord(payload)) {
    return undefined;
  }
  const envelope = payload as BackendErrorEnvelope;
  return typeof envelope.error?.message === 'string'
    ? envelope.error.message
    : undefined;
};

const getErrorDetails = (payload: unknown): Record<string, unknown> => {
  if (!isRecord(payload)) {
    return {};
  }
  const envelope = payload as BackendErrorEnvelope;
  return isRecord(envelope.error?.details)
    ? envelope.error.details
    : {};
};

const isRetryAfterMode = (value: unknown): value is 'exact' | 'upper_bound' =>
  value === 'exact' || value === 'upper_bound';

const isLimitCategory = (
  value: unknown
): value is
  | 'rate_window'
  | 'daily_quota'
  | 'pending'
  | 'concurrency'
  | 'infra' =>
  value === 'rate_window' ||
  value === 'daily_quota' ||
  value === 'pending' ||
  value === 'concurrency' ||
  value === 'infra';

/**
 * Maps non-2xx auth responses into normalized domain errors.
 */
export const mapAuthHttpError = (input: {
  status: number;
  payload: unknown;
}): AuthDomainError => {
  const envelope = isRecord(input.payload)
    ? (input.payload as BackendErrorEnvelope)
    : undefined;
  const rawCode =
    typeof envelope?.error?.code === 'string'
      ? envelope.error.code
      : undefined;
  const code = rawCode ? mapBackendCode(rawCode) : 'internal_error';
  const details = getErrorDetails(input.payload);
  const message = getErrorMessage(input.payload);

  const error: AuthDomainError = {
    code:
      code === 'internal_error'
        ? mapFallbackCodeByStatus(input.status)
        : code,
    message,
  };
  if (
    error.code === 'rate_limited' &&
    typeof details.retryAfterSeconds === 'number'
  ) {
    error.retryAfterSeconds = details.retryAfterSeconds;
  }
  if (error.code === 'rate_limited' && typeof details.policy === 'string') {
    error.policy = details.policy;
  }
  if (error.code === 'rate_limited' && typeof details.reason === 'string') {
    error.reason = details.reason;
  }
  if (error.code === 'rate_limited' && typeof details.planId === 'string') {
    error.planId = details.planId;
  }
  if (error.code === 'rate_limited' && isRetryAfterMode(details.retryAfterMode)) {
    error.retryAfterMode = details.retryAfterMode;
  }
  if (error.code === 'rate_limited' && typeof details.retryAt === 'string') {
    error.retryAt = details.retryAt;
  }
  if (error.code === 'rate_limited' && isLimitCategory(details.limitCategory)) {
    error.limitCategory = details.limitCategory;
  }
  if (
    error.code === 'rate_limited' &&
    isRecord(details.limitSnapshot)
  ) {
    error.limitSnapshot = details.limitSnapshot;
  }
  if (
    error.code === 'invalid_credentials' &&
    typeof details.remainingAttempts === 'number'
  ) {
    error.remainingAttempts = details.remainingAttempts;
  }
  if (
    error.code === 'invalid_credentials' &&
    typeof details.maxAttempts === 'number'
  ) {
    error.maxAttempts = details.maxAttempts;
  }
  return error;
};

const mapFallbackCodeByStatus = (status: number): AuthDomainErrorCode => {
  if (status === 400) {
    return 'bad_request';
  }
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 429) {
    return 'rate_limited';
  }
  if (status === 451) {
    return 'device_banned';
  }
  if (status === 452) {
    return 'user_banned';
  }
  return 'internal_error';
};

/**
 * Maps fetch/transport exceptions into normalized domain errors.
 */
export const mapAuthUnknownError = (error: unknown): AuthDomainError => {
  if (isRecord(error) && isDomainCode(error.code)) {
    return error as AuthDomainError;
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return { code: 'timeout', message: error.message };
  }
  if (error instanceof TypeError) {
    return { code: 'network_error', message: error.message };
  }
  if (error instanceof Error) {
    return { code: 'internal_error', message: error.message };
  }
  return { code: 'internal_error' };
};

/**
 * Returns whether an auth error code should force blocked session state.
 */
export const isBlockedErrorCode = (code: AuthDomainErrorCode): boolean =>
  code === 'device_banned' || code === 'user_banned';

/**
 * Returns whether an auth error code should force local session cleanup.
 */
export const shouldClearSession = (code: AuthDomainErrorCode): boolean =>
  code === 'token_invalid' ||
  code === 'session_revoked' ||
  code === 'refresh_reused';
