// Session persistence helpers for auth preload API.
import type { AuthSessionSnapshot, AuthDomainError } from 'shared/auth/types';
import type { PersistedAuthSession } from 'shared/auth/secureSession';

import { handleSessionError } from './authSessionPolicy';
import type { AuthSessionStore } from './authSessionStore';
import type { AuthSecureSessionStore } from './authSecureSessionStore';
import type { AuthDeviceIdProvider } from '../store/authDeviceIdProvider';

export const createNoopSecureStore = (): AuthSecureSessionStore => ({
  get: async () => null,
  set: async () => ({ ok: false, reason: 'encryption_unavailable' }),
  clear: async () => undefined,
  getCredentials: async () => null,
  getRecentCredentials: async () => [],
  setRecentCredentials: async () => undefined,
});

export const createNoopDeviceIdProvider = (): AuthDeviceIdProvider => ({
  get: async () => null,
});

type SessionPersistenceControllerInput = {
  store: AuthSessionStore;
  secureStore: AuthSecureSessionStore;
  deviceIdProvider: AuthDeviceIdProvider;
  now: () => number;
  refreshSessionOnce: () => Promise<AuthSessionSnapshot>;
  toAuthError: (error: unknown) => AuthDomainError;
  onRestoreError: (error: AuthDomainError) => void;
  onPersistSkipped: (reason: string) => void;
  onAuthenticated?: () => Promise<void>;
};

export const createSessionPersistenceController = (
  input: SessionPersistenceControllerInput
) => {
  let hasRestoredSession = false;
  let persistenceEnabled = true;
  let restoreInFlight: Promise<void> | null = null;

  const persistSession = async (
    session: AuthSessionSnapshot,
    refreshToken: string,
    expectedSessionId?: string
  ): Promise<void> => {
    if (!persistenceEnabled || !session.sessionId || !refreshToken) {
      return;
    }
    const existing = await input.secureStore.get();
    const payload: PersistedAuthSession = {
      ...existing,
      version: 1,
      userId: session.userId,
      sessionId: session.sessionId,
      deviceId: session.deviceId,
      refreshToken,
      lastAuthAt: session.lastAuthAt ?? input.now(),
      updatedAt: input.now(),
    };
    const result = input.secureStore.mutate
      ? await input.secureStore.mutate({ kind: 'refresh', session: payload, expectedSessionId })
      : await input.secureStore.set(payload);
    if (!result.ok) {
      input.onPersistSkipped(result.reason ?? 'unknown');
    }
  };

  const clearPersistedSession = async (): Promise<void> => {
    if (input.secureStore.mutate) await input.secureStore.mutate({ kind: 'clear' });
    else await input.secureStore.clear();
  };

  const resolveDeviceId = async (
    candidate?: string | null
  ): Promise<string | null> => {
    const trimmedCandidate = candidate?.trim();
    if (trimmedCandidate) {
      return trimmedCandidate;
    }
    try {
      return await input.deviceIdProvider.get();
    } catch {
      return null;
    }
  };

  const restoreSessionFromSecureStore = async (): Promise<void> => {
    const persisted = await input.secureStore.get();
    if (!persisted?.sessionId || !persisted.refreshToken) {
      return;
    }
    const resolvedDeviceId = await resolveDeviceId(persisted.deviceId);
    input.store.setRefreshBootstrap({
      userId: persisted.userId,
      sessionId: persisted.sessionId,
      deviceId: resolvedDeviceId,
      refreshToken: persisted.refreshToken,
      lastAuthAt: persisted.lastAuthAt,
    });
    try {
      await input.refreshSessionOnce();
      await input.onAuthenticated?.();
    } catch (error) {
      const mapped = input.toAuthError(error);
      handleSessionError(input.store, mapped);
      // Don't clear the persisted file on refresh failure — it may contain
      // saved credentials (email/password) that the user explicitly chose to
      // remember. The file will be overwritten on next successful login.
      input.onRestoreError(mapped);
    }
  };

  const ensureSessionRestored = async (): Promise<void> => {
    if (hasRestoredSession) {
      return;
    }
    if (restoreInFlight) {
      return restoreInFlight;
    }
    restoreInFlight = restoreSessionFromSecureStore().finally(() => {
      hasRestoredSession = true;
      restoreInFlight = null;
    });
    return restoreInFlight;
  };

  const markSessionRestored = () => {
    hasRestoredSession = true;
  };

  return {
    persistSession,
    setPersistenceEnabled: (enabled: boolean) => { persistenceEnabled = enabled; },
    clearPersistedSession,
    resolveDeviceId,
    ensureSessionRestored,
    markSessionRestored,
  };
};
