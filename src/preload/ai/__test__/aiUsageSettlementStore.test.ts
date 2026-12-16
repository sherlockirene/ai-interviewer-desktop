// Unit tests for preload AI settlement outbox IPC adapter.
import { describe, expect, it, vi } from 'vitest';
import {
  AI_SETTLEMENT_OUTBOX_IPC_CHANNELS,
  type PersistedAiSettlementOutboxItem,
} from 'shared/ai/settlementOutbox';
import { createAiUsageSettlementStore } from '../usage/aiUsageSettlementStore';

const invokeMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createAiUsageSettlementStore', () => {
  it('delegates get/set/clear through IPC channels', async () => {
    const store = createAiUsageSettlementStore();
    const payload: PersistedAiSettlementOutboxItem[] = [
      {
        version: 1,
        attempts: 0,
        status: 'pending',
        firstQueuedAt: 1,
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-1',
        provider: 'openai',
        mode: 'direct',
        finishReason: 'success',
        clientTraceId: 'trace-1',
        evidenceLevel: 'weak',
        persistedAt: 1,
      },
    ];

    invokeMock.mockResolvedValueOnce(payload);
    await expect(store.get()).resolves.toEqual(payload);

    invokeMock.mockResolvedValueOnce(undefined);
    await expect(store.set(payload)).resolves.toBeUndefined();

    invokeMock.mockResolvedValueOnce(undefined);
    await expect(store.clear()).resolves.toBeUndefined();

    expect(invokeMock).toHaveBeenNthCalledWith(
      1,
      AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.get
    );
    expect(invokeMock).toHaveBeenNthCalledWith(
      2,
      AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.set,
      payload
    );
    expect(invokeMock).toHaveBeenNthCalledWith(
      3,
      AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.clear
    );
  });
});
