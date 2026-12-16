// Unit tests for the preload settings API bridge.
import { describe, expect, it, vi } from 'vitest';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { createSettingsAPI } from '../settingsAPI';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createSettingsAPI', () => {
  it('forwards persistence calls over IPC', async () => {
    invokeMock = vi.fn().mockResolvedValue(undefined);
    const api = createSettingsAPI();

    await api.getItem('settings.v1');
    await api.setItem('settings.v1', '{"value":true}');
    await api.removeItem('settings.v1');

    expect(invokeMock).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.getItem,
      'settings.v1'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.setItem,
      'settings.v1',
      '{"value":true}'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.removeItem,
      'settings.v1'
    );
  });
});
