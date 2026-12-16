// Session-state policy helpers shared by preload auth flows.
import type { AuthDomainError } from 'shared/auth/types';

import {
  isBlockedErrorCode,
  shouldClearSession,
} from '../authErrorMapper';
import type { AuthSessionStore } from './authSessionStore';

/**
 * Creates the standard auth error when no active session/token exists.
 */
export const createUnauthorizedError = (): AuthDomainError => ({
  code: 'unauthorized',
  message: 'No active auth session.',
});

/**
 * Returns whether the failed call should attempt one refresh fallback.
 */
export const shouldAttemptRefresh = (
  error: AuthDomainError
): boolean =>
  error.code === 'token_expired' || error.code === 'unauthorized';

/**
 * Applies session transitions for auth-domain errors.
 */
export const handleSessionError = (
  store: AuthSessionStore,
  error: AuthDomainError
): void => {
  if (isBlockedErrorCode(error.code)) {
    store.markBlocked();
    return;
  }
  if (error.code === 'token_expired') {
    store.clear();
    store.markExpired();
    return;
  }
  if (error.code === 'unauthorized') {
    store.clear();
    return;
  }
  if (shouldClearSession(error.code)) {
    store.clear();
  }
};

/**
 * Returns whether refresh failure should restore previous non-error status.
 */
export const shouldRestoreStatusAfterRefreshError = (
  error: AuthDomainError
): boolean =>
  !isBlockedErrorCode(error.code) &&
  error.code !== 'token_expired' &&
  error.code !== 'unauthorized' &&
  !shouldClearSession(error.code);
