import { describe, expect, it, vi } from 'vitest';
import { AUTH_DEVICE_ID_IPC_CHANNELS } from 'shared/auth/deviceId';
import { createAuthDeviceIdProvider } from '../store/authDeviceIdProvider';

const invokeMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createAuthDeviceIdProvider', () => {
  it('returns trimmed device id from ipc', async () => {
    invokeMock.mockResolvedValueOnce(' desktop-1 ');
    const provider = createAuthDeviceIdProvider();

    const result = await provider.get();

    expect(invokeMock).toHaveBeenCalledWith(AUTH_DEVICE_ID_IPC_CHANNELS.get);
    expect(result).toBe('desktop-1');
  });

  it('returns null when ipc response is invalid', async () => {
    invokeMock.mockResolvedValueOnce(123);
    const provider = createAuthDeviceIdProvider();

    await expect(provider.get()).resolves.toBeNull();
  });
});
