// Unit tests for settings IPC registration logic.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { registerSettingsIpc } from '../registerSettingsIpc';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const writeFileMock = vi.fn();
const readFileMock = vi.fn();
const renameMock = vi.fn();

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
  rename: (...args: unknown[]) => renameMock(...args),
}));

describe('registerSettingsIpc', () => {
  afterEach(() => {
    handlers.clear();
    readFileMock.mockReset();
    writeFileMock.mockReset();
    renameMock.mockReset();
  });

  it('returns null when no stored value exists', async () => {
    readFileMock.mockRejectedValueOnce(new Error('missing'));
    registerSettingsIpc();
    const handler = handlers.get(SETTINGS_IPC_CHANNELS.getItem);

    const result = await handler?.({}, 'settings.v1');

    expect(result).toBeNull();
  });

  it('writes new values to the store', async () => {
    readFileMock.mockResolvedValueOnce('{}');
    registerSettingsIpc();
    const handler = handlers.get(SETTINGS_IPC_CHANNELS.setItem);

    await handler?.({}, 'settings.v1', '{"value":true}');

    expect(writeFileMock).toHaveBeenCalledTimes(1);
    expect(writeFileMock.mock.calls[0]?.[1]).toContain(
      '"settings.v1"'
    );
  });

  it('removes stored values', async () => {
    readFileMock.mockResolvedValueOnce(
      JSON.stringify({ 'settings.v1': '{"value":true}' })
    );
    registerSettingsIpc();
    const handler = handlers.get(SETTINGS_IPC_CHANNELS.removeItem);

    await handler?.({}, 'settings.v1');

    expect(writeFileMock).toHaveBeenCalledTimes(1);
    expect(writeFileMock.mock.calls[0]?.[1]).not.toContain(
      '"settings.v1"'
    );
  });

  it('backs up corrupted store and returns null on get', async () => {
    readFileMock.mockResolvedValueOnce('{"bad": ');
    renameMock.mockResolvedValueOnce(undefined);
    registerSettingsIpc();
    const handler = handlers.get(SETTINGS_IPC_CHANNELS.getItem);

    const result = await handler?.({}, 'settings.v1');

    expect(result).toBeNull();
    expect(renameMock).toHaveBeenCalledTimes(1);
    expect(renameMock.mock.calls[0]?.[0]).toContain('/tmp/settings.json');
    expect(renameMock.mock.calls[0]?.[1]).toContain(
      '/tmp/settings.json.corrupt-'
    );
  });

  it('preserves both keys when setItem is called concurrently', async () => {
    let persistedStoreJson = '{}';
    const tempWrites = new Map<string, string>();
    readFileMock.mockImplementation(async (path: string) => {
      if (path.includes('settings.json')) {
        return persistedStoreJson;
      }
      throw new Error('not_found');
    });
    writeFileMock.mockImplementation(async (path: string, value: string) => {
      tempWrites.set(path, value);
    });
    renameMock.mockImplementation(async (from: string, to: string) => {
      const tempValue = tempWrites.get(from);
      if (to.includes('settings.json') && typeof tempValue === 'string') {
        persistedStoreJson = tempValue;
      }
    });
    registerSettingsIpc();
    const handler = handlers.get(SETTINGS_IPC_CHANNELS.setItem);

    await Promise.all([
      handler?.({}, 'settings.v1', '{"value":true}'),
      handler?.({}, 'other.v1', '{"value":2}'),
    ]);

    const parsed = JSON.parse(persistedStoreJson) as Record<string, string>;
    expect(parsed['settings.v1']).toBe('{"value":true}');
    expect(parsed['other.v1']).toBe('{"value":2}');
  });
});
