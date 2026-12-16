// Unit tests for the in-memory usage settlement outbox.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

const createAuthenticatedStore = (userId: string) => {
  const store = createAuthSessionStore();
  store.setAuthenticated({
    userId,
    sessionId: `session-${userId}`,
    deviceId: `device-${userId}`,
    accessToken: 'token',
    refreshToken: 'refresh',
    lastAuthAt: Date.now(),
  });
  return store;
};

describe('aiUsageSettlementOutbox', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('enqueues, reports size, and drains items', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');

    expect(outbox.getUsageSettlementQueueSize()).toBe(0);

    const item = {
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      usageIntentId: 'intent-1',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success' as const,
      clientTraceId: 'trace-1',
      evidenceLevel: 'weak' as const,
    };
    outbox.enqueueUsageSettlement(item);

    expect(outbox.getUsageSettlementQueueSize()).toBe(1);
    const drained = outbox.drainUsageSettlementQueue();
    expect(drained).toHaveLength(1);
    expect(drained[0]?.payload).toEqual(item);
    expect(drained[0]?.attempts).toBe(0);
    expect(drained[0]?.status).toBe('pending');
    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
  });

  it('requeues drained items', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');

    const item = {
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      usageIntentId: 'intent-2',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'failed' as const,
      clientTraceId: 'trace-2',
      evidenceLevel: 'weak' as const,
    };

    outbox.requeueUsageSettlement({
      ownerUserId: null,
      payload: item,
      attempts: 0,
      status: 'pending',
      firstQueuedAt: 1,
    });

    expect(outbox.getUsageSettlementQueueSize()).toBe(1);
    const drained = outbox.drainUsageSettlementQueue();
    expect(drained).toHaveLength(1);
    expect(drained[0]?.payload).toEqual(item);
  });

  it('hydrates from the persisted store once', async () => {
    const { preloadLogger } = await import('../../logger');
    const infoSpy = vi
      .spyOn(preloadLogger, 'info')
      .mockImplementation(() => undefined);
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const store = {
      get: vi.fn().mockResolvedValue([
        {
          version: 1,
          attempts: 1,
          status: 'pending',
          firstQueuedAt: 1,
          lastAttemptAt: 2,
          baseUrl: 'http://localhost:8787',
          timeoutMs: 1_000,
          usageIntentId: 'intent-3',
          provider: 'openai',
          mode: 'direct',
          finishReason: 'success',
          clientTraceId: 'trace-3',
          evidenceLevel: 'weak',
          persistedAt: 1,
        },
      ]),
      set: vi.fn(),
      clear: vi.fn(),
    };

    await outbox.initializeUsageSettlementOutbox(store);
    await outbox.ensureUsageSettlementOutboxReady();

    expect(store.get).toHaveBeenCalledTimes(1);
    expect(outbox.getUsageSettlementQueueSize()).toBe(1);
    expect(infoSpy).toHaveBeenCalledWith(
      '[ai] usage settlement outbox restored',
      expect.objectContaining({
        restoredCount: 1,
        retryableCount: 1,
        pendingCount: 1,
        reconcilePendingCount: 0,
        legacyOwnerNullCount: 1,
      })
    );
    const drained = outbox.drainUsageSettlementQueue();
    expect(drained).toHaveLength(1);
    expect(drained[0]).toMatchObject({
      attempts: 1,
      status: 'pending',
      firstQueuedAt: 1,
      lastAttemptAt: 2,
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-3',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-3',
        evidenceLevel: 'weak',
      },
    });
  });

  it('persists enqueued items to the backing store', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const store = {
      get: vi.fn().mockResolvedValue([]),
      set: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn().mockResolvedValue(undefined),
    };

    await outbox.initializeUsageSettlementOutbox(store);
    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      usageIntentId: 'intent-persist',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success' as const,
      clientTraceId: 'trace-persist',
      evidenceLevel: 'weak' as const,
      providerRequestIdSource: 'client_generated' as const,
      usageSource: 'client_telemetry' as const,
    });
    await outbox.waitForUsageSettlementPersistence();

    expect(store.set).toHaveBeenCalledTimes(1);
    expect(store.set.mock.calls[0]?.[0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          usageIntentId: 'intent-persist',
          status: 'pending',
          providerRequestIdSource: 'client_generated',
          usageSource: 'client_telemetry',
        }),
      ])
    );
    expect(store.clear).not.toHaveBeenCalled();
  });

  it('does not clear persisted items before a drained item is requeued', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const store = {
      get: vi.fn().mockResolvedValue([]),
      set: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn().mockResolvedValue(undefined),
    };

    await outbox.initializeUsageSettlementOutbox(store);
    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      usageIntentId: 'intent-requeue',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success' as const,
      clientTraceId: 'trace-requeue',
      evidenceLevel: 'weak' as const,
    });
    await outbox.waitForUsageSettlementPersistence();
    store.set.mockClear();
    store.clear.mockClear();

    const [drainedItem] = outbox.drainUsageSettlementQueue();
    expect(drainedItem).toBeDefined();
    if (!drainedItem) {
      throw new Error('drainedItem should be defined');
    }
    outbox.requeueUsageSettlement(drainedItem);
    await outbox.waitForUsageSettlementPersistence();

    expect(store.clear).not.toHaveBeenCalled();
    expect(store.set).toHaveBeenCalledTimes(1);
    expect(store.set.mock.calls[0]?.[0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          usageIntentId: 'intent-requeue',
          status: 'pending',
        }),
      ])
    );
  });

  it('persists a canonical queue snapshot after a mixed drain finalizes', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const store = {
      get: vi.fn().mockResolvedValue([]),
      set: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn().mockResolvedValue(undefined),
    };

    await outbox.initializeUsageSettlementOutbox(store);
    for (const usageIntentId of ['intent-success', 'intent-failed']) {
      outbox.enqueueUsageSettlement({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId,
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success' as const,
        clientTraceId: `trace-${usageIntentId}`,
        evidenceLevel: 'weak' as const,
      });
    }
    await outbox.waitForUsageSettlementPersistence();
    store.set.mockClear();
    store.clear.mockClear();

    const drained = outbox.drainUsageSettlementQueue();
    const failed = drained.find(
      item => item.payload.usageIntentId === 'intent-failed'
    );
    expect(failed).toBeDefined();
    if (!failed) {
      throw new Error('failed item should be drained');
    }

    outbox.requeueUsageSettlement(failed);
    await outbox.finalizeUsageSettlementDrain();
    await outbox.waitForUsageSettlementPersistence();

    expect(store.set).toHaveBeenLastCalledWith([
      expect.objectContaining({
        usageIntentId: 'intent-failed',
      }),
    ]);
  });

  it('keeps reconcile_pending items out of pending counts and retry drains', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');

    outbox.markUsageSettlementReconcilePending({
      ownerUserId: null,
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-4',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-4',
        evidenceLevel: 'weak',
      },
      attempts: 3,
      status: 'pending',
      firstQueuedAt: 1,
      lastAttemptAt: 2,
    });

    expect(outbox.getUsageSettlementQueueSize()).toBe(0);
    expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);
    expect(outbox.drainUsageSettlementQueue()).toEqual([]);
    expect(outbox.getUsageSettlementReconcilePendingCount()).toBe(1);
  });

  it('reports due retry counts and the next scheduled attempt', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const outbox = await import('../usage/aiUsageSettlementOutbox');

      outbox.requeueUsageSettlement({
        ownerUserId: null,
        payload: {
          baseUrl: 'http://localhost:8787',
          timeoutMs: 1_000,
          usageIntentId: 'intent-due',
          provider: 'openai',
          mode: 'direct',
          finishReason: 'success',
          clientTraceId: 'trace-due',
          evidenceLevel: 'weak',
        },
        attempts: 1,
        status: 'pending',
        firstQueuedAt: 1,
        nextAttemptAt: 9_000,
      });
      outbox.requeueUsageSettlement({
        ownerUserId: null,
        payload: {
          baseUrl: 'http://localhost:8787',
          timeoutMs: 1_000,
          usageIntentId: 'intent-later',
          provider: 'openai',
          mode: 'direct',
          finishReason: 'success',
          clientTraceId: 'trace-later',
          evidenceLevel: 'weak',
        },
        attempts: 1,
        status: 'pending',
        firstQueuedAt: 1,
        nextAttemptAt: 30_000,
      });

      expect(outbox.getUsageSettlementStatusSnapshot()).toEqual({
        pendingCount: 2,
        reconcilePendingCount: 0,
        dueCount: 1,
        nextAttemptAt: 30_000,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('emits snapshot updates when queue state changes', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const listener = vi.fn();

    const unsubscribe = outbox.subscribeUsageSettlementStatus(listener);

    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      usageIntentId: 'intent-5',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success' as const,
      clientTraceId: 'trace-5',
      evidenceLevel: 'weak' as const,
    });
    outbox.drainUsageSettlementQueue();

    expect(listener.mock.calls).toEqual([
      [
        {
          pendingCount: 0,
          reconcilePendingCount: 0,
          dueCount: 0,
        },
      ],
      [
        {
          pendingCount: 1,
          reconcilePendingCount: 0,
          dueCount: 1,
        },
      ],
      [
        {
          pendingCount: 0,
          reconcilePendingCount: 0,
          dueCount: 0,
        },
      ],
    ]);

    unsubscribe();
  });

  it('isolates counts and drains by the current authenticated user', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const userA = createAuthenticatedStore('u-1');
    const userB = createAuthenticatedStore('u-2');

    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: userA,
      usageIntentId: 'intent-a',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success' as const,
      clientTraceId: 'trace-a',
      evidenceLevel: 'weak' as const,
    });
    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: userB,
      usageIntentId: 'intent-b',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success' as const,
      clientTraceId: 'trace-b',
      evidenceLevel: 'weak' as const,
    });

    expect(
      outbox.getUsageSettlementStatusSnapshot({ authStore: userA })
    ).toEqual({
      pendingCount: 1,
      reconcilePendingCount: 0,
      dueCount: 1,
    });
    expect(
      outbox.getUsageSettlementStatusSnapshot({ authStore: userB })
    ).toEqual({
      pendingCount: 1,
      reconcilePendingCount: 0,
      dueCount: 1,
    });

    const drainedByUserB = outbox.drainUsageSettlementQueue({
      authStore: userB,
    });

    expect(drainedByUserB).toHaveLength(1);
    expect(drainedByUserB[0]?.payload.usageIntentId).toBe('intent-b');
    expect(
      outbox.getUsageSettlementStatusSnapshot({ authStore: userA })
    ).toEqual({
      pendingCount: 1,
      reconcilePendingCount: 0,
      dueCount: 1,
    });
    expect(
      outbox.getUsageSettlementStatusSnapshot({ authStore: userB })
    ).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });
  });

  it('does not drain legacy null-owner items for authenticated users', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const authStore = createAuthenticatedStore('u-1');

    outbox.requeueUsageSettlement({
      ownerUserId: null,
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-legacy',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-legacy',
        evidenceLevel: 'weak',
      },
      attempts: 0,
      status: 'pending',
      firstQueuedAt: 1,
    });

    const drained = outbox.drainUsageSettlementQueue({ authStore });
    expect(drained).toHaveLength(0);
  });

  it('migrates retried legacy item owner to current user', async () => {
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const authStore = createAuthenticatedStore('u-1');

    const retried = outbox.createRetriedUsageSettlement(
      {
        ownerUserId: null,
        payload: {
          baseUrl: 'http://localhost:8787',
          timeoutMs: 1_000,
          usageIntentId: 'intent-legacy-retry',
          provider: 'openai',
          mode: 'direct',
          finishReason: 'success',
          clientTraceId: 'trace-legacy-retry',
          evidenceLevel: 'weak',
        },
        attempts: 0,
        status: 'pending',
        firstQueuedAt: 1,
      },
      {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore,
        usageIntentId: 'intent-legacy-retry',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-legacy-retry',
        evidenceLevel: 'weak',
      }
    );

    expect(retried.ownerUserId).toBe('u-1');
  });
});
