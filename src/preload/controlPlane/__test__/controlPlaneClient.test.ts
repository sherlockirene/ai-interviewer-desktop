import type { AppError } from 'shared/appError';
import { describe, expect, it, vi } from 'vitest';
import { createControlPlaneClient } from '../client/controlPlaneClient';

const createAuthStore = () => {
  let accessToken = 'expired-token';
  return {
    getTokenState: vi.fn(() => ({ accessToken })),
    getSnapshot: vi.fn(() => ({
      status: 'authenticated',
      deviceId: 'device-1',
    })),
    setAccessToken: (next: string) => {
      accessToken = next;
    },
  };
};

describe('createControlPlaneClient', () => {
  it('injects auth headers and calls the request once when token is valid', async () => {
    const authStore = createAuthStore();
    const request = vi.fn().mockResolvedValue({ ok: true });
    const refreshSessionOnce = vi.fn();
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    const result = await client.request({
      operationName: 'usage.reserve',
      execute: request,
    });

    expect(result).toEqual({ ok: true });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith({
      headers: {
        Authorization: 'Bearer expired-token',
        'x-device-id': 'device-1',
      },
      attempt: 1,
    });
    expect(refreshSessionOnce).not.toHaveBeenCalled();
  });

  it('refreshes and replays the same control-plane request once after token_expired', async () => {
    const authStore = createAuthStore();
    const request = vi
      .fn()
      .mockRejectedValueOnce({
        code: 'fatal',
        reason: 'token_expired',
      } satisfies AppError)
      .mockResolvedValueOnce({ ok: true });
    const refreshSessionOnce = vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    });
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    const result = await client.request({
      operationName: 'egress.authorize',
      execute: request,
    });

    expect(result).toEqual({ ok: true });
    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toEqual({
      headers: {
        Authorization: 'Bearer fresh-token',
        'x-device-id': 'device-1',
      },
      attempt: 2,
    });
  });

  it('does not replay forever when the replayed request is still unauthorized', async () => {
    const authStore = createAuthStore();
    const error = {
      code: 'fatal',
      reason: 'token_expired',
    } satisfies AppError;
    const request = vi.fn().mockRejectedValue(error);
    const refreshSessionOnce = vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    });
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    await expect(
      client.request({
        operationName: 'usage.reserve',
        execute: request,
      })
    ).rejects.toEqual(error);

    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('returns the refresh auth error and does not replay when refresh fails', async () => {
    const authStore = createAuthStore();
    const expiredError = {
      code: 'fatal',
      reason: 'token_expired',
    } satisfies AppError;
    const refreshError = {
      code: 'permission_denied',
      reason: 'auth_required',
    } satisfies AppError;
    const request = vi.fn().mockRejectedValueOnce(expiredError);
    const refreshSessionOnce = vi.fn().mockRejectedValueOnce(refreshError);
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    await expect(
      client.request({
        operationName: 'usage.reserve',
        execute: request,
      })
    ).rejects.toEqual(refreshError);

    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('shares one refresh promise across concurrent expired requests', async () => {
    const authStore = createAuthStore();
    const refreshSessionOnce = vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    });
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });
    const makeExpiredThenSuccess = () =>
      vi
        .fn()
        .mockRejectedValueOnce({
          code: 'fatal',
          reason: 'token_expired',
        } satisfies AppError)
        .mockResolvedValueOnce({ ok: true });

    const reserve = makeExpiredThenSuccess();
    const authorize = makeExpiredThenSuccess();

    await Promise.all([
      client.request({ operationName: 'usage.reserve', execute: reserve }),
      client.request({ operationName: 'egress.authorize', execute: authorize }),
    ]);

    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(2);
  });

  it('does not call the request when no access token exists', async () => {
    const authStore = {
      getTokenState: vi.fn(() => null),
      getSnapshot: vi.fn(() => ({ deviceId: null, status: 'anonymous' })),
    };
    const request = vi.fn();
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce: vi.fn(),
    });

    await expect(
      client.request({
        operationName: 'usage.reserve',
        execute: request,
      })
    ).rejects.toEqual({
      code: 'permission_denied',
      reason: 'auth_required',
    });
    expect(request).not.toHaveBeenCalled();
  });
});
