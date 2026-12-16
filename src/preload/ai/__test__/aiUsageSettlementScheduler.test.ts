// Unit tests for deferred usage settlement replay scheduling.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

const createAuthenticatedStore = (userId = 'u-1') => {
  const store = createAuthSessionStore();
  store.setAuthenticated({
    userId,
    sessionId: `s-${userId}`,
    deviceId: `d-${userId}`,
    accessToken: 'token-1',
    refreshToken: 'refresh-1',
    lastAuthAt: Date.now(),
  });
  return store;
};

describe('aiUsageSettlementScheduler', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('flushes queued items successfully', async () => {
    const { preloadLogger } = await import('../../logger');
    const infoSpy = vi
      .spyOn(preloadLogger, 'info')
      .mockImplementation(() => undefined);
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: createAuthenticatedStore('u-1'),
      usageIntentId: 'intent-1',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-1',
      evidenceLevel: 'weak',
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
    expect(infoSpy).toHaveBeenCalledWith(
      '[ai] usage settle replay flush started',
      { retryableCount: 1 }
    );
    expect(infoSpy).toHaveBeenCalledWith(
      '[ai] usage settle replay succeeded',
      expect.objectContaining({
        usageIntentId: 'intent-1',
        previousStatus: 'pending',
        attempts: 0,
      })
    );
  });

  it('requeues failed items after a flush attempt', async () => {
    const { preloadLogger } = await import('../../logger');
    const infoSpy = vi
      .spyOn(preloadLogger, 'info')
      .mockImplementation(() => undefined);
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: createAuthenticatedStore('u-1'),
      usageIntentId: 'intent-2',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-2',
      evidenceLevel: 'weak',
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'RATE_LIMITED' },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(outbox.getUsageSettlementQueueSize()).toBe(1);
    expect(infoSpy).toHaveBeenCalledWith(
      '[ai] usage settle replay deferred',
      expect.objectContaining({
        usageIntentId: 'intent-2',
        attempts: 1,
        errorCode: 'retryable',
      })
    );
  });

  it('uses retryAfterSeconds from retryable settle errors for the next attempt', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const outbox = await import('../usage/aiUsageSettlementOutbox');
      const scheduler = await import('../usage/aiUsageSettlementScheduler');

      outbox.enqueueUsageSettlement({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore: createAuthenticatedStore('u-1'),
        usageIntentId: 'intent-retry-after',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-retry-after',
        evidenceLevel: 'weak',
      });

      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({
                error: {
                  code: 'RATE_LIMITED',
                  details: {
                    retryAfterSeconds: 30,
                    retryAfterMode: 'exact',
                  },
                },
              }),
              {
                status: 429,
                headers: { 'content-type': 'application/json' },
              }
            )
        )
      );

      await scheduler.flushPendingSettleReports({
        authStore: createAuthenticatedStore(),
        timeoutMs: 1_000,
      });

      expect(outbox.getUsageSettlementStatusSnapshot()).toEqual({
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 0,
        nextAttemptAt: 40_000,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves fatal settle errors to reconcile_pending without retry backoff', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: createAuthenticatedStore('u-1'),
      usageIntentId: 'intent-fatal',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-fatal',
      evidenceLevel: 'weak',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: { code: 'USAGE_INTENT_INVALID_STATE' },
            }),
            {
              status: 422,
              headers: { 'content-type': 'application/json' },
            }
          )
      )
    );

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
    expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);
    expect(outbox.getUsageSettlementStatusSnapshot()).toMatchObject({
      pendingCount: 0,
      reconcilePendingCount: 1,
      dueCount: 0,
    });
  });

  it('moves over-age settlement reports to reconcile_pending without network replay', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(8 * 24 * 60 * 60 * 1_000);
      const outbox = await import('../usage/aiUsageSettlementOutbox');
      const scheduler = await import('../usage/aiUsageSettlementScheduler');

      outbox.requeueUsageSettlement({
        ownerUserId: 'u-1',
        payload: {
          baseUrl: 'http://localhost:8787',
          timeoutMs: 1_000,
          authStore: createAuthenticatedStore('u-1'),
          usageIntentId: 'intent-over-age',
          provider: 'openai',
          mode: 'direct',
          finishReason: 'success',
          clientTraceId: 'trace-over-age',
          evidenceLevel: 'weak',
        },
        attempts: 1,
        status: 'pending',
        firstQueuedAt: 1,
        nextAttemptAt: 1,
      });
      const fetchMock = vi.fn(
        async () =>
          new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );
      vi.stubGlobal('fetch', fetchMock);

      await scheduler.flushPendingSettleReports({
        authStore: createAuthenticatedStore(),
        timeoutMs: 1_000,
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(outbox.getUsageSettlementQueueSize()).toBe(0);
      expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not retry a deferred settlement before nextAttemptAt', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.requeueUsageSettlement({
      ownerUserId: 'u-1',
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore: createAuthenticatedStore('u-1'),
        usageIntentId: 'intent-backoff',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-backoff',
        evidenceLevel: 'weak',
      },
      attempts: 1,
      status: 'pending',
      firstQueuedAt: 1,
      lastAttemptAt: 2,
      nextAttemptAt: Date.now() + 60_000,
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(outbox.getUsageSettlementQueueSize()).toBe(1);
  });

  it('moves items to reconcile_pending after retry limit is reached', async () => {
    const { preloadLogger } = await import('../../logger');
    const warnSpy = vi
      .spyOn(preloadLogger, 'warn')
      .mockImplementation(() => undefined);
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.requeueUsageSettlement({
      ownerUserId: 'u-1',
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore: createAuthenticatedStore('u-1'),
        usageIntentId: 'intent-3',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-3',
        evidenceLevel: 'weak',
      },
      attempts: 2,
      status: 'pending',
      firstQueuedAt: Date.now(),
      lastAttemptAt: 2,
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'RATE_LIMITED' },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
    expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);
    expect(warnSpy).toHaveBeenCalledWith(
      '[ai] usage settle moved to reconcile_pending',
      expect.objectContaining({
        usageIntentId: 'intent-3',
        attempts: 3,
        errorCode: 'retryable',
      })
    );
  });

  it('does not automatically retry reconcile_pending items on a later flush', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.markUsageSettlementReconcilePending({
      ownerUserId: 'u-1',
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore: createAuthenticatedStore('u-1'),
        usageIntentId: 'intent-4',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-4',
        evidenceLevel: 'weak',
      },
      attempts: 3,
      status: 'reconcile_pending',
      firstQueuedAt: 1,
      lastAttemptAt: 2,
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
    expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);
  });

  it('does not replay another user’s queued settlements', async () => {
    const { preloadLogger } = await import('../../logger');
    const infoSpy = vi
      .spyOn(preloadLogger, 'info')
      .mockImplementation(() => undefined);
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const scheduler = await import('../usage/aiUsageSettlementScheduler');

    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: createAuthenticatedStore('u-1'),
      usageIntentId: 'intent-user-a',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-user-a',
      evidenceLevel: 'weak',
    });

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingSettleReports({
      authStore: createAuthenticatedStore('u-2'),
      timeoutMs: 1_000,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(infoSpy).toHaveBeenCalledWith(
      '[ai] usage settle replay skipped (owner mismatch)',
      expect.objectContaining({
        retryableCount: 0,
        totalRetryableCount: 1,
      })
    );
    expect(
      outbox.getUsageSettlementStatusSnapshot({
        authStore: createAuthenticatedStore('u-1'),
      })
    ).toEqual({
      pendingCount: 1,
      reconcilePendingCount: 0,
      dueCount: 1,
    });
    expect(
      outbox.getUsageSettlementStatusSnapshot({
        authStore: createAuthenticatedStore('u-2'),
      })
    ).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });
  });
});
