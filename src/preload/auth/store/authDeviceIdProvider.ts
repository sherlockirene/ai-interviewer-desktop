// Preload adapter for reading stable desktop auth device id from main IPC.
import { ipcRenderer } from 'electron';
import { AUTH_DEVICE_ID_IPC_CHANNELS } from 'shared/auth/deviceId';

export type AuthDeviceIdProvider = {
  get: () => Promise<string | null>;
};

/**
 * Creates the provider that reads desktop auth device id from main process.
 */
export const createAuthDeviceIdProvider = (): AuthDeviceIdProvider => {
  return {
    get: async () => {
      const value = await ipcRenderer.invoke(AUTH_DEVICE_ID_IPC_CHANNELS.get);
      if (typeof value !== 'string') {
        return null;
      }
      const trimmed = value.trim();
      return trimmed ? trimmed : null;
    },
  };
};
