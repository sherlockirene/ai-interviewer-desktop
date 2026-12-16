// Exercises real auth IPC, preload adapter and login lifecycle with an in-memory encrypted file.
import { describe, expect, it, vi } from 'vitest';
import { registerAuthSecureSessionIpc } from 'main/auth/registerAuthSecureSessionIpc';
import { createAuthSecureSessionStore } from '../session/authSecureSessionStore';
import { createAuthAPI } from '../authAPI';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const files = new Map<string, string>();
vi.mock('electron', () => ({
  app: { getPath: () => '/fixture' },
  ipcMain: { handle: (name: string, handler: (...args: unknown[]) => unknown) => handlers.set(name, handler) },
  ipcRenderer: { invoke: (name: string, ...args: unknown[]) => handlers.get(name)?.({}, ...args) },
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() },
}));
vi.mock('node:fs/promises', () => ({
  readFile: async (path: string) => {
    const value = files.get(path);
    if (value === undefined) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    return value;
  },
  writeFile: async (path: string, value: string) => { files.set(path, value); },
  rename: async (from: string, to: string) => { files.set(to, files.get(from)!); files.delete(from); },
  unlink: async (path: string) => { files.delete(path); },
}));
const response = (payload: unknown) => new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('saved account lifecycle', () => {
  it('keeps both accounts and passwords across switch, refresh, logout and new preload instance', async () => {
    handlers.clear(); files.clear(); registerAuthSecureSessionIpc();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ user: { id: 'a' }, sessionId: 'sa', accessToken: 'a', refreshToken: 'ra' }))
      .mockResolvedValueOnce(response({ user: { id: 'b' }, sessionId: 'sb', accessToken: 'b', refreshToken: 'rb' }))
      .mockResolvedValueOnce(response({ sessionId: 'sb2', accessToken: 'c', refreshToken: 'rb2' }))
      .mockResolvedValueOnce(response({ sessionId: 'sb3', accessToken: 'd', refreshToken: 'rb3' }));
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore: createAuthSecureSessionStore(), now: (() => { let n = 1; return () => n++; })() });
    await api.loginPassword({ email: 'a@example.com', password: 'test-a' });
    await api.loginPassword({ email: 'b@example.com', password: 'test-b' });
    await api.refreshSession();
    const resumedStore = createAuthSecureSessionStore();
    const resumedApi = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore: resumedStore });
    expect((await resumedApi.getSessionSnapshot()).status).toBe('authenticated');
    expect(await resumedStore.getRecentCredentials()).toHaveLength(2);
    await resumedApi.clearSession();
    const restarted = createAuthSecureSessionStore();
    expect(await restarted.getRecentCredentials()).toEqual([
      expect.objectContaining({ email: 'b@example.com', password: 'test-b' }),
      expect.objectContaining({ email: 'a@example.com', password: 'test-a' }),
    ]);
    expect(await restarted.getCredentials()).toEqual({ email: 'b@example.com', password: 'test-b' });
    vi.unstubAllGlobals();
  });
  it('keeps prior saved accounts but does not restore an unremembered login', async () => {
    handlers.clear(); files.clear(); registerAuthSecureSessionIpc();
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response({ user: { id: 'a' }, sessionId: 'sa', accessToken: 'a', refreshToken: 'ra' }))
      .mockResolvedValueOnce(response({ user: { id: 'b' }, sessionId: 'sb', accessToken: 'b', refreshToken: 'rb' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore: createAuthSecureSessionStore(), now: (() => { let n = 1; return () => n++; })() });
    await api.loginPassword({ email: 'a@example.com', password: 'test-a' });
    await api.loginPassword({ email: 'b@example.com', password: 'test-b', rememberSession: false });
    const restarted = createAuthSecureSessionStore();
    expect(await restarted.get()).toMatchObject({ sessionId: '', refreshToken: '' });
    expect(await restarted.getRecentCredentials()).toEqual([
      expect.objectContaining({ email: 'b@example.com', password: null }),
      expect.objectContaining({ email: 'a@example.com', password: 'test-a' }),
    ]);
    vi.unstubAllGlobals();
  });

});
