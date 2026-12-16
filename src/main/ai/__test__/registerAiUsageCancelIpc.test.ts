// Unit tests for AI usage cancel outbox IPC registration.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_CANCEL_OUTBOX_IPC_CHANNELS,
  type PersistedAiCancelOutboxItem,
} from 'shared/ai/cancelOutbox';
import { registerAiUsageCancelIpc } from '../registerAiUsageCancelIpc';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const readFileMock = vi.fn();
const writeFileMock = vi.fn();
const unlinkMock = vi.fn();

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    },
  },
  app: {
    getPath: vi.fn().mockReturnValue('/tmp'),
  },
}));

vi.mock('node:fs/promises', () => ({
  readFile: (...args: unknown[]) => readFileMock(...args),
  writeFile: (...args: unknown[]) => writeFileMock(...args),
  unlink: (...args: unknown[]) => unlinkMock(...args),
}));

describe('registerAiUsageCancelIpc', () => {
  afterEach(() => {
    handlers.clear();
    readFileMock.mockReset();
    writeFileMock.mockReset();
    unlinkMock.mockReset();
  });

  it('returns an empty array when no persisted outbox exists', async () => {
    readFileMock.mockRejectedValueOnce(new Error('missing'));
    registerAiUsageCancelIpc();

    const getHandler = handlers.get(AI_CANCEL_OUTBOX_IPC_CHANNELS.get);
    const result = await getHandler?.({});

    expect(result).toEqual([]);
  });

  it('writes validated cancel outbox items', async () => {
    registerAiUsageCancelIpc();
    const payload: PersistedAiCancelOutboxItem[] = [
      {
        version: 1,
        attempts: 0,
        status: 'pending',
        firstQueuedAt: 1,
        ownerUserId: 'u-1',
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-1',
        persistedAt: 1,
      },
    ];

    const setHandler = handlers.get(AI_CANCEL_OUTBOX_IPC_CHANNELS.set);
    await setHandler?.({}, payload);

    expect(writeFileMock).toHaveBeenCalledTimes(1);
    expect(writeFileMock.mock.calls[0]?.[1]).toContain('"usageIntentId"');
  });

  it('clears the persisted outbox file', async () => {
    unlinkMock.mockResolvedValue(undefined);
    registerAiUsageCancelIpc();

    const clearHandler = handlers.get(AI_CANCEL_OUTBOX_IPC_CHANNELS.clear);
    await clearHandler?.({});

    expect(unlinkMock).toHaveBeenCalledTimes(1);
  });
});
