// Unit tests for preload auth API bridge behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSecureSessionStore } from '../session/authSecureSessionStore';
import type { PersistedAuthSession } from 'shared/auth/secureSession';

import { createAuthAPI } from '../authAPI';

const createTokenWithExp = (exp: number): string => {
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  return `header.${payload}.signature`;
};

const jsonResponse = (status: number, payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

  it('persists refresh session after login by default', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        user: { id: 'user_1' },
        accessToken: createTokenWithExp(1_700_000_000),
        refreshToken: 'refresh_1',
        sessionId: 'session_1',
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue({ ok: true }),
      clear: vi.fn().mockResolvedValue(undefined),
      getCredentials: vi.fn().mockResolvedValue(null),
      getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn().mockResolvedValue(undefined),
    };
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_699_999_000_000,
      secureStore,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    expect(secureStore.set).toHaveBeenCalledWith({
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1_699_999_000_000,
      updatedAt: 1_699_999_000_000,
      credentials: {
        email: 'demo@example.com',
        password: 'pwd',
      },
      rememberCredentials: true,
      recentCredentials: [
        {
          email: 'demo@example.com',
          password: 'pwd',
          lastUsedAt: 1_699_999_000_000,
        },
      ],
    });
  });

  it('surfaces a safe diagnostic when encryption is unavailable', async () => {
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(null), set: vi.fn(), clear: vi.fn(),
      getCredentials: vi.fn().mockResolvedValue(null), getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn(), mutate: vi.fn().mockResolvedValue({ ok: false, reason: 'read_failed', detail: 'keychain_unavailable' }),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { user: { id: 'u' }, accessToken: 'a', refreshToken: 'r', sessionId: 's' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore });
    await expect(api.loginPassword({ email: 'a@example.com', password: 'fixture' }))
      .resolves.toMatchObject({ status: 'authenticated', credentialSaveFailed: true, credentialSaveFailureReason: 'keychain_unavailable' });
  });

  it('keeps a successful login when secure storage throws and reports the save failure', async () => {
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(null), set: vi.fn(), clear: vi.fn(),
      getCredentials: vi.fn().mockResolvedValue(null), getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn(), mutate: vi.fn().mockRejectedValue(new Error('unavailable')),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { user: { id: 'u' }, accessToken: 'a', refreshToken: 'r', sessionId: 's' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore });
    await expect(api.loginPassword({ email: 'a@example.com', password: 'fixture' }))
      .resolves.toMatchObject({ status: 'authenticated', credentialSaveFailed: true });
  });

  it('keeps the newer account when an older refresh fails after switching', async () => {
    let finishRefresh!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { finishRefresh = resolve; });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'a' }, accessToken: 'a', refreshToken: 'ra', sessionId: 'sa' }))
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'b' }, accessToken: 'b', refreshToken: 'rb', sessionId: 'sb' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });
    await api.loginPassword({ email: 'a@example.com', password: 'fixture' });
    const refresh = api.refreshSession();
    await Promise.resolve(); await Promise.resolve();
    await api.loginPassword({ email: 'b@example.com', password: 'fixture' });
    finishRefresh(jsonResponse(422, { error: { code: 'token_invalid' } }));
    await expect(refresh).resolves.toMatchObject({ status: 'authenticated', userId: 'b' });
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({ status: 'authenticated', userId: 'b' });
  });

  it('keeps the newer account when an older refresh succeeds after switching', async () => {
    let finishRefresh!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { finishRefresh = resolve; });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'a' }, accessToken: 'a', refreshToken: 'ra', sessionId: 'sa' }))
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'b' }, accessToken: 'b', refreshToken: 'rb', sessionId: 'sb' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });
    await api.loginPassword({ email: 'a@example.com', password: 'fixture' });
    const refresh = api.refreshSession();
    await Promise.resolve(); await Promise.resolve();
    await api.loginPassword({ email: 'b@example.com', password: 'fixture' });
    finishRefresh(jsonResponse(200, { accessToken: 'a2', refreshToken: 'ra2', sessionId: 'sa2' }));
    await expect(refresh).resolves.toMatchObject({ status: 'authenticated', userId: 'b' });
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({ status: 'authenticated', userId: 'b' });
  });

  it('does not clear a newer account when an older logout completes', async () => {
    let finishLogout!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { finishLogout = resolve; });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'a' }, accessToken: 'a', refreshToken: 'ra', sessionId: 'sa' }))
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'b' }, accessToken: 'b', refreshToken: 'rb', sessionId: 'sb' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });
    await api.loginPassword({ email: 'a@example.com', password: 'fixture' });
    const logout = api.logout();
    await Promise.resolve(); await Promise.resolve();
    await api.loginPassword({ email: 'b@example.com', password: 'fixture' });
    finishLogout(jsonResponse(200, { ok: true }));
    await logout;
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({ status: 'authenticated', userId: 'b' });
  });

  it('does not refresh a newer account when an older logout expires', async () => {
    let finishLogout!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { finishLogout = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'a' }, accessToken: 'a', refreshToken: 'ra', sessionId: 'sa' }))
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'b' }, accessToken: 'b', refreshToken: 'rb', sessionId: 'sb' }))
      .mockResolvedValue(jsonResponse(422, { error: { code: 'token_invalid' } }));
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });
    await api.loginPassword({ email: 'a@example.com', password: 'fixture' });
    const logout = api.logout();
    await Promise.resolve(); await Promise.resolve();
    await api.loginPassword({ email: 'b@example.com', password: 'fixture' });
    finishLogout(jsonResponse(419, { error: { code: 'token_expired' } }));
    await logout;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({ status: 'authenticated', userId: 'b' });
  });

  it('persists rotated refresh tokens after automatic profile retry', async () => {
    const mutate = vi.fn().mockResolvedValue({ ok: true });
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(null), set: vi.fn(), clear: vi.fn(),
      getCredentials: vi.fn().mockResolvedValue(null), getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn(), mutate,
    };
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'u' }, accessToken: 'a', refreshToken: 'r1', sessionId: 's1' }))
      .mockResolvedValueOnce(jsonResponse(419, { error: { code: 'token_expired' } }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'b', refreshToken: 'r2', sessionId: 's2' }))
      .mockResolvedValueOnce(jsonResponse(200, { userId: 'u', email: 'a@example.com', planId: 'free', isBanned: false, bannedAt: null, banReason: null, balance: 0, recentLedger: [] })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore });
    await api.loginPassword({ email: 'a@example.com', password: 'fixture' });
    await api.getProfile();
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'refresh', session: expect.objectContaining({ refreshToken: 'r2' }) }));
  });

  it('does not persist a refreshed session after login without remembering', async () => {
    const mutate = vi.fn().mockResolvedValue({ ok: true });
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(null), set: vi.fn(), clear: vi.fn(),
      getCredentials: vi.fn().mockResolvedValue(null), getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn(), mutate,
    };
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'u' }, accessToken: 'a', refreshToken: 'r1', sessionId: 's1' }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'b', refreshToken: 'r2', sessionId: 's2' })));
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787', secureStore });
    await api.loginPassword({ email: 'a@example.com', password: 'fixture', rememberSession: false });
    await api.refreshSession();
    expect(mutate.mock.calls.map(call => call[0].kind)).toEqual(['login']);
  });

  it('restores persisted refresh session and refreshes on first snapshot', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, {
        accessToken: createTokenWithExp(1_700_100_000),
        refreshToken: 'refresh_2',
        sessionId: 'session_2',
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const persisted: PersistedAuthSession = {
      version: 1,
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      refreshToken: 'refresh_1',
      lastAuthAt: 1_699_999_000_000,
      updatedAt: 1_699_999_000_000,
      credentials: { email: 'saved@example.com', password: 'saved-password' },
      rememberCredentials: true,
      recentCredentials: [{ email: 'saved@example.com', password: 'saved-password', lastUsedAt: 1 }],
    };
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(persisted),
      set: vi.fn().mockResolvedValue({ ok: true }),
      clear: vi.fn().mockResolvedValue(undefined),
      getCredentials: vi.fn().mockResolvedValue(null),
      getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn().mockResolvedValue(undefined),
    };
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_700_000_000_000,
      secureStore,
    });

    const snapshot = await api.getSessionSnapshot();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(requestInit.body).toBe(
      JSON.stringify({
        refreshToken: 'refresh_1',
        deviceId: 'device_1',
      })
    );
    expect(snapshot).toMatchObject({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_2',
      deviceId: 'device_1',
    });
    expect(secureStore.set).toHaveBeenCalledWith({
      version: 1,
      userId: 'user_1',
      sessionId: 'session_2',
      deviceId: 'device_1',
      refreshToken: 'refresh_2',
      lastAuthAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      credentials: persisted.credentials,
      rememberCredentials: true,
      recentCredentials: persisted.recentCredentials,
    });
  });

  it('clears persisted session when login rememberSession is false', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        user: { id: 'user_1' },
        accessToken: createTokenWithExp(1_700_000_000),
        refreshToken: 'refresh_1',
        sessionId: 'session_1',
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const secureStore: AuthSecureSessionStore = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue({ ok: true }),
      clear: vi.fn().mockResolvedValue(undefined),
      getCredentials: vi.fn().mockResolvedValue(null),
      getRecentCredentials: vi.fn().mockResolvedValue([]),
      setRecentCredentials: vi.fn().mockResolvedValue(undefined),
    };
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      secureStore,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      rememberSession: false,
    });

    expect(secureStore.set).not.toHaveBeenCalled();
    expect(secureStore.clear).toHaveBeenCalledTimes(1);
  });

