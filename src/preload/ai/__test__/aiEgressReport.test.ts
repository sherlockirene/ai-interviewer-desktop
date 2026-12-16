// Unit tests for preload egress report helper behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { reportEgressOutcome } from '../egress/aiEgressReport';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

const createAuthenticatedStore = () => {
  const store = createAuthSessionStore();
  store.setAuthenticated({
    userId: 'u-1',
    sessionId: 's-1',
    deviceId: 'dev-1',
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    lastAuthAt: Date.now(),
  });
  return store;
};

const baseInput = {
  baseUrl: 'http://localhost:8787',
  timeoutMs: 1000,
  usageIntentId: 'intent-1',
  egressTicket: 'ticket-1',
  providerType: 'LLM',
  providerId: 'openai',
  operation: 'generate_answer',
  requestDigest: 'digest-1',
  finishReason: 'success' as const,
  clientTraceId: 'client-1',
  evidenceLevel: 'weak' as const,
};

describe('aiEgressReport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns ok=true on successful report', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ accepted: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await reportEgressOutcome({
      ...baseInput,
      authStore: createAuthenticatedStore(),
    });

    expect(result.ok).toBe(true);
    const fetchCalls = fetchMock.mock.calls as unknown as Array<
      [unknown, RequestInit | undefined]
    >;
    const headers = fetchCalls[0]?.[1]?.headers as
      | Record<string, string>
      | undefined;
    expect(headers?.Authorization).toBe('Bearer access-token');
  });

  it('sends normalized usage fields in report payload', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ accepted: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await reportEgressOutcome({
      ...baseInput,
      authStore: createAuthenticatedStore(),
      providerRequestId: 'provider-usage-1',
      usage: {
        unit: 'token',
        quantity: 150,
        inputQuantity: 100,
        outputQuantity: 50,
        textInputTokens: 80,
        imageInputTokens: 20,
        cachedInputTokens: 10,
      },
    });

    const fetchCalls = fetchMock.mock.calls as unknown as Array<
      [unknown, RequestInit | undefined]
    >;
    const body = JSON.parse(String(fetchCalls[0]?.[1]?.body)) as {
      usage?: Record<string, unknown>;
    };
    expect(body.usage).toEqual({
      unit: 'token',
      quantity: 150,
      inputQuantity: 100,
      outputQuantity: 50,
      textInputTokens: 80,
      imageInputTokens: 20,
      cachedInputTokens: 10,
    });
  });

  it('returns fatal on idempotency_conflict', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ error: { code: 'IDEMPOTENCY_CONFLICT' } }),
        {
          status: 412,
          headers: { 'content-type': 'application/json' },
        }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await reportEgressOutcome({
      ...baseInput,
      authStore: createAuthenticatedStore(),
    });

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'fatal',
        reason: 'idempotency_conflict',
      },
    });
  });

  it('returns retryable on network errors', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await reportEgressOutcome({
      ...baseInput,
      authStore: createAuthenticatedStore(),
    });

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'retryable',
        reason: 'egress_report_failed',
      },
    });
  });
});
