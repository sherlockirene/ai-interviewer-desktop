import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createControlPlaneRequestAbort } from 'preload/controlPlane/client/requestAbort';
// Reserve helper for backend usage intent acquisition before provider calls.
import type { AppError } from 'shared/appError';
import { buildReservePayload } from '../controlPlane/controlPlanePayloadBuilder';

/**
 * File Size and Split Recommendation
 * This compatibility helper still owns reserve payload parsing, error mapping,
 * idempotency key creation, and one-shot network execution. It is below the
 * hard split threshold; split into parser/error/client modules before adding
 * more backend reserve response variants.
 */

type UsageReserveSuccessPayload = {
  usageIntentId?: unknown;
  traceId?: unknown;
};

type UsageReserveErrorPayload = {
  error?: {
    code?: unknown;
    details?: {
      retryAfterSeconds?: unknown;
      retryAfterMode?: unknown;
      retryAt?: unknown;
      limitCategory?: unknown;
      limitSnapshot?: unknown;
      policy?: unknown;
      reason?: unknown;
      planId?: unknown;
    };
  };
};

export type UsageReserveContext = {
  usageIntentId: string;
  traceId: string;
};

type AuthRequiredError = AppError & {
  reason: 'auth_required';
};

type ReserveUsageIntentInput = {
  /** 中文：取消尚未完成的 reserve 请求；成功后的结算不使用该信号。 */
  signal?: AbortSignal;
  baseUrl: string;
  timeoutMs: number;
  authStore?: AuthSessionStore;
  providerType?: string;
  providerId: string;
  operation: string;
  model?: string;
  reservedAmount?: number;
  usageUnit?: string;
  usageQuantity?: number;
  estimatedInputTokens?: number;
  estimatedImageInputTokens?: number;
  estimatedOutputTokens?: number;
  expiresInSeconds?: number;
  idempotencyKeyPrefix?: string;
  controlPlaneClient?: ControlPlaneRequestExecutor;
  idempotencyKey?: string;
};

const shouldUseReserve = (
  authStore: AuthSessionStore | undefined
): authStore is AuthSessionStore => {
  if (!authStore) {
    return false;
  }
  return authStore.getSnapshot().status === 'authenticated';
};

const asNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeBackendCode = (value: unknown): string | undefined => {
  const code = asNonEmptyString(value);
  return code ? code.toLowerCase() : undefined;
};

const toReserveError = (status: number, payload: unknown): AppError => {
  const maybePayload = payload as UsageReserveErrorPayload | null;
  const backendCode = normalizeBackendCode(maybePayload?.error?.code);
  const details = maybePayload?.error?.details;
  const retryAfterSeconds =
    typeof details?.retryAfterSeconds === 'number'
      ? details.retryAfterSeconds
      : undefined;
  const retryAfterMode =
    details?.retryAfterMode === 'exact' ||
    details?.retryAfterMode === 'upper_bound'
      ? details.retryAfterMode
      : undefined;
  const retryAt = asNonEmptyString(details?.retryAt);
  const limitCategory = asLimitCategory(details?.limitCategory);
  const limitSnapshot =
    details?.limitSnapshot &&
    typeof details.limitSnapshot === 'object' &&
    details.limitSnapshot !== null
      ? (details.limitSnapshot as Record<string, unknown>)
      : undefined;
  const policy = asNonEmptyString(details?.policy);
  const reason = asNonEmptyString(details?.reason);
  const planId = asNonEmptyString(details?.planId);
  if (backendCode === 'rate_limited' || status === 429) {
    return {
      code: 'retryable',
      reason: 'rate_limited',
      retryAfterSeconds,
      retryAfterMode,
      retryAt,
      limitCategory,
      limitSnapshot,
      limitPolicy: policy,
      limitReason: reason,
      planId,
    };
  }
  if (
    backendCode === 'insufficient_balance' ||
    backendCode === 'device_banned' ||
    backendCode === 'user_banned'
  ) {
    return {
      code: 'fatal',
      reason: backendCode,
      message: `Usage reserve rejected: ${backendCode}`,
    };
  }
  if (
    backendCode === 'token_expired' ||
    backendCode === 'token_invalid' ||
    backendCode === 'session_revoked' ||
    backendCode === 'refresh_reused' ||
    backendCode === 'unauthorized'
  ) {
    return {
      code: 'fatal',
      reason: backendCode,
      message: `Session error: ${backendCode}`,
    };
  }
  if (
    status === 401 ||
    status === 419 ||
    status === 422 ||
    status === 423 ||
    status === 451 ||
    status === 452
  ) {
    if (status === 451) {
      return {
        code: 'fatal',
        reason: 'device_banned',
        message: 'Device banned from service.',
      };
    }
    if (status === 452) {
      return {
        code: 'fatal',
        reason: 'user_banned',
        message: 'User banned from service.',
      };
    }
    return {
      code: 'fatal',
      reason: 'unauthorized',
      message: 'Authentication required or invalid session.',
    };
  }
  if (status >= 500) {
    return { code: 'retryable' };
  }
  return {
    code: 'fatal',
    message: `Unexpected reserve response: status ${status}`,
  };
};

