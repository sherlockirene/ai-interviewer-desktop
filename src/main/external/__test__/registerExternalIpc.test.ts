// Unit tests for the main-process external-link IPC registration.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { shell } from 'electron';
import { EXTERNAL_IPC_CHANNELS } from 'shared/external/ipc';
import { registerExternalIpc } from '../registerExternalIpc';

const handlers = new Map<string, (...args: unknown[]) => unknown>();

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    },
  },
  shell: {
    openExternal: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('registerExternalIpc', () => {
  afterEach(() => {
    handlers.clear();
    vi.clearAllMocks();
  });

  it('注册独立外链通道并允许安全的 http 链接', async () => {
    registerExternalIpc();
    const handler = handlers.get(EXTERNAL_IPC_CHANNELS.openExternal);

    await handler?.({}, 'https://example.com/buy');

    expect(shell.openExternal).toHaveBeenCalledWith(
      'https://example.com/buy'
    );
  });

  it('拒绝非 http/https 链接', async () => {
    registerExternalIpc();
    const handler = handlers.get(EXTERNAL_IPC_CHANNELS.openExternal);

    await handler?.({}, 'javascript:alert(1)');

    expect(shell.openExternal).not.toHaveBeenCalled();
  });
});
