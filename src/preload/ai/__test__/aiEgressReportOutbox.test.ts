// Unit tests for deferred egress outcome report replay.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { MeteredOperationDescriptor } from '../../controlPlane/metered/meteredOperationDescriptor';

const descriptor: MeteredOperationDescriptor = {
  /** 中文：测试覆盖公共 LLM 计费报告，不携带任务业务字段。 */
  domain: 'ai',
  providerType: 'LLM',
  providerId: 'openai',
  operation: 'generate_answer',
  model: 'gpt-4o-mini',
  mode: 'direct',
  isServerManaged: true,
  reserve: {
    reservedAmount: 1,
    estimatedInputTokens: 10,
    estimatedOutputTokens: 20,
    expiresInSeconds: 300,
    idempotencyKeyPrefix: 'ai-reserve',
  },
  authorize: {
    requestDigest: 'pending',
  },
};

const createAuthorizePayload = (usageIntentId: string) =>
  JSON.stringify({
    /** 中文：模拟控制面签发的出站授权上下文。 */
    egressTicket: `ticket-${usageIntentId}`,
    nonce: `nonce-${usageIntentId}`,
    expiresAt: '2026-05-20T00:00:00.000Z',
    binding: {
      provider: 'openai',
      method: 'POST',
      path: '/chat/completions',
      hash: `hash-${usageIntentId}`,
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: `digest-${usageIntentId}`,
    },
    providerAuth: { delivery: 'none' },
  });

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

