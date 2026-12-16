import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import { isRefreshableControlPlaneError } from 'preload/controlPlane/client/controlPlaneError';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createControlPlaneRequestAbort } from 'preload/controlPlane/client/requestAbort';
// Cancel helper for backend usage intent rollback when provider call is known to be unreachable.
import type { AppError } from 'shared/appError';
import {
  createQueuedUsageCancel,
  getUsageCancelQueueSize,
  requeueUsageCancel,
  waitForUsageCancelPersistence,
} from './aiUsageCancelOutbox';
import { flushPendingCancelReports as flushPendingCancelReportsInternal } from './aiUsageCancelScheduler';

export type UsageCancelInput = {
  /** 中文：取消尚未完成的回收请求；公共计费收口默认不传入用户信号。 */
  signal?: AbortSignal;
  baseUrl: string;
  timeoutMs: number;
  authStore?: AuthSessionStore;
  usageIntentId: string;
  controlPlaneClient?: ControlPlaneRequestExecutor;
};

export type UsageCancelResult = {
  ok: boolean;
  deferred?: boolean;
  replayed?: boolean;
  error?: AppError;
};

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError';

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

const buildHeaders = (
  authStore: AuthSessionStore | undefined
): Record<string, string> | null => {
  if (!authStore) {
    return null;
  }
  const tokenState = authStore.getTokenState();
  const session = authStore.getSnapshot();
  if (!tokenState?.accessToken) {
    return null;
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${tokenState.accessToken}`,
  };
  if (session.deviceId) {
    headers['x-device-id'] = session.deviceId;
  }
  return headers;
};

/**
 * Cancels a reserved usage intent to refund points when request is known not sent.
 */
export const cancelUsageIntent = async (
  input: UsageCancelInput
): Promise<UsageCancelResult> => {
  const result = await tryUsageCancelOnce(input);
  if (result.ok) {
    return { ...result, deferred: false };
  }
  if (result.error?.code === 'retryable') {
    requeueUsageCancel(createQueuedUsageCancel(input));
    await waitForUsageCancelPersistence();
    return { ...result, deferred: true };
  }
  return { ...result, deferred: false };
};

export const tryUsageCancelOnce = async (
  input: UsageCancelInput
): Promise<UsageCancelResult> => {
  if (input.controlPlaneClient) {
    return input.controlPlaneClient.request({
      ...(input.signal ? { signal: input.signal } : {}),
      operationName: 'usage.cancel',
      execute: attempt =>
        cancelUsageIntentOnce(input, {
          'Content-Type': 'application/json',
          ...attempt.headers,
        }),
      shouldRefreshResult: result =>
        isRefreshableControlPlaneError(result.error),
    });
  }
  return cancelUsageIntentOnce(input);
};

export { flushPendingCancelReportsInternal as flushPendingCancelReports };
export { getUsageCancelQueueSize };

const cancelUsageIntentOnce = async (
  input: UsageCancelInput,
  overrideHeaders?: Record<string, string>
): Promise<UsageCancelResult> => {
  const headers = overrideHeaders ?? buildHeaders(input.authStore);
  if (!headers) {
    return {
      ok: false,
      error: { code: 'retryable', reason: 'usage_cancel_pending' },
    };
  }
  const requestAbort = createControlPlaneRequestAbort({
    signal: input.signal,
    timeoutMs: input.timeoutMs,
  });
  try {
    const response = await fetch(`${input.baseUrl}/usage/cancel`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        usageIntentId: input.usageIntentId,
      }),
      signal: requestAbort.signal,
    });
    let payload: unknown = null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    }
    if (!response.ok) {
      const status = response.status;
      const backendCode = normalizeBackendCode(
        (payload as { error?: { code?: unknown } } | null)?.error?.code
      );
      if (status === 451 || status === 452) {
        return {
          ok: false,
          error: {
            code: 'fatal',
            reason: backendCode ?? 'account_restricted',
            message: 'Account is not allowed to cancel usage.',
          },
        };
      }
      if (
        status === 401 ||
        status === 419 ||
        status === 422 ||
        status === 423
      ) {
        return {
          ok: false,
          error: {
            code: 'fatal',
            reason: 'session_invalid',
            message: 'Session expired or invalid, please re-authenticate.',
          },
        };
      }
      return {
        ok: false,
        error: { code: 'retryable', reason: 'usage_cancel_pending' },
      };
    }
    const replayed =
      !!payload &&
      typeof payload === 'object' &&
      'replayed' in payload &&
      (payload as { replayed?: unknown }).replayed === true;
    return { ok: true, replayed };
  } catch (error) {
    if (isAbortError(error) || error instanceof TypeError) {
      return {
        ok: false,
        error: { code: 'retryable', reason: 'usage_cancel_pending' },
      };
    }
    return {
      ok: false,
      error: { code: 'retryable', reason: 'usage_cancel_pending' },
    };
  } finally {
    requestAbort.dispose();
  }
};
