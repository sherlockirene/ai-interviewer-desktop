// Unit tests for preload usage settle-report helper behavior.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

type SettleModule = typeof import('../usage/aiUsageSettle');

const createAuthenticatedStore = () => {
  const store = createAuthSessionStore();
  store.setAuthenticated({
    userId: 'u-1',
    sessionId: 's-1',
    deviceId: 'd-1',
    accessToken: 'token-1',
    refreshToken: 'refresh-1',
    lastAuthAt: Date.now(),
  });
  return store;
};

const createInput = (module: SettleModule) => ({
  baseUrl: 'http://localhost:8787',
  timeoutMs: 1_000,
  authStore: createAuthenticatedStore(),
  usageIntentId: 'intent-1',
  provider: 'openai',
  mode: 'direct',
  finishReason: 'success' as const,
  clientTraceId: 'client-trace-1',
  evidenceLevel: 'weak' as const satisfies Parameters<
    SettleModule['reportUsageSettle']
  >[0]['evidenceLevel'],
});

describe('aiUsageSettle', () => {
  let settleModule: SettleModule;

  beforeEach(async () => {
    vi.resetModules();
    settleModule = await import('../usage/aiUsageSettle');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reports settle successfully when backend returns ok', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await settleModule.reportUsageSettle(createInput(settleModule));

    expect(result).toEqual({
      ok: true,
      deferred: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8787/usage/settle',
      expect.any(Object)
    );
    const calls = fetchMock.mock.calls as unknown[][];
    const request = calls[0]?.[1] as RequestInit | undefined;
    const payload = JSON.parse(String(request?.body)) as Record<string, unknown>;
    expect(payload).toMatchObject({
      usageIntentId: 'intent-1',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'client-trace-1',
      evidenceLevel: 'weak',
    });
  });

  it('sends request-id and usage source markers with settle reports', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await settleModule.reportUsageSettle({
      ...createInput(settleModule),
      providerRequestId: 'client-egress-client-trace-1',
      providerRequestIdSource: 'client_generated',
      usageSource: 'client_telemetry',
    });

    const request = (fetchMock.mock.calls as unknown as [
      string,
      RequestInit,
    ][])[0]?.[1];
    const payload = JSON.parse(String(request?.body)) as Record<string, unknown>;
    expect(payload).toMatchObject({
      providerRequestIdSource: 'client_generated',
      usageSource: 'client_telemetry',
    });
  });

  it('queues retryable settle errors and flushes queued reports later', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'RATE_LIMITED' },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const input = createInput(settleModule);
    const first = await settleModule.reportUsageSettle(input);
    expect(first.ok).toBe(false);
    expect(first.deferred).toBe(true);
    expect(first.error?.code).toBe('retryable');

    await settleModule.flushPendingSettleReports({
      authStore: input.authStore,
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waits for deferred settlement persistence before returning', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    let resolvePersist: () => void = () => {};
    const persistPromise = new Promise<void>(resolve => {
      resolvePersist = resolve;
    });
    await outbox.initializeUsageSettlementOutbox({
      get: vi.fn(async () => []),
      set: vi.fn(() => persistPromise),
      clear: vi.fn(async () => undefined),
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR' } }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    let settled = false;
    const resultPromise = settleModule
      .reportUsageSettle(createInput(settleModule))
      .then(result => {
        settled = true;
        return result;
      });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(settled).toBe(false);
    resolvePersist();
    await expect(resultPromise).resolves.toMatchObject({
      ok: false,
      deferred: true,
    });
  });

  it('queues release sync pending responses for idempotent compensation replay', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            ok: true,
            releaseSyncPending: true,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const input = createInput(settleModule);
    const result = await settleModule.reportUsageSettle(input);

    expect(result).toEqual({
      ok: false,
      deferred: true,
      error: {
        code: 'retryable',
        reason: 'release_sync_pending',
      },
    });
    expect(outbox.getUsageSettlementQueueSize()).toBe(1);
  });

  it('persists fatal settle errors for reconciliation without replaying them', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'SESSION_REVOKED' },
          }),
          {
            status: 401,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const input = createInput(settleModule);
    const first = await settleModule.reportUsageSettle(input);
    expect(first.ok).toBe(false);
    expect(first.deferred).toBe(false);
    expect(first.error?.code).toBe('fatal');
    expect(first.error?.reason).toBe('session_invalid');

    const outbox = await import('../usage/aiUsageSettlementOutbox');
    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
    expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);

    await settleModule.flushPendingSettleReports({
      authStore: input.authStore,
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not refresh account restriction settle errors', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'ACCOUNT_RESTRICTED' },
          }),
          {
            status: 451,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await settleModule.reportUsageSettle({
      ...createInput(settleModule),
    });

    expect(result).toMatchObject({
      ok: false,
      deferred: false,
      error: { code: 'fatal', reason: 'account_restricted' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps pricing_rate_missing to provider_not_configured and does not queue', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_ERROR',
              details: { reason: 'pricing_rate_missing' },
            },
          }),
          {
            status: 500,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const input = createInput(settleModule);
    const first = await settleModule.reportUsageSettle(input);
    expect(first.ok).toBe(false);
    expect(first.deferred).toBe(false);
    expect(first.error?.code).toBe('provider_not_configured');
    expect(first.error?.reason).toBe('server_pricing_misconfigured');

    await settleModule.flushPendingSettleReports({
      authStore: input.authStore,
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
