// Registers IPC handlers for persisted AI settlement outbox storage.
import { app, ipcMain } from 'electron';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AI_SETTLEMENT_OUTBOX_IPC_CHANNELS,
  type PersistedAiSettlementOutboxItem,
} from 'shared/ai/settlementOutbox';

const AI_SETTLEMENT_OUTBOX_FILE = 'ai-settlement-outbox.json';

const resolveFilePath = (): string =>
  join(app.getPath('userData'), AI_SETTLEMENT_OUTBOX_FILE);

const isPersistedItem = (
  value: unknown
): value is PersistedAiSettlementOutboxItem => {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as PersistedAiSettlementOutboxItem;
  return (
    (item.version === 1 || item.version === 2) &&
    typeof item.attempts === 'number' &&
    (item.status === 'pending' || item.status === 'reconcile_pending') &&
    typeof item.firstQueuedAt === 'number' &&
    (item.nextAttemptAt === undefined ||
      typeof item.nextAttemptAt === 'number') &&
    (item.version === 1 ||
      typeof item.ownerUserId === 'string' ||
      item.ownerUserId === null) &&
    typeof item.baseUrl === 'string' &&
    typeof item.timeoutMs === 'number' &&
    typeof item.usageIntentId === 'string' &&
    typeof item.provider === 'string' &&
    typeof item.mode === 'string' &&
    typeof item.finishReason === 'string' &&
    typeof item.clientTraceId === 'string' &&
    typeof item.evidenceLevel === 'string' &&
    typeof item.persistedAt === 'number'
  );
};

const readPersistedOutbox = async (): Promise<PersistedAiSettlementOutboxItem[]> => {
  try {
    const contents = await readFile(resolveFilePath(), 'utf8');
    const parsed = JSON.parse(contents) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isPersistedItem);
  } catch {
    return [];
  }
};

const writePersistedOutbox = async (
  items: PersistedAiSettlementOutboxItem[]
): Promise<void> => {
  await writeFile(resolveFilePath(), JSON.stringify(items, null, 2), 'utf8');
};

const clearPersistedOutbox = async (): Promise<void> => {
  try {
    await unlink(resolveFilePath());
  } catch {
    // ignore missing file or cleanup failures
  }
};

export const registerAiUsageSettlementIpc = (): void => {
  ipcMain.handle(AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.get, async () =>
    readPersistedOutbox()
  );

  ipcMain.handle(
    AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.set,
    async (_event, items: PersistedAiSettlementOutboxItem[]) => {
      await writePersistedOutbox(
        Array.isArray(items) ? items.filter(isPersistedItem) : []
      );
    }
  );

  ipcMain.handle(AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.clear, async () => {
    await clearPersistedOutbox();
  });
};
