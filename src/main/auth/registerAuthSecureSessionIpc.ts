// Registers IPC handlers for secure persisted auth session storage.
import { app, ipcMain, safeStorage } from 'electron';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { recordSafeStorageDiagnostic } from '../secrets/safeStorageDiagnostic';
import {
  AUTH_SECURE_SESSION_IPC_CHANNELS,
  type PersistedAuthSession,
  type PersistedAuthSessionWriteResult,
  type AuthCredentials,
  type RecentCredential,
  type AuthSecureSessionSnapshot,
  type AuthSecureSessionMutation,
  type CredentialSaveFailureReason,
} from 'shared/auth/secureSession';

const AUTH_SESSION_FILE = 'auth-session.secure';

const resolveFilePath = (): string =>
  join(app.getPath('userData'), AUTH_SESSION_FILE);

const decodePersisted = (
  payload: string
): PersistedAuthSession | null => {
  try {
    const parsed = JSON.parse(payload) as PersistedAuthSession;
    if (
      parsed.version !== 1 ||
      typeof parsed.sessionId !== 'string' ||
      typeof parsed.refreshToken !== 'string' ||
      typeof parsed.lastAuthAt !== 'number' ||
      typeof parsed.updatedAt !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

type ReadResult =
  | { status: 'ok'; session: PersistedAuthSession }
  | { status: 'missing' }
  | { status: 'failed'; detail: CredentialSaveFailureReason };

const readPersistedSession = async (): Promise<ReadResult> => {
  recordSafeStorageDiagnostic(undefined, { module: 'auth', operation: 'availability' });
  if (!safeStorage.isEncryptionAvailable()) return { status: 'failed', detail: 'keychain_unavailable' };
  let encoded: string;
  try {
    encoded = await readFile(resolveFilePath(), 'utf8');
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? { status: 'missing' } : { status: 'failed', detail: 'read_io_failed' };
  }
  let decrypted: string;
  try {
    recordSafeStorageDiagnostic(undefined, { module: 'auth', operation: 'decrypt' });
    decrypted = safeStorage.decryptString(Buffer.from(encoded, 'base64'));
  } catch {
    return { status: 'failed', detail: 'decrypt_failed' };
  }
  const session = decodePersisted(decrypted);
  return session ? { status: 'ok', session } : { status: 'failed', detail: 'invalid_data' };
};

const decryptPersistedSession = async (): Promise<PersistedAuthSession | null> => {
  const result = await readPersistedSession();
  return result.status === 'ok' ? result.session : null;
};

// Legacy files may contain a remembered password without the newer account list.
const recentAccounts = (session: PersistedAuthSession | null): RecentCredential[] => {
  const recent = session?.recentCredentials ?? [];
  if (recent.length || !session?.rememberCredentials || !session.credentials) return recent;
  return [{ ...session.credentials, lastUsedAt: session.lastAuthAt }];
};

// 中文注释：一次解密同时提供会话和最近账号，避免同次启动重复访问钥匙串。
const toSecureSessionSnapshot = (
  session: PersistedAuthSession | null
): AuthSecureSessionSnapshot => ({
  session,
  recentCredentials: recentAccounts(session),
});

const encryptPersistedSession = async (
  session: PersistedAuthSession
): Promise<PersistedAuthSessionWriteResult> => {
  recordSafeStorageDiagnostic(undefined, { module: 'auth', operation: 'availability' });
  if (!safeStorage.isEncryptionAvailable()) {
    return { ok: false, reason: 'encryption_unavailable', detail: 'keychain_unavailable' };
  }
  try {
    recordSafeStorageDiagnostic(undefined, { module: 'auth', operation: 'encrypt' });
    const serialized = JSON.stringify(session);
    let encrypted: Buffer;
    try {
      encrypted = safeStorage.encryptString(serialized);
    } catch {
      return { ok: false, reason: 'write_failed', detail: 'encryption_failed' };
    }
    const target = resolveFilePath();
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, encrypted.toString('base64'), 'utf8');
      await rename(temporary, target);
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'write_failed' };
  }
};

const clearPersistedSession = async (): Promise<void> => {
  try {
    // Preserve recentCredentials before clearing
    const session = await decryptPersistedSession();
    // A failed read must never be treated as permission to remove the file.
    if (!session) return;
    const recent = recentAccounts(session);
    if (recent.length > 0) {
      // Write a minimal session with only recentCredentials
      const minimal: PersistedAuthSession = {
        version: 1,
        userId: session?.userId ?? '',
        sessionId: '',
        deviceId: session?.deviceId ?? '',
        refreshToken: '',
        lastAuthAt: 0,
        updatedAt: Date.now(),
        recentCredentials: recent,
      };
      await encryptPersistedSession(minimal);
    } else {
      await unlink(resolveFilePath());
    }
  } catch {
    // ignore missing file or cleanup failures
  }
};

// Serialize all read-modify-write operations inside the main process.
let mutationQueue: Promise<void> = Promise.resolve();
const serialized = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
};

