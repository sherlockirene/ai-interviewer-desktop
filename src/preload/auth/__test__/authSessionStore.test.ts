// Unit tests for preload auth session store behavior.
import { describe, expect, it } from 'vitest';

import {
  createAuthSessionStore,
  decodeJwtExpirationMs,
} from '../session/authSessionStore';

const createTokenWithExp = (exp: number): string => {
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  return `header.${payload}.signature`;
};

describe('authSessionStore', () => {
  it('starts with anonymous snapshot and no tokens', () => {
    const store = createAuthSessionStore();

    expect(store.getSnapshot()).toEqual({
      status: 'anonymous',
      userId: null,
      sessionId: null,
      deviceId: null,
      accessTokenExpiresAt: null,
      lastAuthAt: null,
    });
    expect(store.getTokenState()).toBeNull();
  });

  it('stores authenticated snapshot without exposing tokens', () => {
    const store = createAuthSessionStore();
    const token = createTokenWithExp(1_700_000_000);

    const snapshot = store.setAuthenticated({
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessToken: token,
      refreshToken: 'refresh_1',
      lastAuthAt: 1_699_999_000_000,
    });

    expect(snapshot.status).toBe('authenticated');
    expect(snapshot.userId).toBe('user_1');
    expect(snapshot.accessTokenExpiresAt).toBe(1_700_000_000_000);
    expect(store.getTokenState()).toEqual({
      accessToken: token,
      refreshToken: 'refresh_1',
    });
  });

  it('marks expired and blocked states', () => {
    const store = createAuthSessionStore();

    store.markExpired();
    expect(store.getSnapshot().status).toBe('expired');

    store.markBlocked();
    expect(store.getSnapshot().status).toBe('blocked');
  });

  it('clears session and tokens', () => {
    const store = createAuthSessionStore();
    store.setAuthenticated({
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessToken: createTokenWithExp(1_700_000_000),
      refreshToken: 'refresh_1',
      lastAuthAt: 1_699_999_000_000,
    });

    const snapshot = store.clear();

    expect(snapshot.status).toBe('anonymous');
    expect(snapshot.lastAuthAt).toBeNull();
    expect(store.getTokenState()).toBeNull();
  });

  it('returns null for invalid JWT payloads', () => {
    expect(decodeJwtExpirationMs('bad-token')).toBeNull();
    expect(decodeJwtExpirationMs('a.b.c')).toBeNull();
  });
});
