// Error-state resolution for AuthSessionService.
import type {
  AuthDomainErrorCode,
  AuthSessionSnapshot,
} from 'shared/auth/types';

import type { AuthSessionViewState } from './stateStore';
import { createInitialSession } from './stateStore';

const createGuidance = (
  action: AuthSessionViewState['guidance']['action'],
  message: string | null
): AuthSessionViewState['guidance'] => ({
  action,
  message,
});

export const resolveAuthErrorState = (
  code: AuthDomainErrorCode,
  currentSession: AuthSessionSnapshot
): {
  session: AuthSessionSnapshot;
  shouldClearProfile: boolean;
  guidance: AuthSessionViewState['guidance'];
} => {
  if (code === 'device_banned' || code === 'user_banned') {
    return {
      session: {
        ...createInitialSession(),
        status: 'blocked',
      },
      shouldClearProfile: true,
      guidance: createGuidance(
        'contact_support',
        'This account or device is blocked. Contact support.'
      ),
    };
  }
  if (
    code === 'token_invalid' ||
    code === 'session_revoked' ||
    code === 'refresh_reused' ||
    code === 'unauthorized'
  ) {
    return {
      session: createInitialSession(),
      shouldClearProfile: true,
      guidance: createGuidance(
        'reauth',
        'Session is no longer valid. Please sign in again.'
      ),
    };
  }
  if (code === 'token_expired') {
    return {
      session: {
        ...createInitialSession(),
        status: 'expired',
      },
      shouldClearProfile: true,
      guidance: createGuidance(
        'reauth',
        'Session expired. Please sign in again.'
      ),
    };
  }
  if (
    code === 'network_error' ||
    code === 'timeout' ||
    code === 'rate_limited'
  ) {
    return {
      session: {
        ...currentSession,
        status: currentSession.status,
      },
      shouldClearProfile: false,
      guidance: createGuidance(
        'retry',
        'Temporary issue detected. Please retry in a moment.'
      ),
    };
  }
  return {
    session: {
      ...currentSession,
      status: currentSession.status,
    },
    shouldClearProfile: false,
    guidance: createGuidance('none', null),
  };
};
