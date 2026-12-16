import { app, ipcMain } from 'electron';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AUTH_DEVICE_ID_IPC_CHANNELS } from 'shared/auth/deviceId';

const AUTH_DEVICE_ID_FILE = 'auth-device-id';

const resolveFilePath = (): string =>
  join(app.getPath('userData'), AUTH_DEVICE_ID_FILE);

const normalizeDeviceId = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 128) {
    return null;
  }
  if (!/^[A-Za-z0-9_.:-]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
};

const generateDesktopDeviceId = (): string => `desktop-${randomUUID()}`;

const resolvePersistedDeviceId = async (): Promise<string | null> => {
  try {
    const raw = await readFile(resolveFilePath(), 'utf8');
    return normalizeDeviceId(raw);
  } catch {
    return null;
  }
};

const persistDeviceId = async (deviceId: string): Promise<void> => {
  await writeFile(resolveFilePath(), deviceId, 'utf8');
};

const ensureDesktopDeviceId = async (): Promise<string> => {
  const persisted = await resolvePersistedDeviceId();
  if (persisted) {
    return persisted;
  }
  const nextId = generateDesktopDeviceId();
  await persistDeviceId(nextId);
  return nextId;
};

/**
 * Exposes a stable desktop device id for auth x-device-id usage.
 */
export const registerAuthDeviceIdIpc = (): void => {
  ipcMain.handle(AUTH_DEVICE_ID_IPC_CHANNELS.get, async () =>
    ensureDesktopDeviceId()
  );
};
