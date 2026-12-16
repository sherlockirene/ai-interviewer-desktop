// Refresh coordinator for preload auth APIs (single-flight + retry policy).
import type {
  AuthDomainError,
  AuthSessionSnapshot,
} from 'shared/auth/types';

import { AUTH_TIMEOUT_MS } from '../authConfig';
import {
  parseRefreshResponse,
  type AuthRefreshResponse,
} from '../authApiParsers';
import { mapAuthHttpError } from '../authErrorMapper';
import { requestAuthJson } from '../authHttpClient';
import type { AuthSessionStore } from '../session/authSessionStore';
import {
  createUnauthorizedError,
  handleSessionError,
  shouldAttemptRefresh,
  shouldRestoreStatusAfterRefreshError,
} from '../session/authSessionPolicy';

type AuthRefreshCoordinatorOptions = {
  baseUrl: string;
  store: AuthSessionStore;
  now: () => number;
  toAuthError: (error: unknown) => AuthDomainError;
  createAuthInternalError: (message: string) => AuthDomainError;
  onRefreshError?: (error: AuthDomainError) => void;
  onRefreshed?: (session: AuthSessionSnapshot, refreshToken: string, previousSessionId: string) => Promise<void>;
};

/**
 * Creates refresh helpers with a single in-flight refresh promise.
 */
export const createAuthRefreshCoordinator = (
  options: AuthRefreshCoordinatorOptions
) => {
  let refreshInFlight: Promise<AuthSessionSnapshot> | null = null;

  const runRefreshSession = async (): Promise<AuthSessionSnapshot> => {
    const tokenState = options.store.getTokenState();
    const session = options.store.getSnapshot();
    if (!tokenState || !session.sessionId) {
      throw createUnauthorizedError();
    }
    const previousStatus = session.status;
    options.store.setStatus('refreshing');
    try {
      const response = await requestAuthJson<AuthRefreshResponse>({
        baseUrl: options.baseUrl,
        path: '/auth/token',
        method: 'POST',
        timeoutMs: AUTH_TIMEOUT_MS.refresh,
        body: {
          refreshToken: tokenState.refreshToken,
          deviceId: session.deviceId ?? undefined,
        },
      });
      if (!response.ok) {
        throw mapAuthHttpError({
          status: response.status,
          payload: response.payload,
        });
      }
      const parsed = parseRefreshResponse(response.payload);
      if (!parsed) {
        throw options.createAuthInternalError(
          'Invalid refresh response payload.'
        );
      }
      // A late refresh must not replace a newer login or a cleared session.
      if (options.store.getSnapshot().sessionId !== session.sessionId) {
        return options.store.getSnapshot();
      }
      const refreshed = options.store.setAuthenticated({
        userId: session.userId,
        sessionId: parsed.sessionId,
        deviceId: session.deviceId,
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        lastAuthAt: options.now(),
      });
      await options.onRefreshed?.(refreshed, parsed.refreshToken, session.sessionId);
      return refreshed;
    } catch (error) {
      if (options.store.getSnapshot().sessionId !== session.sessionId) {
        return options.store.getSnapshot();
      }
      const mapped = options.toAuthError(error);
      handleSessionError(options.store, mapped);
      if (shouldRestoreStatusAfterRefreshError(mapped)) {
        options.store.setStatus(
          previousStatus === 'authenticated'
            ? 'authenticated'
            : 'anonymous'
        );
      }
      options.onRefreshError?.(mapped);
      throw mapped;
    }
  };

  const refreshSessionOnce = (): Promise<AuthSessionSnapshot> => {
    if (refreshInFlight) {
      return refreshInFlight;
    }
    refreshInFlight = runRefreshSession().finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  };

  const runWithRefreshFallback = async <T>(
    operation: () => Promise<T>
  ): Promise<T> => {
    try {
      return await operation();
    } catch (error) {
      const mapped = options.toAuthError(error);
      if (!shouldAttemptRefresh(mapped)) {
        throw mapped;
      }
    }
    await refreshSessionOnce();
    return operation();
  };

  return {
    refreshSessionOnce,
    runWithRefreshFallback,
  };
};
