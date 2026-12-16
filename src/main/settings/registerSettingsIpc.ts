// Registers IPC handlers for persistent settings storage.
import { app, ipcMain } from 'electron';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { createAppLogger } from 'lib/logger';
import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';

type SettingsStore = Record<string, string>;

const SETTINGS_FILE = 'settings.json';
const logger = createAppLogger('main');
let settingsStoreQueue = Promise.resolve();

const getSettingsFilePath = () => join(app.getPath('userData'), SETTINGS_FILE);

const enqueueSettingsStoreOperation = <T>(
  operation: () => Promise<T>
): Promise<T> => {
  const next = settingsStoreQueue.then(operation, operation);
  settingsStoreQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
};

const readStore = async (): Promise<SettingsStore> => {
  const filePath = getSettingsFilePath();
  try {
    const contents = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(contents) as SettingsStore;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    return parsed;
  } catch {
    try {
      await readFile(filePath, 'utf8');
      const corruptedFilePath = `${filePath}.corrupt-${Date.now()}`;
      await rename(filePath, corruptedFilePath);
      logger.warn('settings.store.corrupted', {
        path: filePath,
        backupPath: corruptedFilePath,
      });
    } catch {
      // no-op: missing file or backup failure should not block startup.
    }
    return {};
  }
};

const writeStore = async (store: SettingsStore): Promise<void> => {
  const filePath = getSettingsFilePath();
  const tempFilePath =
    `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await writeFile(tempFilePath, JSON.stringify(store, null, 2), 'utf8');
  await rename(tempFilePath, filePath);
};

/**
 * Provides a minimal key-value persistence API for the renderer.
 */
export const registerSettingsIpc = () => {
  ipcMain.handle(SETTINGS_IPC_CHANNELS.getItem, async (_event, key) => {
    return enqueueSettingsStoreOperation(async () => {
      const store = await readStore();
      return store[key] ?? null;
    });
  });

  ipcMain.handle(
    SETTINGS_IPC_CHANNELS.setItem,
    async (_event, key, value: string) => {
      await enqueueSettingsStoreOperation(async () => {
        const store = await readStore();
        store[key] = value;
        await writeStore(store);
      });
    }
  );

  ipcMain.handle(
    SETTINGS_IPC_CHANNELS.removeItem,
    async (_event, key) => {
      await enqueueSettingsStoreOperation(async () => {
        const store = await readStore();
        if (!(key in store)) {
          return;
        }
        delete store[key];
        await writeStore(store);
      });
    }
  );
};
