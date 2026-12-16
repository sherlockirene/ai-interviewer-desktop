// Unit tests for deferred usage cancel compensation.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

type CancelModule = typeof import('../usage/aiUsageCancel');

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

const createInput = () => ({
  baseUrl: 'http://localhost:8787',
  timeoutMs: 1_000,
  authStore: createAuthenticatedStore(),
  usageIntentId: 'intent-1',
});

describe('aiUsageCancel', () => {
  let cancelModule: CancelModule;

  beforeEach(async () => {
    vi.resetModules();
    cancelModule = await import('../usage/aiUsageCancel');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('queues retryable cancel errors and flushes them later', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR' } }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ balance: 100, replayed: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const input = createInput();
    const first = await cancelModule.cancelUsageIntent(input);

    expect(first).toMatchObject({
      ok: false,
      deferred: true,
      error: { code: 'retryable', reason: 'usage_cancel_pending' },
    });
    expect(cancelModule.getUsageCancelQueueSize()).toBe(1);

    await cancelModule.flushPendingCancelReports({
      authStore: input.authStore,
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cancelModule.getUsageCancelQueueSize()).toBe(0);
  });

  it('waits for deferred cancel persistence before returning', async () => {
    const outbox = await import('../usage/aiUsageCancelOutbox');
    let resolvePersist: () => void = () => {};
    const persistPromise = new Promise<void>(resolve => {
      resolvePersist = resolve;
    });
    await outbox.initializeUsageCancelOutbox({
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
    const resultPromise = cancelModule.cancelUsageIntent(createInput()).then(result => {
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

  it('does not refresh account restriction cancel errors', async () => {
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

    const result = await cancelModule.cancelUsageIntent({
      ...createInput(),
    });

    expect(result).toMatchObject({
      ok: false,
      deferred: false,
      error: { code: 'fatal', reason: 'account_restricted' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
