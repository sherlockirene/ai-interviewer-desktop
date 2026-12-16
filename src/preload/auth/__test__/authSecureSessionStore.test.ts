// Unit tests for preload secure auth session store IPC adapter.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_SECURE_SESSION_IPC_CHANNELS,
  type PersistedAuthSession,
} from 'shared/auth/secureSession';
import { createAuthSecureSessionStore } from '../session/authSecureSessionStore';

const invokeMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createAuthSecureSessionStore', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('delegates get/set/clear through IPC channels', async () => {
    const store = createAuthSecureSessionStore();
    const payload: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1,
      updatedAt: 2,
    };

    invokeMock.mockResolvedValueOnce({
      session: payload,
      recentCredentials: [],
    });
    await expect(store.get()).resolves.toEqual(payload);

    invokeMock.mockResolvedValueOnce({ ok: true });
    await expect(store.set(payload)).resolves.toEqual({ ok: true });

    invokeMock.mockResolvedValueOnce(undefined);
    await expect(store.clear()).resolves.toBeUndefined();

    expect(invokeMock).toHaveBeenNthCalledWith(
      1,
      AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
    );
    expect(invokeMock).toHaveBeenNthCalledWith(
      2,
      AUTH_SECURE_SESSION_IPC_CHANNELS.set,
      payload
    );
    expect(invokeMock).toHaveBeenNthCalledWith(
      3,
      AUTH_SECURE_SESSION_IPC_CHANNELS.clear
    );
  });

  it('shares one startup snapshot between session and recent-account reads', async () => {
    const payload: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1,
      updatedAt: 2,
    };
    invokeMock.mockResolvedValue({
      session: payload,
      recentCredentials: [
        { email: 'candidate@example.com', password: null, lastUsedAt: 2 },
      ],
    });
    const store = createAuthSecureSessionStore();

    await expect(store.get()).resolves.toEqual(payload);
    await expect(store.getRecentCredentials()).resolves.toEqual([
      { email: 'candidate@example.com', password: null, lastUsedAt: 2 },
    ]);

    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith(
      AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
    );
  });

  it('invalidates the startup snapshot after a successful write', async () => {
    const session: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1,
      updatedAt: 2,
    };
    invokeMock
      .mockResolvedValueOnce({ session, recentCredentials: [] })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ session: null, recentCredentials: [] });
    const store = createAuthSecureSessionStore();

    await store.get();
    await store.set(session);
    await expect(store.get()).resolves.toBeNull();

    expect(invokeMock).toHaveBeenNthCalledWith(
      3,
      AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
    );
  });
  it('retries after a failed secure read instead of caching an empty account list', async () => {
    invokeMock.mockResolvedValueOnce({ session: null, recentCredentials: [], readFailed: true })
      .mockResolvedValueOnce({ session: null, recentCredentials: [{ email: 'a@example.com', password: null, lastUsedAt: 1 }] });
    const store = createAuthSecureSessionStore();
    await expect(store.getRecentCredentials()).resolves.toEqual([]);
    await expect(store.getRecentCredentials()).resolves.toHaveLength(1);
  });

  it('prefills the newest remembered account after logout preserved only the account list', async () => {
    invokeMock.mockResolvedValue({ session: { version: 1, sessionId: '', refreshToken: '', lastAuthAt: 0, updatedAt: 1 }, recentCredentials: [
      { email: 'a@example.com', password: 'fixture', lastUsedAt: 1 },
    ] });
    const store = createAuthSecureSessionStore();
    await expect(store.getCredentials()).resolves.toEqual({ email: 'a@example.com', password: 'fixture' });
  });

});
