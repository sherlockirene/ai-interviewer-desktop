// Unit tests for the preload external-link API bridge.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EXTERNAL_IPC_CHANNELS } from 'shared/external/ipc';
import { createExternalAPI } from '../externalAPI';

const invokeMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createExternalAPI', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it('通过独立的外链 IPC 通道转发购买链接', async () => {
    const api = createExternalAPI();

    await api.openExternal('https://example.com/buy');

    expect(invokeMock).toHaveBeenCalledWith(
      EXTERNAL_IPC_CHANNELS.openExternal,
      'https://example.com/buy'
    );
  });
});
