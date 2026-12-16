// Registers IPC handlers for persisted AI egress report outbox storage.
import { app, ipcMain } from 'electron';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS,
  type PersistedAiEgressReportOutboxItem,
} from 'shared/ai/egressReportOutbox';

const AI_EGRESS_REPORT_OUTBOX_FILE = 'ai-egress-report-outbox.json';

const resolveFilePath = (): string =>
  join(app.getPath('userData'), AI_EGRESS_REPORT_OUTBOX_FILE);

const isPersistedItem = (
  value: unknown
): value is PersistedAiEgressReportOutboxItem => {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as PersistedAiEgressReportOutboxItem;
  return (
    (item.version === 1 || item.version === 2) &&
    typeof item.attempts === 'number' &&
    (item.status === 'pending' || item.status === 'reconcile_pending') &&
    typeof item.firstQueuedAt === 'number' &&
    (item.nextAttemptAt === undefined ||
      typeof item.nextAttemptAt === 'number') &&
    (typeof item.ownerUserId === 'string' || item.ownerUserId === null) &&
    typeof item.baseUrl === 'string' &&
    typeof item.timeoutMs === 'number' &&
    typeof item.usageIntentId === 'string' &&
    typeof item.egressTicket === 'string' &&
    typeof item.providerType === 'string' &&
    typeof item.providerId === 'string' &&
    typeof item.operation === 'string' &&
    typeof item.requestDigest === 'string' &&
    typeof item.finishReason === 'string' &&
    typeof item.clientTraceId === 'string' &&
    typeof item.evidenceLevel === 'string' &&
    (item.version === 1 ||
      item.usage === undefined ||
      (typeof item.usage === 'object' && item.usage !== null)) &&
    typeof item.persistedAt === 'number'
  );
};

const readPersistedOutbox = async (): Promise<
  PersistedAiEgressReportOutboxItem[]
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
  items: PersistedAiEgressReportOutboxItem[]
): Promise<void> => {
  await writeFile(resolveFilePath(), JSON.stringify(items, null, 2), 'utf8');
};

const clearPersistedOutbox = async (): Promise<void> => {
  try {
    await unlink(resolveFilePath());
  } catch {
    // Ignore missing file or cleanup failures.
  }
};

export const registerAiEgressReportIpc = (): void => {
  ipcMain.handle(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.get, async () =>
    readPersistedOutbox()
  );
  ipcMain.handle(
    AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.set,
    async (_event, items: PersistedAiEgressReportOutboxItem[]) => {
      await writePersistedOutbox(
        Array.isArray(items) ? items.filter(isPersistedItem) : []
      );
    }
  );
  ipcMain.handle(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.clear, async () => {
    await clearPersistedOutbox();
  });
};
