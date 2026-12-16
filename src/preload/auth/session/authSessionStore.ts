// In-memory auth session/token store for preload auth APIs.
import type {
  AuthSessionSnapshot,
  AuthSessionStatus,
} from 'shared/auth/types';

type AuthTokenState = {
  accessToken: string;
  refreshToken: string;
};

export type AuthStoredSession = {
  userId: string | null;
  sessionId: string;
  deviceId: string | null;
  accessToken: string;
  refreshToken: string;
  lastAuthAt: number;
};

export type AuthRefreshBootstrap = {
  userId: string | null;
  sessionId: string;
  deviceId: string | null;
  refreshToken: string;
  lastAuthAt: number;
};

/**
 * Extracts JWT `exp` as epoch milliseconds when available.
 */
export const decodeJwtExpirationMs = (token: string): number | null => {
  const parts = token.split('.');
  if (parts.length < 2) {
    return null;
  }
  try {
    const payloadRaw = parts[1]
      .replaceAll('-', '+')
      .replaceAll('_', '/');
    const payload = JSON.parse(
      Buffer.from(payloadRaw, 'base64').toString('utf8')
    ) as { exp?: unknown };
    if (typeof payload.exp !== 'number') {
      return null;
    }
    return payload.exp * 1000;
  } catch {
    return null;
  }
};

const createAnonymousSnapshot = (): AuthSessionSnapshot => ({
  status: 'anonymous',
  userId: null,
  sessionId: null,
  deviceId: null,
  accessTokenExpiresAt: null,
  lastAuthAt: null,
});

/**
 * Creates the mutable preload session store used by auth bridge APIs.
 */
export const createAuthSessionStore = () => {
  let tokenState: AuthTokenState | null = null;
  let snapshot: AuthSessionSnapshot = createAnonymousSnapshot();

  const setStatus = (status: AuthSessionStatus): AuthSessionSnapshot => {
    snapshot = { ...snapshot, status };
    return snapshot;
  };

  return {
    getSnapshot: (): AuthSessionSnapshot => snapshot,

    getTokenState: (): AuthTokenState | null => tokenState,

    setStatus,

    setAuthenticated: (
      input: AuthStoredSession
    ): AuthSessionSnapshot => {
      tokenState = {
        accessToken: input.accessToken,
        refreshToken: input.refreshToken,
      };
      snapshot = {
        status: 'authenticated',
        userId: input.userId,
        sessionId: input.sessionId,
        deviceId: input.deviceId,
        accessTokenExpiresAt: decodeJwtExpirationMs(input.accessToken),
        lastAuthAt: input.lastAuthAt,
      };
      return snapshot;
    },

    setRefreshBootstrap: (
      input: AuthRefreshBootstrap
    ): AuthSessionSnapshot => {
      tokenState = {
        accessToken: '',
        refreshToken: input.refreshToken,
      };
      snapshot = {
        status: 'refreshing',
        userId: input.userId,
        sessionId: input.sessionId,
        deviceId: input.deviceId,
        accessTokenExpiresAt: null,
        lastAuthAt: input.lastAuthAt,
      };
      return snapshot;
    },

    markExpired: (): AuthSessionSnapshot => setStatus('expired'),

    markBlocked: (): AuthSessionSnapshot => setStatus('blocked'),

    clear: (): AuthSessionSnapshot => {
      tokenState = null;
      snapshot = createAnonymousSnapshot();
      return snapshot;
    },
  };
};

export type AuthSessionStore = ReturnType<typeof createAuthSessionStore>;
