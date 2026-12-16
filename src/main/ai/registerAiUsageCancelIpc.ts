// Registers IPC handlers for persisted AI usage cancel outbox storage.
import { app, ipcMain } from 'electron';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AI_CANCEL_OUTBOX_IPC_CHANNELS,
  type PersistedAiCancelOutboxItem,
} from 'shared/ai/cancelOutbox';

const AI_CANCEL_OUTBOX_FILE = 'ai-cancel-outbox.json';

const resolveFilePath = (): string =>
  join(app.getPath('userData'), AI_CANCEL_OUTBOX_FILE);

const isPersistedItem = (
  value: unknown
): value is PersistedAiCancelOutboxItem => {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as PersistedAiCancelOutboxItem;
  return (
    item.version === 1 &&
    typeof item.attempts === 'number' &&
    (item.status === 'pending' || item.status === 'reconcile_pending') &&
    typeof item.firstQueuedAt === 'number' &&
    (item.nextAttemptAt === undefined ||
      typeof item.nextAttemptAt === 'number') &&
    (typeof item.ownerUserId === 'string' || item.ownerUserId === null) &&
    typeof item.baseUrl === 'string' &&
    typeof item.timeoutMs === 'number' &&
    typeof item.usageIntentId === 'string' &&
    typeof item.persistedAt === 'number'
  );
};

const readPersistedOutbox = async (): Promise<
  PersistedAiCancelOutboxItem[]
> => {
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
  items: PersistedAiCancelOutboxItem[]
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

export const registerAiUsageCancelIpc = (): void => {
  ipcMain.handle(AI_CANCEL_OUTBOX_IPC_CHANNELS.get, async () =>
    readPersistedOutbox()
  );

  ipcMain.handle(
    AI_CANCEL_OUTBOX_IPC_CHANNELS.set,
    async (_event, items: PersistedAiCancelOutboxItem[]) => {
      await writePersistedOutbox(
        Array.isArray(items) ? items.filter(isPersistedItem) : []
      );
    }
  );

  ipcMain.handle(AI_CANCEL_OUTBOX_IPC_CHANNELS.clear, async () => {
    await clearPersistedOutbox();
  });
};
