// Unit tests for secure auth session IPC registration.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_SECURE_SESSION_IPC_CHANNELS,
  type PersistedAuthSession,
} from 'shared/auth/secureSession';
import { registerAuthSecureSessionIpc } from '../registerAuthSecureSessionIpc';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const readFileMock = vi.fn();
const writeFileMock = vi.fn();
const unlinkMock = vi.fn();
const renameMock = vi.fn();
const encryptStringMock = vi.fn();
const decryptStringMock = vi.fn();
const isEncryptionAvailableMock = vi.fn();

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    },
  },
  app: {
    getPath: vi.fn().mockReturnValue('/tmp'),
  },
  safeStorage: {
    isEncryptionAvailable: () => isEncryptionAvailableMock(),
    encryptString: (value: string) => encryptStringMock(value),
    decryptString: (value: Buffer) => decryptStringMock(value),
  },
}));

vi.mock('node:fs/promises', () => ({
  readFile: (...args: unknown[]) => readFileMock(...args),
  writeFile: (...args: unknown[]) => writeFileMock(...args),
  unlink: (...args: unknown[]) => unlinkMock(...args),
  rename: (...args: unknown[]) => renameMock(...args),
}));

describe('registerAuthSecureSessionIpc', () => {
  afterEach(() => {
    handlers.clear();
    readFileMock.mockReset();
    writeFileMock.mockReset();
    unlinkMock.mockReset();
    renameMock.mockReset();
    encryptStringMock.mockReset();
    decryptStringMock.mockReset();
    isEncryptionAvailableMock.mockReset();
  });

  it('returns null when encryption is unavailable', async () => {
    isEncryptionAvailableMock.mockReturnValue(false);
    registerAuthSecureSessionIpc();

    const getHandler = handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.get);
    const result = await getHandler?.({});

    expect(result).toBeNull();
  });

  it('persists encrypted session payload', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    encryptStringMock.mockReturnValue(Buffer.from('ciphertext'));
    readFileMock.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
    registerAuthSecureSessionIpc();

    const payload: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1,
      updatedAt: 2,
    };

    const setHandler = handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.set);
    const result = await setHandler?.({}, payload);

    expect(result).toEqual({ ok: true });
    expect(writeFileMock).toHaveBeenCalledTimes(1);
    expect(renameMock).toHaveBeenCalledWith(
      expect.stringMatching(/^\/tmp\/auth-session\.secure\..+\.tmp$/),
      '/tmp/auth-session.secure'
    );
    expect(writeFileMock.mock.calls[0]?.[1]).toBe(
      Buffer.from('ciphertext').toString('base64')
    );
  });

  it('keeps the original file when replacing the temporary file fails', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
    encryptStringMock.mockReturnValue(Buffer.from('ciphertext'));
    renameMock.mockRejectedValue(new Error('rename failed'));
    registerAuthSecureSessionIpc();
    const payload: PersistedAuthSession = {
      version: 1, userId: 'u', sessionId: 's', deviceId: null,
      refreshToken: 'r', lastAuthAt: 1, updatedAt: 1,
    };
    expect(await handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.set)?.({}, payload))
      .toEqual({ ok: false, reason: 'write_failed' });
    expect(unlinkMock).toHaveBeenCalledWith(expect.stringMatching(/\.tmp$/));
  });

  it('decrypts and returns persisted session payload', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    const payload: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1,
      updatedAt: 2,
    };
    readFileMock.mockResolvedValueOnce(Buffer.from('ciphertext').toString('base64'));
    decryptStringMock.mockReturnValueOnce(JSON.stringify(payload));
    registerAuthSecureSessionIpc();

    const getHandler = handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.get);
    const result = await getHandler?.({});

    expect(result).toEqual(payload);
  });

  it('reads session and recent credentials from one decryption snapshot', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    const payload: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1,
      updatedAt: 2,
      recentCredentials: [
        { email: 'candidate@example.com', password: null, lastUsedAt: 2 },
      ],
    };
    readFileMock.mockResolvedValue(Buffer.from('ciphertext').toString('base64'));
    decryptStringMock.mockReturnValue(JSON.stringify(payload));
    registerAuthSecureSessionIpc();

    const getSnapshotHandler = handlers.get(
      AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
    );
    const result = await getSnapshotHandler?.({});

    expect(result).toEqual({
      session: payload,
      recentCredentials: payload.recentCredentials,
    });
    expect(decryptStringMock).toHaveBeenCalledTimes(1);
  });

  it('serializes refresh and account removal without restoring removed credentials', async () => {
    const old = { version: 1, userId: 'u', sessionId: 's', deviceId: null,
      refreshToken: 'r', lastAuthAt: 1, updatedAt: 1,
      credentials: { email: 'a@example.com', password: 'secret' },
      rememberCredentials: true,
      recentCredentials: [{ email: 'a@example.com', password: 'secret', lastUsedAt: 1 }] };
    let contents = JSON.stringify(old);
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockImplementation(async () => Buffer.from(contents).toString('base64'));
    decryptStringMock.mockImplementation((value: Buffer) => value.toString());
    encryptStringMock.mockImplementation((value: string) => Buffer.from(value));
    let pending = '';
    writeFileMock.mockImplementation(async (_path, value) => { pending = Buffer.from(value, 'base64').toString(); });
    renameMock.mockImplementation(async () => { contents = pending; });
    registerAuthSecureSessionIpc();
    const mutate = handlers.get('auth-secure-session:mutate');
    expect(mutate).toBeDefined();
    await Promise.all([
      mutate?.({}, { kind: 'refresh', session: { ...old, refreshToken: 'new' } }),
      mutate?.({}, { kind: 'remove', email: 'a@example.com' }),
    ]);
    const saved = JSON.parse(contents);
    expect(saved.refreshToken).toBe('new');
    expect(saved.recentCredentials).toEqual([]);
    expect(saved.credentials).toBeUndefined();
  });

  it('does not evict a saved account without explicit replacement approval', async () => {
    const accounts = Array.from({ length: 5 }, (_, i) => ({ email: `${i}@example.com`, password: 'test', lastUsedAt: i }));
    const old = { version: 1, userId: 'u', sessionId: 's', deviceId: null, refreshToken: 'r', lastAuthAt: 1, updatedAt: 1, recentCredentials: accounts };
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue(JSON.stringify(old));
    registerAuthSecureSessionIpc();
    const result = await handlers.get('auth-secure-session:mutate')?.({}, {
      kind: 'login', session: old, account: { email: 'new@example.com', password: 'test', lastUsedAt: 9 }, remember: true,
    });
    expect(result).toEqual({ ok: false, reason: 'limit_reached' });
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('replaces only the explicitly approved account at the capacity limit', async () => {
    const accounts = Array.from({ length: 5 }, (_, i) => ({ email: `${i}@example.com`, password: 'test', lastUsedAt: i }));
    const old = { version: 1 as const, userId: 'u', sessionId: 's', deviceId: null, refreshToken: 'r', lastAuthAt: 1, updatedAt: 1, recentCredentials: accounts };
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue(JSON.stringify(old));
    encryptStringMock.mockImplementation((value: string) => Buffer.from(value));
    registerAuthSecureSessionIpc();
    const result = await handlers.get('auth-secure-session:mutate')?.({}, {
      kind: 'login', session: old, account: { email: 'new@example.com', password: 'test', lastUsedAt: 9 }, remember: true, replaceEmail: '0@example.com',
    });
    expect(result).toEqual({ ok: true });
    const saved = JSON.parse(Buffer.from(writeFileMock.mock.calls[0][1], 'base64').toString());
    expect(saved.recentCredentials.map((item: { email: string }) => item.email)).toEqual(['new@example.com', '4@example.com', '3@example.com', '2@example.com', '1@example.com']);
  });

  it('does not overwrite a switched account with a late refresh from the previous account', async () => {
    encryptStringMock.mockReturnValue(Buffer.from('ciphertext'));
    const current = { version: 1, userId: 'b', sessionId: 'session-b', deviceId: null, refreshToken: 'rb', lastAuthAt: 1, updatedAt: 1 };
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue(JSON.stringify(current));
    registerAuthSecureSessionIpc();
    const result = await handlers.get('auth-secure-session:mutate')?.({}, {
      kind: 'refresh', expectedSessionId: 'session-a', session: { ...current, userId: 'a', sessionId: 'session-a2' },
    });
    expect(result).toEqual({ ok: true });
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('preserves a legacy remembered credential without a recent-account list on logout', async () => {
    const previous = { version: 1, userId: 'a', sessionId: 'sa', deviceId: null, refreshToken: 'ra', lastAuthAt: 4, updatedAt: 5,
      credentials: { email: 'a@example.com', password: 'fixture' }, rememberCredentials: true };
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue(JSON.stringify(previous));
    encryptStringMock.mockImplementation((value: string) => Buffer.from(value));
    registerAuthSecureSessionIpc();
    await handlers.get('auth-secure-session:mutate')?.({}, { kind: 'clear' });
    expect(unlinkMock).not.toHaveBeenCalled();
    const saved = JSON.parse(Buffer.from(writeFileMock.mock.calls[0][1], 'base64').toString());
    expect(saved.recentCredentials).toEqual([{ email: 'a@example.com', password: 'fixture', lastUsedAt: 4 }]);
  });

  it('retains a legacy remembered account when another account signs in', async () => {
    const previous = { version: 1, userId: 'a', sessionId: 'sa', deviceId: null, refreshToken: 'ra', lastAuthAt: 4, updatedAt: 5,
      credentials: { email: 'a@example.com', password: 'fixture-a' }, rememberCredentials: true };
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue(JSON.stringify(previous));
    encryptStringMock.mockImplementation((value: string) => Buffer.from(value));
    registerAuthSecureSessionIpc();
    await handlers.get('auth-secure-session:mutate')?.({}, { kind: 'login', remember: true,
      account: { email: 'b@example.com', password: 'fixture-b', lastUsedAt: 6 },
      session: { ...previous, userId: 'b', sessionId: 'sb', credentials: { email: 'b@example.com', password: 'fixture-b' } } });
    const saved = JSON.parse(Buffer.from(writeFileMock.mock.calls[0][1], 'base64').toString());
    expect(saved.recentCredentials.map((entry: { email: string }) => entry.email)).toEqual(['b@example.com', 'a@example.com']);
  });

  it('does not overwrite a file that cannot be decrypted', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('unreadable');
    encryptStringMock.mockReturnValue(Buffer.from('ciphertext'));
    decryptStringMock.mockImplementation(() => { throw new Error('locked'); });
    registerAuthSecureSessionIpc();
    const payload: PersistedAuthSession = {
      version: 1, userId: 'u', sessionId: 's', deviceId: null,
      refreshToken: 'r', lastAuthAt: 1, updatedAt: 1,
    };
    const result = await handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.set)?.({}, payload);
    expect(result).toEqual({ ok: false, reason: 'read_failed', detail: 'decrypt_failed' });
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('reports a redacted reason when keychain is unavailable', async () => {
    isEncryptionAvailableMock.mockReturnValue(false);
    registerAuthSecureSessionIpc();
    const result = await handlers.get('auth-secure-session:mutate')?.({}, { kind: 'clear' });
    expect(result).toEqual({ ok: false, reason: 'read_failed', detail: 'keychain_unavailable' });
  });

  it('classifies unreadable and malformed files without changing them', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockRejectedValueOnce(Object.assign(new Error('permission details'), { code: 'EACCES' }));
    registerAuthSecureSessionIpc();
    const mutate = handlers.get('auth-secure-session:mutate');
    await expect(mutate?.({}, { kind: 'clear' })).resolves.toEqual({ ok: false, reason: 'read_failed', detail: 'read_io_failed' });
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue('not-json');
    await expect(mutate?.({}, { kind: 'clear' })).resolves.toEqual({ ok: false, reason: 'read_failed', detail: 'invalid_data' });
    expect(writeFileMock).not.toHaveBeenCalled();
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('classifies an encryption failure without including exception contents', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
    encryptStringMock.mockImplementation(() => { throw new Error('sensitive fixture'); });
    registerAuthSecureSessionIpc();
    const session = { version: 1, userId: 'u', sessionId: 's', deviceId: null, refreshToken: 'r', lastAuthAt: 1, updatedAt: 1 };
    const result = await handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.set)?.({}, session);
    expect(result).toEqual({ ok: false, reason: 'write_failed', detail: 'encryption_failed' });
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('does not delete an existing file when encryption is unavailable', async () => {
    isEncryptionAvailableMock.mockReturnValue(false);
    registerAuthSecureSessionIpc();
    await handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.clear)?.({});
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('clears persisted session file', async () => {
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockResolvedValue('ciphertext');
    decryptStringMock.mockReturnValue(JSON.stringify({ version: 1, sessionId: 's', refreshToken: 'r', lastAuthAt: 1, updatedAt: 1 }));
    unlinkMock.mockResolvedValue(undefined);
    registerAuthSecureSessionIpc();

    const clearHandler = handlers.get(AUTH_SECURE_SESSION_IPC_CHANNELS.clear);
    await clearHandler?.({});

    expect(unlinkMock).toHaveBeenCalledTimes(1);
  });
});