const mutateSession = async (mutation: AuthSecureSessionMutation): Promise<PersistedAuthSessionWriteResult> => {
  const read = await readPersistedSession();
  if (read.status === 'failed') return { ok: false, reason: 'read_failed', detail: read.detail };
  const previous = read.status === 'ok' ? read.session : null;
  if (mutation.kind === 'clear') {
    await clearPersistedSession();
    return { ok: true };
  }
  if (mutation.kind === 'remove') {
    if (!previous) return { ok: true };
    const recentCredentials = recentAccounts(previous).filter(item => item.email !== mutation.email);
    const next = { ...previous, recentCredentials };
    if (next.credentials?.email === mutation.email) {
      next.credentials = undefined;
      next.rememberCredentials = undefined;
    }
    return encryptPersistedSession(next);
  }
  if (mutation.kind === 'refresh') {
    if (mutation.expectedSessionId && previous?.sessionId !== mutation.expectedSessionId) return { ok: true };
    const { credentials, rememberCredentials, recentCredentials } = previous ?? {};
    return encryptPersistedSession({ ...mutation.session, credentials, rememberCredentials, recentCredentials });
  }
  const recent = recentAccounts(previous);
  const exists = recent.some(item => item.email === mutation.account.email);
  if (!exists && recent.length >= 5 && !recent.some(item => item.email === mutation.replaceEmail)) {
    return { ok: false, reason: 'limit_reached' };
  }
  const remaining = recent.filter(item => item.email !== mutation.account.email && item.email !== mutation.replaceEmail);
  const recentCredentials = [mutation.account, ...remaining].sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  const next = mutation.remember ? { ...mutation.session, recentCredentials } : {
    version: 1 as const, userId: null, sessionId: '', deviceId: null,
    refreshToken: '', lastAuthAt: 0, updatedAt: mutation.session.updatedAt, recentCredentials,
  };
  return encryptPersistedSession(next);
};

/**
 * Exposes secure auth session read/write/clear IPC handlers.
 */
export const registerAuthSecureSessionIpc = (): void => {
  ipcMain.handle(AUTH_SECURE_SESSION_IPC_CHANNELS.get, async () =>
    decryptPersistedSession()
  );

  ipcMain.handle(AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot, async () => {
    const result = await readPersistedSession();
    return { ...toSecureSessionSnapshot(result.status === 'ok' ? result.session : null),
      ...(result.status === 'failed' ? { readFailed: true } : {}) };
  });

  ipcMain.handle(AUTH_SECURE_SESSION_IPC_CHANNELS.mutate, (_event, mutation: AuthSecureSessionMutation) =>
    serialized(() => mutateSession(mutation))
  );

  ipcMain.handle(
    AUTH_SECURE_SESSION_IPC_CHANNELS.set,
    async (_event, session: PersistedAuthSession) => serialized(async () => {
      const existing = await readPersistedSession();
      if (existing.status === 'failed') return { ok: false, reason: 'read_failed', detail: existing.detail };
      return encryptPersistedSession(session);
    })
  );

  ipcMain.handle(AUTH_SECURE_SESSION_IPC_CHANNELS.clear, async () => {
    await serialized(() => clearPersistedSession());
  });

  ipcMain.handle(
    AUTH_SECURE_SESSION_IPC_CHANNELS.getCredentials,
    async (): Promise<AuthCredentials | null> => {
      const session = await decryptPersistedSession();
      return session?.rememberCredentials && session?.credentials
        ? session.credentials
        : null;
    }
  );

  ipcMain.handle(
    AUTH_SECURE_SESSION_IPC_CHANNELS.getRecentCredentials,
    async (): Promise<RecentCredential[]> => {
      const session = await decryptPersistedSession();
      return recentAccounts(session);
    }
  );

  ipcMain.handle(
    AUTH_SECURE_SESSION_IPC_CHANNELS.setRecentCredentials,
    async (_event, recent: RecentCredential[]) => serialized(async () => {
      const session = await decryptPersistedSession();
      if (session) {
        session.recentCredentials = recent;
        await encryptPersistedSession(session);
      }
    })
  );
};
