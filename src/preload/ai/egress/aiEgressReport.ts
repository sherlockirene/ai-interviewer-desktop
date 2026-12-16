import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import { isRefreshableControlPlaneError } from 'preload/controlPlane/client/controlPlaneError';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createControlPlaneRequestAbort } from 'preload/controlPlane/client/requestAbort';
// Report helper for backend egress control-plane after provider direct calls.
import type { AppError } from 'shared/appError';
import {
  type ControlPlaneUsageMeasure,
  type ProviderRequestIdSource,
  type UsageSource,
  buildEgressReportPayload,
} from '../controlPlane/controlPlanePayloadBuilder';

export type EgressReportInput = {
  /** 中文：仅供调用方主动终止尚未发出的报告请求；生命周期收口通常不传入。 */
  signal?: AbortSignal;
  baseUrl: string;
  timeoutMs: number;
  authStore?: AuthSessionStore;
  usageIntentId: string;
  egressTicket: string;
  providerType: string;
  providerId: string;
  operation: string;
  requestDigest: string;
  providerRequestId?: string;
  finishReason: 'success' | 'failed' | 'timeout' | 'cancelled';
  failurePhase?: 'selection' | 'control_plane' | 'provider_call';
  cancelReason?: string;
  clientTraceId: string;
  evidenceLevel: 'strong' | 'weak' | 'none';
  providerRequestIdSource?: ProviderRequestIdSource;
  usageSource?: UsageSource;
  controlPlaneClient?: ControlPlaneRequestExecutor;
  usage?: ControlPlaneUsageMeasure;
};

export type EgressReportResult = {
  ok: boolean;
  error?: AppError;
};

type EgressReportErrorPayload = {
  error?: {
    code?: unknown;
  };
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

const toReportError = (status: number, payload: unknown): AppError => {
  const body = payload as EgressReportErrorPayload | null;
  const backendCode = normalizeBackendCode(body?.error?.code);
  if (
    backendCode === 'ticket_invalid' ||
    backendCode === 'ticket_expired' ||
    backendCode === 'token_expired' ||
    backendCode === 'token_invalid' ||
    backendCode === 'session_revoked' ||
    backendCode === 'refresh_reused' ||
    backendCode === 'unauthorized' ||
    backendCode === 'idempotency_conflict'
  ) {
    return {
      code: 'fatal',
      reason: backendCode,
      message: `Egress report failed: ${backendCode}`,
    };
  }
  if (
    status === 401 ||
    status === 404 ||
    status === 412 ||
    status === 419 ||
    status === 422 ||
    status === 423 ||
    status === 455 ||
    status === 456 ||
    status === 451 ||
    status === 452
  ) {
    return {
      code: 'fatal',
      reason: backendCode ?? 'unauthorized',
      message: `Egress report rejected: ${backendCode ?? 'unauthorized'}`,
    };
  }
  if (status >= 500) {
    return { code: 'retryable', reason: 'egress_report_failed' };
  }
  return { code: 'retryable', reason: 'egress_report_failed' };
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
 * Reports provider direct-call outcome to egress control-plane.
 */
export const reportEgressOutcome = async (
  input: EgressReportInput
): Promise<EgressReportResult> => {
  if (input.controlPlaneClient) {
    return input.controlPlaneClient.request({
      ...(input.signal ? { signal: input.signal } : {}),
      operationName: 'egress.report',
      execute: attempt =>
        reportEgressOutcomeOnce(input, {
          'Content-Type': 'application/json',
          ...attempt.headers,
        }),
      shouldRefreshResult: result =>
        isRefreshableControlPlaneError(result.error),
    });
  }
  return reportEgressOutcomeOnce(input);
};

const reportEgressOutcomeOnce = async (
  input: EgressReportInput,
  overrideHeaders?: Record<string, string>
): Promise<EgressReportResult> => {
  const headers = overrideHeaders ?? buildHeaders(input.authStore);
  if (!headers) {
    return {
      ok: false,
      error: { code: 'retryable', reason: 'egress_report_failed' },
    };
  }
  const requestAbort = createControlPlaneRequestAbort({
    signal: input.signal,
    timeoutMs: input.timeoutMs,
  });
  try {
    const response = await fetch(`${input.baseUrl}/egress/report`, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        buildEgressReportPayload({
          usageIntentId: input.usageIntentId,
          egressTicket: input.egressTicket,
          providerType: input.providerType,
          providerId: input.providerId,
          operation: input.operation,
          requestDigest: input.requestDigest,
          providerRequestId: input.providerRequestId,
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
      return {
        ok: false,
        error: toReportError(response.status, payload),
      };
    }
    return { ok: true };
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as AppError).code === 'string'
    ) {
      return { ok: false, error: error as AppError };
    }
    if (isAbortError(error) || error instanceof TypeError) {
      return {
        ok: false,
        error: { code: 'retryable', reason: 'egress_report_failed' },
      };
    }
    return {
      ok: false,
      error: { code: 'retryable', reason: 'egress_report_failed' },
    };
  } finally {
    requestAbort.dispose();
  }
};