const asLimitCategory = (
  value: unknown
):
  | 'rate_window'
  | 'daily_quota'
  | 'pending'
  | 'concurrency'
  | 'infra'
  | undefined => {
  if (
    value === 'rate_window' ||
    value === 'daily_quota' ||
    value === 'pending' ||
    value === 'concurrency' ||
    value === 'infra'
  ) {
    return value;
  }
  return undefined;
};

const buildIdempotencyKey = (prefix = 'ai-reserve'): string => {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto && 'randomUUID' in globalCrypto) {
    return `${prefix}-${globalCrypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const parseReserveSuccess = (payload: unknown): UsageReserveContext | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const input = payload as UsageReserveSuccessPayload;
  if (
    typeof input.usageIntentId !== 'string' ||
    typeof input.traceId !== 'string'
  ) {
    return null;
  }
  return {
    usageIntentId: input.usageIntentId,
    traceId: input.traceId,
  };
};

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError';

/**
 * Reserves a backend usage intent for authenticated sessions.
 * Anonymous sessions are rejected with permission_denied(auth_required).
 */
export const reserveUsageIntent = async (
  input: ReserveUsageIntentInput
): Promise<UsageReserveContext> => {
  const idempotencyKey =
    input.idempotencyKey ??
    buildIdempotencyKey(input.idempotencyKeyPrefix ?? 'ai-reserve');
  const requestInput = { ...input, idempotencyKey };
  if (input.controlPlaneClient) {
    return input.controlPlaneClient.request({
      ...(input.signal ? { signal: input.signal } : {}),
      operationName: 'usage.reserve',
      execute: attempt =>
        reserveUsageIntentOnce(requestInput, {
          'Content-Type': 'application/json',
          ...attempt.headers,
        }),
    });
  }
  return reserveUsageIntentOnce(requestInput);
};

const reserveUsageIntentOnce = async (
  input: ReserveUsageIntentInput,
  overrideHeaders?: Record<string, string>
): Promise<UsageReserveContext> => {
  if (!overrideHeaders && !shouldUseReserve(input.authStore)) {
    throw {
      code: 'permission_denied',
      reason: 'auth_required',
    } as AuthRequiredError;
  }
  const tokenState = input.authStore?.getTokenState();
  const session = input.authStore?.getSnapshot();
  if (!overrideHeaders && !tokenState?.accessToken) {
    throw {
      code: 'permission_denied',
      reason: 'auth_required',
    } as AuthRequiredError;
  }
  const requestAbort = createControlPlaneRequestAbort({
    signal: input.signal,
    timeoutMs: input.timeoutMs,
  });
  try {
    const headers: Record<string, string> = overrideHeaders
      ? { ...overrideHeaders }
      : {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenState?.accessToken ?? ''}`,
          'Idempotency-Key': input.idempotencyKey ?? '',
        };
    headers['Idempotency-Key'] = input.idempotencyKey ?? '';
    if (!overrideHeaders && session?.deviceId) {
      headers['x-device-id'] = session.deviceId;
    }
    const response = await fetch(`${input.baseUrl}/usage/reserve`, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        buildReservePayload({
          providerType: input.providerType ?? 'LLM',
          providerId: input.providerId,
          operation: input.operation,
          model: input.model,
          reservedAmount: input.reservedAmount,
          usage: {
            unit: input.usageUnit,
            quantity: input.usageQuantity,
          },
          estimatedInputTokens: input.estimatedInputTokens,
          estimatedImageInputTokens: input.estimatedImageInputTokens,
          estimatedOutputTokens: input.estimatedOutputTokens,
          expiresInSeconds: input.expiresInSeconds,
        })
      ),
      signal: requestAbort.signal,
    });
    let payload: unknown = null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    }
    if (!response.ok) {
      throw toReserveError(response.status, payload);
    }
    const parsed = parseReserveSuccess(payload);
    if (!parsed) {
      throw {
        code: 'fatal',
        message: 'Invalid reserve response: missing usageIntentId or traceId.',
      } as AppError;
    }
    return parsed;
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as AppError).code
    ) {
      throw error as AppError;
    }
    if (isAbortError(error)) {
      throw { code: 'retryable', reason: 'reserve_timeout' } as AppError;
    }
    if (error instanceof TypeError) {
      throw { code: 'retryable', reason: 'network_unreachable' } as AppError;
    }
    throw { code: 'retryable' } as AppError;
  } finally {
    requestAbort.dispose();
  }
};
