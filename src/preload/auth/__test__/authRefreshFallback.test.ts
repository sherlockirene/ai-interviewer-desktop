// Tests refresh fallback and session cleanup behavior for preload auth flow.
import { afterEach, describe, expect, it, vi } from 'vitest';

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

describe('createAuthAPI refresh fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    'session_revoked',
    'refresh_reused',
  ] as const)(
    'clears local session when refresh token is %s',
    async (errorCode) => {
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
          jsonResponse(401, {
            error: {
              code: errorCode,
              message: errorCode,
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
        code: errorCode,
      });
      await expect(api.getSessionSnapshot()).resolves.toMatchObject({
        status: 'anonymous',
        userId: null,
      });
    }
  );

  it(
    'clears session when profile refresh fallback returns session_revoked',
    async () => {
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
          jsonResponse(401, {
            error: {
              code: 'session_revoked',
              message: 'revoked',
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
        code: 'session_revoked',
      });
      expect(fetchMock).toHaveBeenCalledTimes(3);
      await expect(api.getSessionSnapshot()).resolves.toMatchObject({
        status: 'anonymous',
        userId: null,
      });
    }
  );

  it(
    'deduplicates refresh when concurrent profile fallback calls expire',
    async () => {
      let resolveRefresh:
        | ((value: Response) => void)
        | undefined;
      const refreshResponse = new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
      const refreshedToken = createTokenWithExp(1_700_100_000);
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
          jsonResponse(419, {
            error: {
              code: 'token_expired',
              message: 'expired',
            },
          })
        )
        .mockImplementationOnce(async () => refreshResponse)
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
      });

      const first = api.getProfile();
      const second = api.getProfile();

      for (let index = 0; index < 5; index += 1) {
        if (resolveRefresh) {
          break;
        }
        await Promise.resolve();
      }
      expect(resolveRefresh).toBeDefined();
      resolveRefresh?.(
        jsonResponse(200, {
          accessToken: refreshedToken,
          refreshToken: 'refresh_2',
          sessionId: 'session_2',
        })
      );

      const [firstProfile, secondProfile] = await Promise.all([
        first,
        second,
      ]);

      expect(firstProfile.email).toBe('demo@example.com');
      expect(secondProfile.email).toBe('demo@example.com');
      expect(fetchMock).toHaveBeenCalledTimes(6);
      const refreshCalls = fetchMock.mock.calls.filter(
        (call) => call[0] === 'http://localhost:8787/auth/token'
      );
      expect(refreshCalls).toHaveLength(1);
    }
  );
});
