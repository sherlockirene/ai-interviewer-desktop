// Unit tests for desktop auth device id IPC registration.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_DEVICE_ID_IPC_CHANNELS } from 'shared/auth/deviceId';
import { registerAuthDeviceIdIpc } from '../registerAuthDeviceIdIpc';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const readFileMock = vi.fn();
const writeFileMock = vi.fn();
const randomUuidMock = vi.fn();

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

vi.mock('node:crypto', () => ({
  randomUUID: () => randomUuidMock(),
}));

vi.mock('node:fs/promises', () => ({
  readFile: (...args: unknown[]) => readFileMock(...args),
  writeFile: (...args: unknown[]) => writeFileMock(...args),
}));

describe('registerAuthDeviceIdIpc', () => {
  afterEach(() => {
    handlers.clear();
    readFileMock.mockReset();
    writeFileMock.mockReset();
    randomUuidMock.mockReset();
  });

  it('returns persisted device id when available', async () => {
    readFileMock.mockResolvedValue('desktop-existing-id');
    registerAuthDeviceIdIpc();

    const getHandler = handlers.get(AUTH_DEVICE_ID_IPC_CHANNELS.get);
    const result = await getHandler?.({});

    expect(result).toBe('desktop-existing-id');
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('creates and persists a new device id when missing', async () => {
    readFileMock.mockRejectedValue(new Error('missing'));
    randomUuidMock.mockReturnValue('uuid-1');
    registerAuthDeviceIdIpc();

    const getHandler = handlers.get(AUTH_DEVICE_ID_IPC_CHANNELS.get);
    const result = await getHandler?.({});

    expect(result).toBe('desktop-uuid-1');
    expect(writeFileMock).toHaveBeenCalledTimes(1);
    expect(writeFileMock.mock.calls[0]?.[1]).toBe('desktop-uuid-1');
  });
});
