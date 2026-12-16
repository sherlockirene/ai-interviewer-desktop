import { normalizeAiTaskRequestContext } from 'lib/ai/aiTaskFailure';
// aiRequestHelpers contains shared AI request error and stream helpers.
import type { AiTaskStreamError } from 'lib/ai/types';
import type { AppError } from 'shared/appError';

export const createClientTraceId = (): string => {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto && 'randomUUID' in globalCrypto) {
    return `client-${globalCrypto.randomUUID()}`;
  }
  return `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export const normalizeReserveError = (
  error: unknown
): AppError & {
  reason?: string;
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
} => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return error as AppError & {
      reason?: string;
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
    };
  }
  return { code: 'retryable' };
};

export const normalizeAiStreamError = (error: unknown): AiTaskStreamError => {
  const extra: Pick<
    AiTaskStreamError,
    | '__aiTimeout'
    | 'cancelReason'
    | 'elapsedMs'
    | 'streamDebug'
    | 'providerUsage'
    | 'aiTaskPhase'
    | 'timeoutMs'
    | 'timeoutPhase'
    | 'requestContext'
  > = {};
  if (error && typeof error === 'object') {
    const err = error as Record<string, unknown>;
    if (err.__aiTimeout === true) {
      extra.__aiTimeout = true;
    }
    if (
      err.cancelReason === 'user_interrupt' ||
      err.cancelReason === 'timeout' ||
      err.cancelReason === 'superseded'
    ) {
      extra.cancelReason = err.cancelReason;
    }
    if (
      err.timeoutPhase === 'total' ||
      err.timeoutPhase === 'first_token' ||
      err.timeoutPhase === 'idle' ||
      err.timeoutPhase === 'hard_deadline'
    ) {
      extra.timeoutPhase = err.timeoutPhase;
    }
    if (typeof err.timeoutMs === 'number' && Number.isFinite(err.timeoutMs)) {
      extra.timeoutMs = err.timeoutMs;
    }
    if (typeof err.elapsedMs === 'number' && Number.isFinite(err.elapsedMs)) {
      extra.elapsedMs = err.elapsedMs;
    }
    if (err.streamDebug !== undefined) {
      extra.streamDebug = err.streamDebug;
    }
    if (err.providerUsage !== undefined) {
      extra.providerUsage =
        err.providerUsage as AiTaskStreamError['providerUsage'];
    }
    const requestContext = normalizeAiTaskRequestContext(err.requestContext);
    if (requestContext) {
      extra.requestContext = requestContext;
    }
    if (
      err.aiTaskPhase === 'provider_transport' ||
      err.aiTaskPhase === 'task_schema' ||
      err.aiTaskPhase === 'task_interpret'
    ) {
      extra.aiTaskPhase = err.aiTaskPhase;
    }
  }

  if (
    error &&
    typeof error === 'object' &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return {
      code: (error as { code: string }).code,
      reason:
        typeof (error as { reason?: unknown }).reason === 'string'
          ? (error as { reason: string }).reason
          : undefined,
      message: error instanceof Error ? error.message : undefined,
      retryable: (error as { code: string }).code === 'retryable',
      ...extra,
    };
  }
  return {
    code: 'retryable',
    message: error instanceof Error ? error.message : String(error),
    retryable: true,
    ...extra,
  };
};

export const isAppError = (error: unknown): error is AppError =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  typeof (error as { code?: unknown }).code === 'string';