describe('aiEgressReportOutbox', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('queues retryable egress report failures and flushes them later', async () => {
    const { createMeteredControlPlaneAdapter } = await import(
      '../../controlPlane/metered/meteredControlPlaneAdapter'
    );
    const outbox = await import('../egress/aiEgressReportOutbox');
    const scheduler = await import('../egress/aiEgressReportScheduler');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(createAuthorizePayload('intent-1'), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'INTERNAL_ERROR' },
          }),
          {
            status: 500,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const authStore = createAuthenticatedStore();

    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore,
      clientTraceId: 'client-1',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
    });
    const authorize = await adapter.authorize({
      descriptor,
      usageIntentId: 'intent-1',
    });
    await adapter.report({
      descriptor,
      usageIntentId: 'intent-1',
      authorize,
      providerRequestId: 'provider-1',
      finishReason: 'succeeded',
    });

    expect(outbox.getEgressReportQueueSize()).toBe(1);

    await scheduler.flushPendingEgressReports({
      authStore,
      timeoutMs: 1_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(outbox.getEgressReportQueueSize()).toBe(0);
  });

  it('waits for deferred egress report persistence before returning', async () => {
    const { createMeteredControlPlaneAdapter } = await import(
      '../../controlPlane/metered/meteredControlPlaneAdapter'
    );
    const outbox = await import('../egress/aiEgressReportOutbox');
    let resolvePersist: () => void = () => {};
    const persistPromise = new Promise<void>(resolve => {
      resolvePersist = resolve;
    });
    await outbox.initializeEgressReportOutbox({
      get: vi.fn(async () => []),
      set: vi.fn(() => persistPromise),
      clear: vi.fn(async () => undefined),
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(createAuthorizePayload('intent-persist-wait'), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR' } }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const authStore = createAuthenticatedStore();
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore,
      clientTraceId: 'client-persist-wait',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
    });
    const authorize = await adapter.authorize({
      descriptor,
      usageIntentId: 'intent-persist-wait',
    });

    let settled = false;
    const resultPromise = adapter
      .report({
        descriptor,
        usageIntentId: 'intent-persist-wait',
        authorize,
        providerRequestId: 'provider-persist-wait',
        finishReason: 'succeeded',
      })
      .then(() => {
        settled = true;
      });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(settled).toBe(false);
    resolvePersist();
    await expect(resultPromise).resolves.toBeUndefined();
  });

  it('persists normalized usage when retryable egress report is queued', async () => {
    const { createMeteredControlPlaneAdapter } = await import(
      '../../controlPlane/metered/meteredControlPlaneAdapter'
    );
    const outbox = await import('../egress/aiEgressReportOutbox');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(createAuthorizePayload('intent-usage-persist'), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR' } }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const store = {
      get: vi.fn(async () => []),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    };
    await outbox.initializeEgressReportOutbox(store);

    const authStore = createAuthenticatedStore();
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore,
      clientTraceId: 'client-usage-persist',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
      getUsage: () => ({
        unit: 'token',
        quantity: 150,
        inputQuantity: 100,
        outputQuantity: 50,
        textInputTokens: 80,
        imageInputTokens: 20,
      }),
      getOutcomeMetadata: () => ({
        providerRequestIdSource: 'provider_native',
        usageSource: 'provider_response',
      }),
    });
    const authorize = await adapter.authorize({
      descriptor,
      usageIntentId: 'intent-usage-persist',
    });
    await adapter.report({
      descriptor,
      usageIntentId: 'intent-usage-persist',
      authorize,
      providerRequestId: 'provider-usage-persist',
      finishReason: 'succeeded',
    });
    await outbox.waitForEgressReportPersistence();

    expect(store.set).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          usageIntentId: 'intent-usage-persist',
          providerRequestId: 'provider-usage-persist',
          providerRequestIdSource: 'provider_native',
          usageSource: 'provider_response',
          usage: {
            unit: 'token',
            quantity: 150,
            inputQuantity: 100,
            outputQuantity: 50,
            textInputTokens: 80,
            imageInputTokens: 20,
          },
        }),
      ])
    );
  });

  it('restores persisted egress report items and persists queue changes', async () => {
    const outbox = await import('../egress/aiEgressReportOutbox');
    const persistedItems = [
      {
        version: 1 as const,
        ownerUserId: 'u-1',
        attempts: 0,
        status: 'pending' as const,
        firstQueuedAt: 1,
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-persisted',
        egressTicket: 'ticket-persisted',
        providerType: 'LLM' as const,
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: 'digest-persisted',
        finishReason: 'success' as const,
        clientTraceId: 'client-persisted',
        evidenceLevel: 'weak' as const,
        persistedAt: 1,
      },
    ];
    const store = {
      get: vi.fn(async () => persistedItems),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    };

    await outbox.initializeEgressReportOutbox(store);

    expect(outbox.getEgressReportQueueSize()).toBe(1);

    outbox.enqueueEgressReport({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: createAuthenticatedStore(),
      usageIntentId: 'intent-new',
      egressTicket: 'ticket-new',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: 'digest-new',
      finishReason: 'success',
      clientTraceId: 'client-new',
      evidenceLevel: 'weak',
    });

    await outbox.waitForEgressReportPersistence();

    expect(store.set).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          usageIntentId: 'intent-new',
          egressTicket: 'ticket-new',
        }),
      ])
    );
  });

  it('waits for persisted egress report hydration before flushing', async () => {
    const outbox = await import('../egress/aiEgressReportOutbox');
    const scheduler = await import('../egress/aiEgressReportScheduler');
    const persistedItems = [
      {
        version: 1 as const,
        ownerUserId: 'u-1',
        attempts: 0,
        status: 'pending' as const,
        firstQueuedAt: Date.now(),
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-hydrate-flush',
        egressTicket: 'ticket-hydrate-flush',
        providerType: 'LLM' as const,
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: 'digest-hydrate-flush',
        finishReason: 'success' as const,
        clientTraceId: 'trace-hydrate-flush',
        evidenceLevel: 'weak' as const,
        persistedAt: 1,
      },
    ];
    let resolveGet: (items: typeof persistedItems) => void = () => {
      throw new Error('hydration resolver was not registered');
    };
    const store = {
      get: vi.fn(
        () =>
          new Promise<typeof persistedItems>(resolve => {
            resolveGet = resolve;
          })
      ),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    };
    void outbox.initializeEgressReportOutbox(store);
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const flushPromise = scheduler.flushPendingEgressReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });
    resolveGet(persistedItems);
    await flushPromise;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(outbox.getEgressReportQueueSize()).toBe(0);
  });

  it('keeps drained egress reports persisted until flush finalizes', async () => {
    const outbox = await import('../egress/aiEgressReportOutbox');
    const store = {
      get: vi.fn(async () => []),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    };
    await outbox.initializeEgressReportOutbox(store);
    outbox.enqueueEgressReport({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: createAuthenticatedStore(),
      usageIntentId: 'intent-drain',
      egressTicket: 'ticket-drain',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: 'digest-drain',
      finishReason: 'success',
      clientTraceId: 'client-drain',
      evidenceLevel: 'weak',
    });
    await outbox.waitForEgressReportPersistence();
    store.set.mockClear();
    store.clear.mockClear();

    const drained = outbox.drainEgressReportQueue({
      authStore: createAuthenticatedStore(),
    });
    await outbox.waitForEgressReportPersistence();

    expect(drained).toHaveLength(1);
    expect(store.clear).not.toHaveBeenCalled();
    expect(store.set).not.toHaveBeenCalledWith([]);

    await outbox.finalizeEgressReportDrain();
    await outbox.waitForEgressReportPersistence();

    expect(store.clear).toHaveBeenCalledTimes(1);
  });

  it('persists a canonical queue snapshot after a mixed drain finalizes', async () => {
    const outbox = await import('../egress/aiEgressReportOutbox');
    const store = {
      get: vi.fn(async () => []),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    };
    await outbox.initializeEgressReportOutbox(store);
    const authStore = createAuthenticatedStore();
    for (const usageIntentId of ['intent-success', 'intent-failed']) {
      outbox.enqueueEgressReport({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore,
        usageIntentId,
        egressTicket: `ticket-${usageIntentId}`,
        providerType: 'LLM',
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: `digest-${usageIntentId}`,
        finishReason: 'success',
        clientTraceId: `client-${usageIntentId}`,
        evidenceLevel: 'weak',
      });
    }
    await outbox.waitForEgressReportPersistence();
    store.set.mockClear();
    store.clear.mockClear();

    const drained = outbox.drainEgressReportQueue({ authStore });
    const failed = drained.find(
      item => item.payload.usageIntentId === 'intent-failed'
    );
    expect(failed).toBeDefined();
    if (!failed) {
      throw new Error('failed item should be drained');
    }

    outbox.requeueEgressReport(failed);
    await outbox.finalizeEgressReportDrain();
    await outbox.waitForEgressReportPersistence();

    expect(store.set).toHaveBeenLastCalledWith([
      expect.objectContaining({
        usageIntentId: 'intent-failed',
      }),
    ]);
  });

  it('does not replay a deferred egress report before nextAttemptAt', async () => {
    const outbox = await import('../egress/aiEgressReportOutbox');
    const scheduler = await import('../egress/aiEgressReportScheduler');
    outbox.requeueEgressReport({
      ownerUserId: 'u-1',
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore: createAuthenticatedStore(),
        usageIntentId: 'intent-backoff',
        egressTicket: 'ticket-backoff',
        providerType: 'LLM',
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: 'digest-backoff',
        finishReason: 'success',
        clientTraceId: 'client-backoff',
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
        new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await scheduler.flushPendingEgressReports({
      authStore: createAuthenticatedStore(),
      timeoutMs: 1_000,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(outbox.getEgressReportQueueSize()).toBe(1);
  });

  it('moves fatal egress report errors to reconcile_pending without retry backoff', async () => {
    const outbox = await import('../egress/aiEgressReportOutbox');
    const scheduler = await import('../egress/aiEgressReportScheduler');
    const authStore = createAuthenticatedStore();
    outbox.enqueueEgressReport({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore,
      usageIntentId: 'intent-fatal-egress',
      egressTicket: 'ticket-fatal-egress',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: 'digest-fatal-egress',
      finishReason: 'success',
      clientTraceId: 'trace-fatal-egress',
      evidenceLevel: 'weak',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: { code: 'TICKET_INVALID' },
            }),
            {
              status: 412,
              headers: { 'content-type': 'application/json' },
            }
          )
      )
    );

    await scheduler.flushPendingEgressReports({
      authStore,
      timeoutMs: 1_000,
    });

    expect(outbox.getEgressReportQueueSize()).toBe(0);
    expect(outbox.getEgressReportReconcilePendingCount()).toBe(1);
    expect(outbox.getEgressReportStatusSnapshot()).toMatchObject({
      pendingCount: 0,
      reconcilePendingCount: 1,
      dueCount: 0,
    });
  });

  it('moves over-age egress reports to reconcile_pending without network replay', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(8 * 24 * 60 * 60 * 1_000);
      const outbox = await import('../egress/aiEgressReportOutbox');
      const scheduler = await import('../egress/aiEgressReportScheduler');
      const authStore = createAuthenticatedStore();
      outbox.requeueEgressReport({
        ownerUserId: 'u-1',
        payload: {
          baseUrl: 'http://localhost:8787',
          timeoutMs: 1_000,
          authStore,
          usageIntentId: 'intent-over-age-egress',
          egressTicket: 'ticket-over-age-egress',
          providerType: 'LLM',
          providerId: 'openai',
          operation: 'generate_answer',
          requestDigest: 'digest-over-age-egress',
          finishReason: 'success',
          clientTraceId: 'trace-over-age-egress',
          evidenceLevel: 'weak',
        },
        attempts: 1,
        status: 'pending',
        firstQueuedAt: 1,
        nextAttemptAt: 1,
      });
      const fetchMock = vi.fn(
        async () =>
          new Response(JSON.stringify({ accepted: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );
      vi.stubGlobal('fetch', fetchMock);

      await scheduler.flushPendingEgressReports({
        authStore,
        timeoutMs: 1_000,
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(outbox.getEgressReportQueueSize()).toBe(0);
      expect(outbox.getEgressReportReconcilePendingCount()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports due retry counts and the next scheduled attempt', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const outbox = await import('../egress/aiEgressReportOutbox');
      const authStore = createAuthenticatedStore();

      for (const [usageIntentId, nextAttemptAt] of [
        ['intent-due', 9_000],
        ['intent-later', 30_000],
      ] as const) {
        outbox.requeueEgressReport({
          ownerUserId: 'u-1',
          payload: {
            baseUrl: 'http://localhost:8787',
            timeoutMs: 1_000,
            authStore,
            usageIntentId,
            egressTicket: `ticket-${usageIntentId}`,
            providerType: 'LLM',
            providerId: 'openai',
            operation: 'generate_answer',
            requestDigest: `digest-${usageIntentId}`,
            finishReason: 'success',
            clientTraceId: `trace-${usageIntentId}`,
            evidenceLevel: 'weak',
          },
          attempts: 1,
          status: 'pending',
          firstQueuedAt: 1,
          nextAttemptAt,
        });
      }

      expect(outbox.getEgressReportStatusSnapshot()).toEqual({
        pendingCount: 2,
        reconcilePendingCount: 0,
        dueCount: 1,
        nextAttemptAt: 30_000,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects flush readiness when egress report hydration hangs', async () => {
    vi.useFakeTimers();
    try {
      const outbox = await import('../egress/aiEgressReportOutbox');
      const scheduler = await import('../egress/aiEgressReportScheduler');
      const store = {
        get: vi.fn(
          () =>
            new Promise<never>(() => {
              // 永不 resolve，模拟磁盘读取挂起
            })
        ),
        set: vi.fn(async () => undefined),
        clear: vi.fn(async () => undefined),
      };
      void outbox.initializeEgressReportOutbox(store);
      const fetchMock = vi.fn(
        async () =>
          new Response(JSON.stringify({ accepted: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );
      vi.stubGlobal('fetch', fetchMock);

      const flushPromise = scheduler.flushPendingEgressReports({
        authStore: createAuthenticatedStore(),
        timeoutMs: 1_000,
      });

      vi.advanceTimersByTime(15_000);

      await expect(flushPromise).rejects.toThrow(
        'egress report outbox readiness timeout'
      );
      expect(fetchMock).toHaveBeenCalledTimes(0);
    } finally {
      vi.useRealTimers();
    }
  });

});
