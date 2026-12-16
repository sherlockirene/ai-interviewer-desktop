// Preload settings API for persisted configuration storage.
import { ipcRenderer } from 'electron';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';

/**
 * Creates a persistence adapter for renderer settings storage.
 */
export const createSettingsAPI = () => {
  return {
    getItem: (key: string): Promise<string | null> =>
      ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.getItem, key),
    setItem: (key: string, value: string): Promise<void> =>
      ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.setItem, key, value),
    removeItem: (key: string): Promise<void> =>
      ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.removeItem, key),
  };
};

export type SettingsAPI = ReturnType<typeof createSettingsAPI>;