describe('createAuthAPI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs in and stores token-free session snapshot', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        user: { id: 'user_1' },
        accessToken: createTokenWithExp(1_700_000_000),
        refreshToken: 'refresh_1',
        sessionId: 'session_1',
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_699_999_000_000,
    });

    const snapshot = await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8787/auth/login/password'
    );
    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(requestInit.headers).toEqual({
      'Content-Type': 'application/json',
      'x-device-id': 'device_1',
    });
    expect(snapshot).toEqual({
      status: 'authenticated',
      credentialSaveFailed: true,
      credentialSaveFailureReason: 'keychain_unavailable',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
  });

  it('uses auto-resolved desktop device id when login input omits device id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        user: { id: 'user_1' },
        accessToken: createTokenWithExp(1_700_000_000),
        refreshToken: 'refresh_1',
        sessionId: 'session_1',
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_699_999_000_000,
      deviceIdProvider: {
        get: vi.fn().mockResolvedValue('desktop_auto_1'),
      },
    });

    const snapshot = await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(requestInit.headers).toEqual({
      'Content-Type': 'application/json',
      'x-device-id': 'desktop_auto_1',
    });
    expect(snapshot.deviceId).toBe('desktop_auto_1');
  });

  it('refreshes session using stored refresh token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          accessToken: createTokenWithExp(1_700_100_000),
          refreshToken: 'refresh_2',
          sessionId: 'session_2',
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_700_000_000_000,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const snapshot = await api.refreshSession();

    const refreshRequestInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(refreshRequestInit.body).toBe(
      JSON.stringify({
        refreshToken: 'refresh_1',
        deviceId: 'device_1',
      })
    );
    expect(snapshot.sessionId).toBe('session_2');
    expect(snapshot.accessTokenExpiresAt).toBe(1_700_100_000_000);
  });

  it('deduplicates concurrent refresh requests with one in-flight call', async () => {
    let resolveRefresh:
      | ((value: Response) => void)
      | undefined;
    const refreshResponse = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockImplementationOnce(async () => refreshResponse);
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_700_000_000_000,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    const first = api.refreshSession();
    const second = api.refreshSession();

    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    resolveRefresh?.(
      jsonResponse(200, {
        accessToken: createTokenWithExp(1_700_100_000),
        refreshToken: 'refresh_2',
        sessionId: 'session_2',
      })
    );

    const [firstSnapshot, secondSnapshot] = await Promise.all([
      first,
      second,
    ]);
    expect(firstSnapshot.sessionId).toBe('session_2');
    expect(secondSnapshot.sessionId).toBe('session_2');
  });

  it('clears local session when refresh token is invalid', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(422, {
          error: {
            code: 'token_invalid',
            message: 'invalid token',
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    await expect(api.refreshSession()).rejects.toMatchObject({
      code: 'token_invalid',
    });

    await expect(api.getSessionSnapshot()).resolves.toMatchObject({
      status: 'anonymous',
      userId: null,
    });
  });

  it('restores authenticated status when refresh fails by network error', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockRejectedValueOnce(new TypeError('network down'));
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    await expect(api.refreshSession()).rejects.toMatchObject({
      code: 'network_error',
    });
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
    });
  });

  it('fetches profile with bearer token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          userId: 'user_1',
          email: 'demo@example.com',
          planId: 'pro',
          isBanned: false,
          bannedAt: null,
          banReason: null,
          balance: 12,
          recentLedger: [],
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const profile = await api.getProfile();

    const profileRequestInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(profileRequestInit.headers).toEqual({
      Authorization: expect.stringContaining('Bearer '),
      'x-device-id': 'device_1',
    });
    expect(profile.email).toBe('demo@example.com');
  });

  it('retries profile once after token_expired with a single refresh', async () => {
    const expiredToken = createTokenWithExp(1_700_000_000);
    const refreshedToken = createTokenWithExp(1_700_100_000);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: expiredToken,
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(419, {
          error: {
            code: 'token_expired',
            message: 'expired',
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          accessToken: refreshedToken,
          refreshToken: 'refresh_2',
          sessionId: 'session_2',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          userId: 'user_1',
          email: 'demo@example.com',
          planId: 'pro',
          isBanned: false,
          bannedAt: null,
          banReason: null,
          balance: 12,
          recentLedger: [],
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const profile = await api.getProfile();

    const firstProfileRequest = fetchMock.mock.calls[1]?.[1] as RequestInit;
    const retriedProfileRequest = fetchMock.mock.calls[3]?.[1] as RequestInit;

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(firstProfileRequest.headers).toEqual({
      Authorization: `Bearer ${expiredToken}`,
      'x-device-id': 'device_1',
    });
    expect(retriedProfileRequest.headers).toEqual({
      Authorization: `Bearer ${refreshedToken}`,
      'x-device-id': 'device_1',
    });
    expect(profile.email).toBe('demo@example.com');
  });

  it('does not enter refresh loop when profile remains token_expired', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(419, {
          error: {
            code: 'token_expired',
            message: 'expired',
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          accessToken: createTokenWithExp(1_700_100_000),
          refreshToken: 'refresh_2',
          sessionId: 'session_2',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(419, {
          error: {
            code: 'token_expired',
            message: 'still expired',
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    await expect(api.getProfile()).rejects.toMatchObject({
      code: 'token_expired',
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({
      status: 'expired',
      userId: null,
      sessionId: null,
    });
  });

  it('returns ok when logging out without active session', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    const result = await api.logout();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('marks blocked status when backend returns banned error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(452, {
        error: {
          code: 'USER_BANNED',
          message: 'blocked',
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await expect(
      api.loginPassword({
        email: 'demo@example.com',
        password: 'pwd',
      })
    ).rejects.toMatchObject({
      code: 'user_banned',
    });
    await expect(api.getSessionSnapshot()).resolves.toMatchObject({
      status: 'blocked',
    });
  });
});
