// Unit tests for AI outbox owner isolation after persistence restore.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersistedAiEgressReportOutboxItem } from 'shared/ai/egressReportOutbox';
import type { PersistedAiSettlementOutboxItem } from 'shared/ai/settlementOutbox';

const createAuthStore = (userId: string) =>
  ({
    getSnapshot: () => ({ userId }),
  }) as never;

describe('ai outbox owner scope', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('does not drain legacy ownerless egress reports for the current user', async () => {
    const {
      drainEgressReportQueue,
      initializeEgressReportOutbox,
    } = await import('../egress/aiEgressReportOutbox');

    await initializeEgressReportOutbox({
      get: vi.fn(async () => [
        {
          version: 1,
          ownerUserId: null,
          attempts: 0,
          status: 'pending',
          firstQueuedAt: 1,
          baseUrl: 'https://api.example.com',
          timeoutMs: 1000,
          usageIntentId: 'usage-1',
          egressTicket: 'ticket-1',
          providerType: 'LLM',
          providerId: 'openai',
          operation: 'answer',
          requestDigest: 'digest-1',
          finishReason: 'success',
          clientTraceId: 'client-trace-1',
          evidenceLevel: 'strong',
          persistedAt: 1,
        },
      ] as PersistedAiEgressReportOutboxItem[]),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    });

    expect(
      drainEgressReportQueue({ authStore: createAuthStore('user-1') })
    ).toEqual([]);
  });

  it('does not drain legacy ownerless settlements for the current user', async () => {
    const {
      drainUsageSettlementQueue,
      initializeUsageSettlementOutbox,
    } = await import('../usage/aiUsageSettlementOutbox');

    await initializeUsageSettlementOutbox({
      get: vi.fn(async () => [
        {
          version: 2,
          ownerUserId: null,
          attempts: 0,
          status: 'pending',
          firstQueuedAt: 1,
          baseUrl: 'https://api.example.com',
          timeoutMs: 1000,
          usageIntentId: 'usage-1',
          provider: 'openai',
          mode: 'chat',
          usage: { unit: 'points', quantity: 1 },
          finishReason: 'success',
          clientTraceId: 'client-trace-1',
          evidenceLevel: 'strong',
          persistedAt: 1,
        },
      ] as PersistedAiSettlementOutboxItem[]),
      set: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    });

    expect(
      drainUsageSettlementQueue({ authStore: createAuthStore('user-1') })
    ).toEqual([]);
  });

  it('blocks egress flush readiness after persistence failure', async () => {
    const {
      enqueueEgressReport,
      ensureEgressReportOutboxReady,
      initializeEgressReportOutbox,
      waitForEgressReportPersistence,
    } = await import('../egress/aiEgressReportOutbox');

    await initializeEgressReportOutbox({
      get: vi.fn(async () => []),
      set: vi.fn(async () => {
        throw new Error('disk full');
      }),
      clear: vi.fn(async () => undefined),
    });

    enqueueEgressReport({
      authStore: createAuthStore('user-1'),
      baseUrl: 'https://api.example.com',
      timeoutMs: 1000,
      usageIntentId: 'usage-1',
      egressTicket: 'ticket-1',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'answer',
      requestDigest: 'digest-1',
      finishReason: 'success',
      clientTraceId: 'client-trace-1',
      evidenceLevel: 'strong',
    });
    await waitForEgressReportPersistence();

    await expect(ensureEgressReportOutboxReady()).rejects.toThrow('disk full');
  });

  it('blocks settlement flush readiness after persistence failure', async () => {
    const {
      enqueueUsageSettlement,
      ensureUsageSettlementOutboxReady,
      initializeUsageSettlementOutbox,
      waitForUsageSettlementPersistence,
    } = await import('../usage/aiUsageSettlementOutbox');

    await initializeUsageSettlementOutbox({
      get: vi.fn(async () => []),
      set: vi.fn(async () => {
        throw new Error('disk full');
      }),
      clear: vi.fn(async () => undefined),
    });

    enqueueUsageSettlement({
      authStore: createAuthStore('user-1'),
      baseUrl: 'https://api.example.com',
      timeoutMs: 1000,
      usageIntentId: 'usage-1',
      provider: 'openai',
      mode: 'chat',
      usage: { unit: 'points', quantity: 1 },
      finishReason: 'success',
      clientTraceId: 'client-trace-1',
      evidenceLevel: 'strong',
    });
    await waitForUsageSettlementPersistence();

    await expect(ensureUsageSettlementOutboxReady()).rejects.toThrow(
      'disk full'
    );
  });
});
