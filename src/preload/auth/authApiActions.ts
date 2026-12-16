// authApiActions contains auth API action implementations for preload.
import type {
  AuthDomainError,
  AuthLoginInput,
  AuthLogoutInput,
  AuthProviderCatalogQuery,
  AuthProfileSnapshot,
  AuthProviderCatalogSnapshot,
  AuthSessionSnapshot,
  OnboardingGrantResult,
} from 'shared/auth/types';

import { preloadLogger } from '../logger';
import { AUTH_TIMEOUT_MS } from './authConfig';
import { requestAuthJson } from './authHttpClient';
import { isBlockedErrorCode, mapAuthHttpError } from './authErrorMapper';
import {
  parseLoginResponse,
  parseProfileResponse,
  type AuthLoginResponse,
  type AuthLogoutResponse,
  type AuthProfileResponse,
} from './authApiParsers';
import { parseProviderCatalogResponse } from './authProviderCatalogParser';
import {
  createUnauthorizedError,
  handleSessionError,
} from './session/authSessionPolicy';
import type { AuthSessionStore } from './session/authSessionStore';
import type { AuthSecureSessionStore } from './session/authSecureSessionStore';
import type { AuthCredentials, CredentialSaveFailureReason, PersistedAuthSession, RecentCredential } from 'shared/auth/secureSession';

type AuthApiActionDeps = {
  baseUrl: string;
  store: AuthSessionStore;
  now: () => number;
  secureStore: AuthSecureSessionStore;
  clearPersistedSession: () => Promise<void>;
  setPersistenceEnabled: (enabled: boolean) => void;
  resolveDeviceId: (deviceId?: string | null) => Promise<string | null>;
  ensureSessionRestored: () => Promise<void>;
  markSessionRestored: () => void;
  refreshSessionOnce: () => Promise<AuthSessionSnapshot>;
  runWithRefreshFallback: <T>(callback: () => Promise<T>) => Promise<T>;
  toAuthError: (error: unknown) => AuthDomainError;
  createAuthInternalError: (message: string) => AuthDomainError;
  onAuthenticated?: () => Promise<void>;
};

const PROVIDER_CATALOG_CACHE_TTL_MS = 3_000;

const saveFailureReason = (result: { reason?: string; detail?: CredentialSaveFailureReason }): CredentialSaveFailureReason => {
  if (result.detail) return result.detail;
  if (result.reason === 'encryption_unavailable') return 'keychain_unavailable';
  if (result.reason === 'write_failed') return 'write_failed';
  if (result.reason === 'limit_reached') return 'limit_reached';
  return 'unknown';
};

const MAX_RECENT_CREDENTIALS = 5;

/**
 * Upsert a recent credential into the list, keeping max 5 sorted by lastUsedAt desc.
 */
function upsertRecentCredential(
  existing: RecentCredential[],
  newEntry: RecentCredential,
): RecentCredential[] {
  // Remove existing entry with the same email
  const filtered = existing.filter((c) => c.email !== newEntry.email);
  // Insert new entry at the front
  const merged = [newEntry, ...filtered];
  // Sort by lastUsedAt desc and take top MAX_RECENT_CREDENTIALS
  merged.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  return merged.slice(0, MAX_RECENT_CREDENTIALS);
}

const shouldClearPersistedOnError = (code: AuthDomainError['code']): boolean =>
  code === 'token_invalid' ||
  code === 'token_expired' ||
  code === 'session_revoked' ||
  code === 'refresh_reused' ||
  code === 'unauthorized' ||
  code === 'device_banned' ||
  code === 'user_banned';

/**
 * Creates auth API action handlers.
 */
