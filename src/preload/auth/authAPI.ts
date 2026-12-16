// Preload auth bridge that talks to backend auth/profile endpoints.
import type { AuthDomainError } from 'shared/auth/types';

import { preloadLogger } from '../logger';
import { resolveAuthApiBaseUrl } from './authConfig';
import { mapAuthUnknownError } from './authErrorMapper';
import {
  createAuthSessionStore,
  type AuthSessionStore,
} from './session/authSessionStore';
import { createAuthRefreshCoordinator } from './refresh/authRefreshCoordinator';
import type { AuthSecureSessionStore } from './session/authSecureSessionStore';
import type { AuthDeviceIdProvider } from './store/authDeviceIdProvider';
import {
  createNoopDeviceIdProvider,
  createNoopSecureStore,
  createSessionPersistenceController,
} from './session/authSessionPersistence';
import { createAuthApiActions } from './authApiActions';

type CreateAuthAPIOptions = {
  baseUrl?: string;
  store?: AuthSessionStore;
  secureStore?: AuthSecureSessionStore;
  deviceIdProvider?: AuthDeviceIdProvider;
  onAuthenticated?: () => Promise<void>;
  restoreOnStartup?: boolean;
  now?: () => number;
};

const toAuthError = (error: unknown): AuthDomainError =>
  mapAuthUnknownError(error);

const createAuthInternalError = (message: string): AuthDomainError => ({
  code: 'internal_error',
  message,
});

/**
 * Creates the auth API exposed by preload (`window.App.auth`).
 */
export const createAuthAPI = (
  options: CreateAuthAPIOptions = {}
) => {
  const now = options.now ?? (() => Date.now());
  const baseUrl = options.baseUrl ?? resolveAuthApiBaseUrl();
  const store = options.store ?? createAuthSessionStore();
  const secureStore = options.secureStore ?? createNoopSecureStore();
  const deviceIdProvider =
    options.deviceIdProvider ?? createNoopDeviceIdProvider();
  const onAuthenticated = options.onAuthenticated;
  const { refreshSessionOnce, runWithRefreshFallback } =
    createAuthRefreshCoordinator({
      baseUrl,
      store,
      now,
      toAuthError,
      createAuthInternalError,
      onRefreshed: async (session, token, previousSessionId) => {
        try { await persistSession(session, token, previousSessionId); }
        catch { preloadLogger.warn('[auth] refreshed session persistence failed'); }
      },
      onRefreshError: (error) => {
        preloadLogger.warn('[auth] refresh failed', { code: error.code });
      },
    });
  const {
    persistSession,
    setPersistenceEnabled,
    clearPersistedSession,
    resolveDeviceId,
    ensureSessionRestored,
    markSessionRestored,
  } = createSessionPersistenceController({
    store,
    secureStore,
    deviceIdProvider,
    now,
    refreshSessionOnce,
    toAuthError,
    onRestoreError: error => {
      preloadLogger.warn('[auth] restore failed', { code: error.code });
    },
    onPersistSkipped: reason => {
      preloadLogger.warn('[auth] secure session persist skipped', {
        reason,
      });
    },
    onAuthenticated,
  });
  const api = createAuthApiActions({
    baseUrl,
    store,
    now,
    secureStore,
    setPersistenceEnabled,
    clearPersistedSession,
    resolveDeviceId,
    ensureSessionRestored,
    markSessionRestored,
    refreshSessionOnce,
    runWithRefreshFallback,
    toAuthError,
    createAuthInternalError,
    onAuthenticated,
  });
  if (options.restoreOnStartup) {
    void ensureSessionRestored();
  }
  return api;
};

export type AuthAPI = ReturnType<typeof createAuthAPI>;
