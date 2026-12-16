// Unit tests for AI egress report outbox IPC registration.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS,
  type PersistedAiEgressReportOutboxItem,
} from 'shared/ai/egressReportOutbox';
import { registerAiEgressReportIpc } from '../registerAiEgressReportIpc';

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

describe('registerAiEgressReportIpc', () => {
  afterEach(() => {
    handlers.clear();
    readFileMock.mockReset();
    writeFileMock.mockReset();
    unlinkMock.mockReset();
  });

  it('returns an empty array when no persisted outbox exists', async () => {
    readFileMock.mockRejectedValueOnce(new Error('missing'));
    registerAiEgressReportIpc();

    const getHandler = handlers.get(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.get);
    const result = await getHandler?.({});

    expect(result).toEqual([]);
  });

  it('writes validated outbox items with extensible provider types', async () => {
    registerAiEgressReportIpc();
    const payload: PersistedAiEgressReportOutboxItem[] = [
      {
        version: 2,
        attempts: 0,
        status: 'pending',
        firstQueuedAt: 1,
        ownerUserId: 'u-1',
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        usageIntentId: 'intent-1',
        egressTicket: 'ticket-1',
        providerType: 'STT',
        providerId: 'openai',
        operation: 'transcribe',
        requestDigest: 'digest-1',
        finishReason: 'success',
        clientTraceId: 'trace-1',
        evidenceLevel: 'weak',
        usage: {
          unit: 'token',
          inputQuantity: 100,
          outputQuantity: 50,
          imageInputTokens: 20,
        },
        persistedAt: 1,
      },
    ];

    const setHandler = handlers.get(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.set);
    await setHandler?.({}, payload);

    expect(writeFileMock).toHaveBeenCalledTimes(1);
    expect(writeFileMock.mock.calls[0]?.[1]).toContain('"providerType": "STT"');
    expect(writeFileMock.mock.calls[0]?.[1]).toContain('"imageInputTokens": 20');
  });

  it('clears the persisted outbox file', async () => {
    unlinkMock.mockResolvedValue(undefined);
    registerAiEgressReportIpc();

    const clearHandler = handlers.get(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.clear);
    await clearHandler?.({});

    expect(unlinkMock).toHaveBeenCalledTimes(1);
  });
});
