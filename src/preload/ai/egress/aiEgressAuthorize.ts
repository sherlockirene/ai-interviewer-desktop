import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createControlPlaneRequestAbort } from 'preload/controlPlane/client/requestAbort';
// Authorize helper for backend egress control-plane before provider direct calls.
import type { AppError } from 'shared/appError';

/**
 * File Size and Split Recommendation
 * This file remains a compatibility helper around egress authorization parsing,
 * error mapping, and one-shot network execution. Provider-specific credential
 * validation belongs to the corresponding Provider Adapter and must not be
 * added here; split only if the generic egress protocol itself grows further.
 */

type EgressAuthorizeErrorPayload = {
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

type EgressAuthorizeSuccessPayload = {
  egressTicket?: unknown;
  nonce?: unknown;
  expiresAt?: unknown;
  binding?: {
    provider?: unknown;
    method?: unknown;
    path?: unknown;
    endpoint?: unknown;
    hash?: unknown;
    providerType?: unknown;
    providerId?: unknown;
    operation?: unknown;
    requestDigest?: unknown;
  };
  providerAuth?: {
    delivery?: unknown;
    authMode?: unknown;
    headers?: unknown;
    query?: unknown;
    credentials?: unknown;
  };
};

export type EgressAuthorizeContext = {
  egressTicket: string;
  nonce: string;
  expiresAt: string;
  binding: {
    provider: string;
    method: string;
    path: string;
    endpoint?: string;
    hash: string;
    providerType: string;
    providerId: string;
    operation: string;
    requestDigest: string;
  };
  providerAuth: {
    delivery: 'headers' | 'query' | 'none';
    /** 中文：Provider 自己解释的鉴权模式，公共授权层只透传。 */
    authMode?: string;
    headers?: Record<string, string>;
    query?: Record<string, string>;
    /** 中文：Provider 专属凭证载荷，由对应 Adapter 负责校验和解释。 */
    credentials?: Record<string, unknown>;
  };
};

type EgressAuthorizeInput = {
  /** 中文：取消尚未完成的 authorize 请求；Provider 已出站后不使用该信号。 */
  signal?: AbortSignal;
  baseUrl: string;
  timeoutMs: number;
  authStore?: AuthSessionStore;
  usageIntentId: string;
  providerType: string;
  providerId: string;
  operation: string;
  model?: string;
  requestDigest: string;
  requestedTtlSeconds?: number;
  controlPlaneClient?: ControlPlaneRequestExecutor;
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

const toAuthorizeError = (status: number, payload: unknown): AppError => {
  const body = payload as EgressAuthorizeErrorPayload | null;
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
    backendCode === 'provider_not_supported' ||
    backendCode === 'ticket_invalid' ||
    backendCode === 'ticket_expired' ||
    backendCode === 'token_expired' ||
    backendCode === 'token_invalid' ||
    backendCode === 'session_revoked' ||
    backendCode === 'refresh_reused' ||
    backendCode === 'unauthorized' ||
    backendCode === 'usage_intent_invalid_state' ||
    backendCode === 'usage_intent_expired' ||
    backendCode === 'idempotency_conflict'
  ) {
    return {
      code: 'fatal',
      reason: backendCode,
      message: `Egress authorization failed: ${backendCode}`,
    };
  }
  if (
    status === 401 ||
    status === 404 ||
    status === 412 ||
    status === 419 ||
    status === 422 ||
    status === 423 ||
    status === 424 ||
    status === 425 ||
    status === 451 ||
    status === 452 ||
    status === 453 ||
    status === 455 ||
    status === 456
  ) {
    return {
      code: 'fatal',
      reason: backendCode ?? 'unauthorized',
      message: `Authorization rejected: ${backendCode ?? 'unauthorized'}`,
    };
  }
  if (backendCode === 'credential_issue_failed' || status === 454) {
    if (reason === 'aliyun_dashscope_rejected') {
      return {
        code: 'provider_not_configured',
        reason: 'aliyun_server_credential_invalid',
      };
    }
    return {
      code: 'retryable',
      reason: backendCode ?? 'credential_issue_failed',
    };
  }
  if (status >= 500) {
    return { code: 'retryable', reason: 'egress_authorize_failed' };
  }
  return { code: 'retryable', reason: 'egress_authorize_failed' };
};

const parseAuthorizeSuccess = (
  payload: unknown
): EgressAuthorizeContext | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const input = payload as EgressAuthorizeSuccessPayload;
  const egressTicket = asNonEmptyString(input.egressTicket);
  const nonce = asNonEmptyString(input.nonce);
  const expiresAt = asNonEmptyString(input.expiresAt);
  const providerType = asNonEmptyString(input.binding?.providerType);
  const provider = asNonEmptyString(input.binding?.provider);
  const method = asNonEmptyString(input.binding?.method);
  const path = asNonEmptyString(input.binding?.path);
  const endpoint = asNonEmptyString(input.binding?.endpoint);
  const hash = asNonEmptyString(input.binding?.hash);
  const providerId = asNonEmptyString(input.binding?.providerId);
  const operation = asNonEmptyString(input.binding?.operation);
  const requestDigest = asNonEmptyString(input.binding?.requestDigest);
  const providerAuthHeaders =
    input.providerAuth?.headers &&
    typeof input.providerAuth.headers === 'object'
      ? Object.fromEntries(
          Object.entries(
            input.providerAuth.headers as Record<string, unknown>
          ).filter(
            (entry): entry is [string, string] =>
              typeof entry[0] === 'string' && typeof entry[1] === 'string'
          )
        )
      : undefined;
  const providerAuthQuery =
    input.providerAuth?.query && typeof input.providerAuth.query === 'object'
      ? Object.fromEntries(
          Object.entries(
            input.providerAuth.query as Record<string, unknown>
          ).filter(
            (entry): entry is [string, string] =>
              typeof entry[0] === 'string' && typeof entry[1] === 'string'
          )
        )
      : undefined;
  const providerAuthDelivery =
    input.providerAuth?.delivery === 'headers' ||
    input.providerAuth?.delivery === 'query' ||
    input.providerAuth?.delivery === 'none'
      ? input.providerAuth.delivery
      : providerAuthHeaders
        ? 'headers'
        : providerAuthQuery
          ? 'query'
          : null;
  const providerAuthMode = asNonEmptyString(input.providerAuth?.authMode);
  const providerAuthCredentials =
    input.providerAuth?.credentials &&
    typeof input.providerAuth.credentials === 'object'
      ? (input.providerAuth.credentials as Record<string, unknown>)
      : undefined;
  if (
    !egressTicket ||
    !nonce ||
    !expiresAt ||
    !provider ||
    !method ||
    !path ||
    !hash ||
    !providerType ||
    !providerId ||
    !operation ||
    !requestDigest ||
    !providerAuthDelivery
  ) {
    return null;
  }
  return {
    egressTicket,
    nonce,
    expiresAt,
    binding: {
      provider,
      method,
      path,
      endpoint,
      hash,
      providerType,
      providerId,
      operation,
      requestDigest,
    },
    providerAuth: {
      delivery: providerAuthDelivery,
      authMode: providerAuthMode,
      headers:
        providerAuthHeaders && Object.keys(providerAuthHeaders).length > 0
          ? providerAuthHeaders
          : undefined,
      query:
        providerAuthQuery && Object.keys(providerAuthQuery).length > 0
          ? providerAuthQuery
          : undefined,
      credentials: providerAuthCredentials,
    },
  };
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
 * Requests a short-lived egress ticket before provider direct call.
 */
export const authorizeEgressCall = async (
  input: EgressAuthorizeInput
): Promise<EgressAuthorizeContext> => {
  if (input.controlPlaneClient) {
    return input.controlPlaneClient.request({
      ...(input.signal ? { signal: input.signal } : {}),
      operationName: 'egress.authorize',
      execute: attempt =>
        authorizeEgressCallOnce(input, {
          'Content-Type': 'application/json',
          ...attempt.headers,
        }),
    });
  }
  return authorizeEgressCallOnce(input);
};

const authorizeEgressCallOnce = async (
  input: EgressAuthorizeInput,
  overrideHeaders?: Record<string, string>
): Promise<EgressAuthorizeContext> => {
  const headers = overrideHeaders ?? buildHeaders(input.authStore);
  if (!headers) {
    throw { code: 'permission_denied', reason: 'auth_required' } as AppError;
  }
  const requestAbort = createControlPlaneRequestAbort({
    signal: input.signal,
    timeoutMs: input.timeoutMs,
  });
  try {
    const response = await fetch(`${input.baseUrl}/egress/authorize`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        usageIntentId: input.usageIntentId,
        providerType: input.providerType,
        providerId: input.providerId,
        operation: input.operation,
        model: input.model,
        requestDigest: input.requestDigest,
        requestedTtlSeconds: input.requestedTtlSeconds,
      }),
      signal: requestAbort.signal,
    });
    let payload: unknown = null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    }
    if (!response.ok) {
      throw toAuthorizeError(response.status, payload);
    }
    const parsed = parseAuthorizeSuccess(payload);
    if (!parsed) {
      throw {
        code: 'retryable',
        reason: 'egress_authorize_failed',
      } as AppError;
    }
    return parsed;
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as AppError).code === 'string'
    ) {
      throw error;
    }
    if (isAbortError(error) || error instanceof TypeError) {
      throw {
        code: 'retryable',
        reason: 'egress_authorize_failed',
      } as AppError;
    }
    throw { code: 'retryable', reason: 'egress_authorize_failed' } as AppError;
  } finally {
    requestAbort.dispose();
  }
};
