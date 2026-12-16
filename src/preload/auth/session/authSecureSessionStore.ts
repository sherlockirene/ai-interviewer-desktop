// Preload adapter for secure persisted auth session storage IPC.
import { ipcRenderer } from 'electron';
import {
  AUTH_SECURE_SESSION_IPC_CHANNELS,
  type PersistedAuthSession,
  type PersistedAuthSessionWriteResult,
  type AuthCredentials,
  type RecentCredential,
  type AuthSecureSessionSnapshot,
  type AuthSecureSessionMutation,
} from 'shared/auth/secureSession';

export type AuthSecureSessionStore = {
  mutate?: (mutation: AuthSecureSessionMutation) => Promise<PersistedAuthSessionWriteResult>;
  get: () => Promise<PersistedAuthSession | null>;
  set: (session: PersistedAuthSession) => Promise<PersistedAuthSessionWriteResult>;
  clear: () => Promise<void>;
  getCredentials: () => Promise<AuthCredentials | null>;
  getRecentCredentials: () => Promise<RecentCredential[]>;
  setRecentCredentials: (recent: RecentCredential[]) => Promise<void>;
};

/**
 * Creates secure session store bridge backed by main-process IPC handlers.
 */
export const createAuthSecureSessionStore = (): AuthSecureSessionStore => {
  /** 中文注释：单个 Preload 存储实例在启动期共享一次安全读取；写后必须失效。 */
  let snapshotInFlight: Promise<AuthSecureSessionSnapshot> | null = null;
  const getSnapshot = (): Promise<AuthSecureSessionSnapshot> => {
    snapshotInFlight ??= ipcRenderer.invoke(
      AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
    );
    const current = snapshotInFlight;
    return current.then(snapshot => {
      if (snapshot.readFailed && snapshotInFlight === current) snapshotInFlight = null;
      return snapshot;
    }, error => {
      if (snapshotInFlight === current) snapshotInFlight = null;
      throw error;
    });
  };
  const invalidateSnapshot = (): void => {
    snapshotInFlight = null;
  };

  return {
    mutate: async mutation => {
      const result = await ipcRenderer.invoke(AUTH_SECURE_SESSION_IPC_CHANNELS.mutate, mutation);
      invalidateSnapshot();
      return result;
    },
    get: async () => (await getSnapshot()).session,
    set: async (session: PersistedAuthSession) => {
      const result = await ipcRenderer.invoke(
        AUTH_SECURE_SESSION_IPC_CHANNELS.set,
        session
      );
      if (result.ok) {
        invalidateSnapshot();
      }
      return result;
    },
    clear: async () => {
      await ipcRenderer.invoke(AUTH_SECURE_SESSION_IPC_CHANNELS.clear);
      invalidateSnapshot();
    },
    getCredentials: async () => {
      const snapshot = await getSnapshot();
      const session = snapshot.session;
      if (session?.rememberCredentials && session.credentials) return session.credentials;
      const account = snapshot.recentCredentials[0];
      return account?.password != null ? { email: account.email, password: account.password } : null;
    },
    getRecentCredentials: async () =>
      (await getSnapshot()).recentCredentials,
    setRecentCredentials: async (recent: RecentCredential[]) => {
      await ipcRenderer.invoke(
        AUTH_SECURE_SESSION_IPC_CHANNELS.setRecentCredentials,
        recent
      );
      invalidateSnapshot();
    },
  };
};