export const createAuthApiActions = (deps: AuthApiActionDeps) => {
  let providerCatalogInFlight: Promise<AuthProviderCatalogSnapshot> | null =
    null;
  let providerCatalogCache: {
    sessionId: string | null;
    fetchedAt: number;
    catalog: AuthProviderCatalogSnapshot;
  } | null = null;
  const clearProviderCatalogCache = () => {
    providerCatalogInFlight = null;
    providerCatalogCache = null;
  };

  return {
    loginPassword: async (
      input: AuthLoginInput
    ): Promise<AuthSessionSnapshot> => {
      const previousStatus = deps.store.getSnapshot().status;
      deps.store.setStatus('authenticating');
      try {
        const resolvedDeviceId = await deps.resolveDeviceId(input.deviceId);
        const response = await requestAuthJson<AuthLoginResponse>({
          baseUrl: deps.baseUrl,
          path: '/auth/login/password',
          method: 'POST',
          timeoutMs: AUTH_TIMEOUT_MS.login,
          body: {
            email: input.email,
            password: input.password,
          },
          deviceId: resolvedDeviceId ?? undefined,
        });
        if (!response.ok) {
          throw mapAuthHttpError({
            status: response.status,
            payload: response.payload,
          });
        }
        const parsed = parseLoginResponse(response.payload);
        if (!parsed) {
          throw deps.createAuthInternalError('Invalid login response payload.');
        }
        const session = deps.store.setAuthenticated({
          userId: parsed.userId,
          sessionId: parsed.sessionId,
          deviceId: resolvedDeviceId,
          accessToken: parsed.accessToken,
          refreshToken: parsed.refreshToken,
          lastAuthAt: deps.now(),
        });
        const remember = input.rememberSession !== false;
        deps.setPersistenceEnabled(remember);
        const now = deps.now();
        const account: RecentCredential = {
          email: input.email, password: remember ? input.password : null, lastUsedAt: now,
        };
        const payload: PersistedAuthSession = {
          version: 1, userId: session.userId, sessionId: parsed.sessionId,
          deviceId: session.deviceId, refreshToken: parsed.refreshToken,
          lastAuthAt: session.lastAuthAt ?? now, updatedAt: now,
          ...(remember ? { credentials: { email: input.email, password: input.password }, rememberCredentials: true } : {}),
        };
        let saved = true;
        let saveFailure: CredentialSaveFailureReason = 'unknown';
        try {
          if (deps.secureStore.mutate) {
            const result = await deps.secureStore.mutate({ kind: 'login', session: payload, account, remember, replaceEmail: input.replaceSavedAccount });
            saved = result.ok;
            saveFailure = saveFailureReason(result);
          } else if (remember) {
            const recent = await deps.secureStore.getRecentCredentials();
            const result = await deps.secureStore.set({ ...payload, recentCredentials: upsertRecentCredential(recent, account) });
            saved = result.ok;
            saveFailure = saveFailureReason(result);
          } else {
            await deps.clearPersistedSession();
          }
        } catch {
          saved = false;
        }
        await deps.onAuthenticated?.();
        clearProviderCatalogCache();
        deps.markSessionRestored();
        if (!saved) preloadLogger.warn('[auth] credential persistence failed', { reason: saveFailure });
        return saved ? session : { ...session, credentialSaveFailed: true, credentialSaveFailureReason: saveFailure };
      } catch (error) {
        const mapped = deps.toAuthError(error);
        if (isBlockedErrorCode(mapped.code)) {
          deps.store.markBlocked();
        } else {
          deps.store.setStatus(
            previousStatus === 'authenticated' ? 'authenticated' : 'anonymous'
          );
        }
        preloadLogger.warn('[auth] login failed', { code: mapped.code });
        throw mapped;
      }
    },

    refreshSession: async (): Promise<AuthSessionSnapshot> => {
      await deps.ensureSessionRestored();
      try {
        const session = await deps.refreshSessionOnce();
        await deps.onAuthenticated?.();
        return session;
      } catch (error) {
        const mapped = deps.toAuthError(error);
        if (shouldClearPersistedOnError(mapped.code)) {
          await deps.clearPersistedSession();
        }
        throw mapped;
      }
    },

    logout: async (input?: AuthLogoutInput): Promise<{ ok: true }> => {
      await deps.ensureSessionRestored();
      const logoutSessionId = deps.store.getSnapshot().sessionId;
      const tokenState = deps.store.getTokenState();
      if (!tokenState) {
        deps.store.clear();
        await deps.clearPersistedSession();
        clearProviderCatalogCache();
        deps.markSessionRestored();
        return { ok: true };
      }
      try {
        await deps.runWithRefreshFallback(async () => {
          const activeTokenState = deps.store.getTokenState();
          const session = deps.store.getSnapshot();
          if (session.sessionId !== logoutSessionId) return;
          if (!activeTokenState) {
            throw createUnauthorizedError();
          }
          const response = await requestAuthJson<AuthLogoutResponse>({
            baseUrl: deps.baseUrl,
            path: '/auth/logout',
            method: 'POST',
            timeoutMs: AUTH_TIMEOUT_MS.logout,
            body: {
              all: input?.all ?? false,
            },
            accessToken: activeTokenState.accessToken,
            deviceId: session.deviceId ?? undefined,
          });
          if (deps.store.getSnapshot().sessionId !== logoutSessionId) return;
          if (!response.ok) {
            throw mapAuthHttpError({
              status: response.status,
              payload: response.payload,
            });
          }
        });
        if (deps.store.getSnapshot().sessionId !== logoutSessionId) return { ok: true };
        deps.store.clear();
        await deps.clearPersistedSession();
        clearProviderCatalogCache();
        deps.markSessionRestored();
        return { ok: true };
      } catch (error) {
        if (deps.store.getSnapshot().sessionId !== logoutSessionId) return { ok: true };
        const mapped = deps.toAuthError(error);
        handleSessionError(deps.store, mapped);
        if (shouldClearPersistedOnError(mapped.code)) {
          await deps.clearPersistedSession();
        }
        preloadLogger.warn('[auth] logout failed', { code: mapped.code });
        throw mapped;
      }
    },

    getProfile: async (): Promise<AuthProfileSnapshot> => {
      await deps.ensureSessionRestored();
      try {
        return await deps.runWithRefreshFallback(async () => {
          const tokenState = deps.store.getTokenState();
          const session = deps.store.getSnapshot();
          if (!tokenState) {
            throw createUnauthorizedError();
          }
          const response = await requestAuthJson<AuthProfileResponse>({
            baseUrl: deps.baseUrl,
            path: '/me/profile',
            method: 'GET',
            timeoutMs: AUTH_TIMEOUT_MS.profile,
            accessToken: tokenState.accessToken,
            deviceId: session.deviceId ?? undefined,
          });
          if (!response.ok) {
            throw mapAuthHttpError({
              status: response.status,
              payload: response.payload,
            });
          }
          const profile = parseProfileResponse(response.payload);
          if (!profile) {
            throw deps.createAuthInternalError(
              'Invalid profile response payload.'
            );
          }
          return profile;
        });
      } catch (error) {
        const mapped = deps.toAuthError(error);
        handleSessionError(deps.store, mapped);
        if (shouldClearPersistedOnError(mapped.code)) {
          await deps.clearPersistedSession();
        }
        preloadLogger.warn('[auth] profile fetch failed', {
          code: mapped.code,
        });
        throw mapped;
      }
    },

    completeOnboarding: async (): Promise<OnboardingGrantResult> => {
      await deps.ensureSessionRestored();
      try {
        return await deps.runWithRefreshFallback(async () => {
          const tokenState = deps.store.getTokenState();
          const session = deps.store.getSnapshot();
          if (!tokenState) {
            throw createUnauthorizedError();
          }
          const response = await requestAuthJson<OnboardingGrantResult>({
            baseUrl: deps.baseUrl,
            path: '/onboarding/complete',
            method: 'POST',
            timeoutMs: 10_000,
            accessToken: tokenState.accessToken,
            deviceId: session.deviceId ?? undefined,
          });
          if (!response.ok) {
            throw mapAuthHttpError({
              status: response.status,
              payload: response.payload,
            });
          }
          const result = response.payload;
          if (!result) {
            throw deps.createAuthInternalError(
              'Invalid onboarding complete response payload.'
            );
          }
          return result;
        });
      } catch (error) {
        const mapped = deps.toAuthError(error);
        handleSessionError(deps.store, mapped);
        if (shouldClearPersistedOnError(mapped.code)) {
          await deps.clearPersistedSession();
        }
        preloadLogger.warn('[auth] onboarding complete failed', {
          code: mapped.code,
        });
        throw mapped;
      }
    },

    getProviderCatalog: async (
      input?: AuthProviderCatalogQuery
    ): Promise<AuthProviderCatalogSnapshot> => {
      await deps.ensureSessionRestored();
      const force = input?.force === true;
      const reason = input?.reason ?? 'unknown';
      const entrySnapshot = deps.store.getSnapshot();
      preloadLogger.info('[auth] provider catalog requested', {
        force,
        reason,
        sessionStatus: entrySnapshot.status,
        sessionId: entrySnapshot.sessionId,
      });
      if (providerCatalogInFlight) {
        preloadLogger.info('[auth] provider catalog use in-flight request', {
          force,
          reason,
        });
        return providerCatalogInFlight;
      }
      const now = deps.now();
      const sessionSnapshot = deps.store.getSnapshot();
      if (
        !force &&
        sessionSnapshot.status === 'authenticated' &&
        providerCatalogCache &&
        providerCatalogCache.sessionId === sessionSnapshot.sessionId &&
        now - providerCatalogCache.fetchedAt < PROVIDER_CATALOG_CACHE_TTL_MS
      ) {
        preloadLogger.info('[auth] provider catalog cache hit', {
          reason,
          sessionId: sessionSnapshot.sessionId,
          ageMs: now - providerCatalogCache.fetchedAt,
        });
        return providerCatalogCache.catalog;
      }
      const run = async (): Promise<AuthProviderCatalogSnapshot> => {
        const fetchStartedAt = Date.now();
        try {
          preloadLogger.info('[auth] provider catalog network fetch begin', {
            force,
            reason,
            sessionId: sessionSnapshot.sessionId,
          });
          const catalog = await deps.runWithRefreshFallback(async () => {
            const tokenState = deps.store.getTokenState();
            const session = deps.store.getSnapshot();
            if (!tokenState) {
              throw createUnauthorizedError();
            }
            const response = await requestAuthJson<unknown>({
              baseUrl: deps.baseUrl,
              path: '/me/providers',
              method: 'GET',
              timeoutMs: AUTH_TIMEOUT_MS.profile,
              accessToken: tokenState.accessToken,
              deviceId: session.deviceId ?? undefined,
            });
            if (!response.ok) {
              throw mapAuthHttpError({
                status: response.status,
                payload: response.payload,
              });
            }
            const catalog = parseProviderCatalogResponse(response.payload);
            if (!catalog) {
              throw deps.createAuthInternalError(
                'Invalid provider catalog response payload.'
              );
            }
            providerCatalogCache = {
              sessionId: session.sessionId,
              fetchedAt: deps.now(),
              catalog,
            };
            return catalog;
          });
          preloadLogger.info('[auth] provider catalog network fetch ok', {
            reason,
            aiProviders: catalog.aiProviders.length,
            sttProviders: catalog.sttProviders.length,
            sessionId: deps.store.getSnapshot().sessionId,
            elapsedMs: Date.now() - fetchStartedAt,
          });
          return catalog;
        } catch (error) {
          const mapped = deps.toAuthError(error);
          handleSessionError(deps.store, mapped);
          providerCatalogCache = null;
          if (shouldClearPersistedOnError(mapped.code)) {
            await deps.clearPersistedSession();
          }
          preloadLogger.warn('[auth] provider catalog fetch failed', {
            code: mapped.code,
          });
          throw mapped;
        }
      };
      providerCatalogInFlight = run().finally(() => {
        providerCatalogInFlight = null;
      });
      return providerCatalogInFlight;
    },

    getSessionSnapshot: async (): Promise<AuthSessionSnapshot> => {
      await deps.ensureSessionRestored();
      const snapshot = deps.store.getSnapshot();
      preloadLogger.debug('[auth] session snapshot requested', {
        status: snapshot.status,
        sessionId: snapshot.sessionId,
      });
      return snapshot;
    },

    clearSession: async (): Promise<void> => {
      deps.store.clear();
      await deps.clearPersistedSession();
      clearProviderCatalogCache();
      deps.markSessionRestored();
    },

    getSavedCredentials: async (): Promise<AuthCredentials | null> => {
      return await deps.secureStore.getCredentials();
    },

    getRecentCredentials: async (): Promise<RecentCredential[]> => {
      return await deps.secureStore.getRecentCredentials();
    },

    removeRecentCredential: async (email: string): Promise<void> => {
      if (deps.secureStore.mutate) {
        const result = await deps.secureStore.mutate({ kind: 'remove', email });
        if (!result.ok) throw new Error('Unable to remove saved account');
        return;
      }
      const existing = await deps.secureStore.getRecentCredentials();
      const session = await deps.secureStore.get();
      if (session) {
        session.recentCredentials = existing.filter(c => c.email !== email);
        if (session.credentials?.email === email) {
          session.credentials = undefined;
          session.rememberCredentials = undefined;
        }
        await deps.secureStore.set(session);
      }
    },
  };
};
