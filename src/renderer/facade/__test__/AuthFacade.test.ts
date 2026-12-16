// Unit tests for preload-backed auth facade behavior.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PreloadAuthFacade } from '../domain/AuthFacade';

type WindowWithAuth = Window & {
  App?: {
    auth?: {
      loginPassword?: (input: {
        email: string;
        password: string;
        deviceId?: string;
      }) => Promise<{
        status: 'authenticated';
        userId: string;
        sessionId: string;
        deviceId: string;
        accessTokenExpiresAt: number;
        lastAuthAt: number;
      }>;
      clearSession?: () => Promise<void>;
    };
  };
};

describe('PreloadAuthFacade', () => {
  const originalWindow = globalThis.window;
  const setWindow = (value: WindowWithAuth) => {
    vi.stubGlobal('window', value as unknown as Window);
  };

  beforeEach(() => {
    setWindow({} as WindowWithAuth);
  });

  afterEach(() => {
    vi.stubGlobal('window', originalWindow);
  });

  it('forwards login input to preload auth bridge', async () => {
    const loginPassword = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    setWindow({
      App: {
        auth: {
          loginPassword,
        },
      },
    } as unknown as WindowWithAuth);
    const facade = new PreloadAuthFacade();

    const snapshot = await facade.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    expect(loginPassword).toHaveBeenCalledWith({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    expect(snapshot.userId).toBe('user_1');
  });

  it('throws internal_error when bridge is unavailable', async () => {
    const facade = new PreloadAuthFacade();

    await expect(
      facade.loginPassword({
        email: 'demo@example.com',
        password: 'pwd',
      })
    ).rejects.toEqual({
      code: 'internal_error',
      message: 'Auth preload bridge is unavailable.',
    });
  });

  it('normalizes unknown errors to internal_error', async () => {
    setWindow({
      App: {
        auth: {
          loginPassword: vi
            .fn()
            .mockRejectedValue(new Error('bridge failed')),
        },
      },
    } as unknown as WindowWithAuth);
    const facade = new PreloadAuthFacade();

    await expect(
      facade.loginPassword({
        email: 'demo@example.com',
        password: 'pwd',
      })
    ).rejects.toEqual({
      code: 'internal_error',
      message: 'bridge failed',
    });
  });

  it('forwards clearSession to preload auth bridge', async () => {
    const clearSession = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        auth: {
          clearSession,
        },
      },
    } as unknown as WindowWithAuth);
    const facade = new PreloadAuthFacade();

    await facade.clearSession();

    expect(clearSession).toHaveBeenCalledOnce();
  });
});
