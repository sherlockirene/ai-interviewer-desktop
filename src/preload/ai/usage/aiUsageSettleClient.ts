import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import { isRefreshableControlPlaneError } from 'preload/controlPlane/client/controlPlaneError';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createControlPlaneRequestAbort } from 'preload/controlPlane/client/requestAbort';
// Settle client for one-shot usage finalization requests.
import type { AppError } from 'shared/appError';
import {
  type ProviderRequestIdSource,
  type UsageSource,
  buildUsageSettlePayload,
} from '../controlPlane/controlPlanePayloadBuilder';

export type UsageEvidenceLevel = 'strong' | 'weak' | 'none';

export type UsageSettleReportInput = {
  /** 中文：仅供调用方主动终止尚未完成的结算请求；正式收口不继承用户取消。 */
  signal?: AbortSignal;
  baseUrl: string;
  timeoutMs: number;
  authStore?: AuthSessionStore;
  usageIntentId: string;
  provider: string;
  mode: string;
  providerRequestId?: string;
  usage?: {
    unit?: string;
    quantity?: number;
    inputQuantity?: number;
    outputQuantity?: number;
    // Multimodal billing fields
    textInputTokens?: number;
    imageInputTokens?: number;
    audioInputTokens?: number;
    videoInputTokens?: number;
    cachedInputTokens?: number;
  };
  finishReason: 'success' | 'failed' | 'timeout' | 'cancelled';
  failurePhase?: 'selection' | 'control_plane' | 'provider_call';
  cancelReason?: string;
  clientTraceId: string;
  evidenceLevel: UsageEvidenceLevel;
  providerRequestIdSource?: ProviderRequestIdSource;
  usageSource?: UsageSource;
  controlPlaneClient?: ControlPlaneRequestExecutor;
};

export type UsageSettleAttemptResult = {
  ok: boolean;
  error?: AppError;
};

const hasReleaseSyncPending = (payload: unknown): boolean =>
  typeof payload === 'object' &&
  payload !== null &&
  (payload as { releaseSyncPending?: unknown }).releaseSyncPending === true;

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

const toSettleError = (status: number, payload: unknown): AppError => {
  const body = payload as {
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
  } | null;
  const backendCode = normalizeBackendCode(body?.error?.code);
  const details = body?.error?.details;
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
  const limitCategory =
    details?.limitCategory === 'rate_window' ||
    details?.limitCategory === 'daily_quota' ||
    details?.limitCategory === 'pending' ||
    details?.limitCategory === 'concurrency' ||
    details?.limitCategory === 'infra'
      ? details.limitCategory
      : undefined;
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
    status >= 500 &&
    normalizeBackendCode(details?.reason) === 'pricing_rate_missing'
  ) {
    return {
      code: 'provider_not_configured',
      reason: 'server_pricing_misconfigured',
    };
  }
  if (status >= 500) {
    return { code: 'retryable', reason: 'settle_report_pending' };
  }
  if (status === 451 || status === 452) {
    return {
      code: 'fatal',
      reason: backendCode ?? 'account_restricted',
      message: 'Account is not allowed to settle usage.',
    };
  }
  if (status === 401 || status === 419 || status === 422 || status === 423) {
    return {
      code: 'fatal',
      reason: 'session_invalid',
      message: 'Session expired or invalid, please re-authenticate.',
    };
  }
  return { code: 'retryable', reason: 'settle_report_pending' };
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

export const tryUsageSettleReportOnce = async (
  input: UsageSettleReportInput
): Promise<UsageSettleAttemptResult> => {
  if (input.controlPlaneClient) {
    return input.controlPlaneClient.request({
      ...(input.signal ? { signal: input.signal } : {}),
      operationName: 'usage.settle',
      execute: attempt =>
        tryUsageSettleReportNetworkOnce(input, {
          'Content-Type': 'application/json',
          ...attempt.headers,
        }),
      shouldRefreshResult: result =>
        isRefreshableControlPlaneError(result.error),
    });
  }
  return tryUsageSettleReportNetworkOnce(input);
};

const tryUsageSettleReportNetworkOnce = async (
  input: UsageSettleReportInput,
  overrideHeaders?: Record<string, string>
): Promise<UsageSettleAttemptResult> => {
  const headers = overrideHeaders ?? buildHeaders(input.authStore);
  if (!headers) {
    return {
      ok: false,
      error: { code: 'retryable', reason: 'settle_report_pending' },
    };
  }
  const requestAbort = createControlPlaneRequestAbort({
    signal: input.signal,
    timeoutMs: input.timeoutMs,
  });
  try {
    const response = await fetch(`${input.baseUrl}/usage/settle`, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        buildUsageSettlePayload({
          usageIntentId: input.usageIntentId,
          providerRequestId: input.providerRequestId,
          provider: input.provider,
          mode: input.mode,
          finishReason: input.finishReason,
          failurePhase: input.failurePhase,
          cancelReason: input.cancelReason,
          clientTraceId: input.clientTraceId,
          evidenceLevel: input.evidenceLevel,
          providerRequestIdSource: input.providerRequestIdSource,
          usageSource: input.usageSource,
          usage: input.usage,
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
      return { ok: false, error: toSettleError(response.status, payload) };
    }
    if (hasReleaseSyncPending(payload)) {
      return {
        ok: false,
        error: { code: 'retryable', reason: 'release_sync_pending' },
      };
    }
    return { ok: true };
  } catch (error) {
    if (isAbortError(error) || error instanceof TypeError) {
      return {
        ok: false,
        error: { code: 'retryable', reason: 'settle_report_pending' },
      };
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as AppError).code === 'string'
    ) {
      return { ok: false, error: error as AppError };
    }
    return {
      ok: false,
      error: { code: 'retryable', reason: 'settle_report_pending' },
    };
  } finally {
    requestAbort.dispose();
  }
};
