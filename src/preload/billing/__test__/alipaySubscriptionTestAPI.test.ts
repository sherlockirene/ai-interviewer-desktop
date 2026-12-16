/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import { describe, expect, it, vi } from 'vitest';

import { createControlPlaneClient } from '../../controlPlane/client/controlPlaneClient';
import {
  createAlipaySubscriptionTestAPI,
  isAlipaySubscriptionTestEnabled,
  isLoopbackApiBaseUrl,
} from '../alipaySubscriptionTestAPI';

const createResponse = (status: number, payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('Alipay subscription dev-test API', () => {
  it('only enables against a loopback API origin', () => {
    expect(isLoopbackApiBaseUrl('http://localhost:8787')).toBe(true);
    expect(isLoopbackApiBaseUrl('http://127.0.0.1:8787')).toBe(true);
    expect(isLoopbackApiBaseUrl('https://api.example.com')).toBe(false);
    expect(isLoopbackApiBaseUrl('http://192.168.254.201:8787')).toBe(false);
  });

  it('requires both a development build and the dev-test flag', () => {
    expect(
      isAlipaySubscriptionTestEnabled({
        isDevelopment: true,
        devOnlyTestEnabled: true,
        apiBaseUrl: 'http://localhost:8787',
      })
    ).toBe(true);
    expect(
      isAlipaySubscriptionTestEnabled({
        isDevelopment: false,
        devOnlyTestEnabled: true,
        apiBaseUrl: 'http://localhost:8787',
      })
    ).toBe(false);
    expect(
      isAlipaySubscriptionTestEnabled({
        isDevelopment: true,
        devOnlyTestEnabled: false,
        apiBaseUrl: 'http://localhost:8787',
      })
    ).toBe(false);
    expect(
      isAlipaySubscriptionTestEnabled({
        isDevelopment: true,
        devOnlyTestEnabled: true,
        apiBaseUrl: 'https://api.simpleloop.cn',
      })
    ).toBe(false);
  });

  it('loads the current subscription through the authenticated control plane', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      createResponse(200, {
        data: {
          subscription: {
            id: 'subscription-1',
            planId: 'pro',
            status: 'ACTIVE',
            currentPeriodStart: '2026-11-11T00:00:00.000Z',
            currentPeriodEnd: '2026-12-11T00:00:00.000Z',
            cancelAtPeriodEnd: false,
            monthlyAmountCents: 26800,
          },
          pendingCheckout: null,
        },
      })
    );
    const controlPlane = createControlPlaneClient({
      authStore: {
        getTokenState: () => ({ accessToken: 'access-token' }),
        getSnapshot: () => ({ deviceId: 'device-1' }),
      },
      refreshSessionOnce: vi.fn(),
    });
    const api = createAlipaySubscriptionTestAPI({
      baseUrl: 'http://localhost:8787',
      controlPlane,
      fetcher,
    });

    await expect(api.getMine()).resolves.toMatchObject({
      subscription: { planId: 'pro', monthlyAmountCents: 26800 },
      pendingCheckout: null,
    });
    expect(fetcher).toHaveBeenCalledWith(
      'http://localhost:8787/alipay/subscriptions/me',
      expect.objectContaining({
        method: 'GET',
        headers: {
          Authorization: 'Bearer access-token',
          'x-device-id': 'device-1',
        },
      })
    );
  });

  it('sends only the server-owned plan ID when creating a checkout', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      createResponse(200, {
        data: {
          checkoutId: 'checkout-1',
          subscriptionId: 'subscription-1',
          checkoutUrl: 'https://sandbox.example/checkout',
          planId: 'pro',
          amountCents: 26800,
          points: 26800,
          expiresAt: '2026-11-11T01:00:00.000Z',
        },
      })
    );
    const api = createAlipaySubscriptionTestAPI({
      baseUrl: 'http://127.0.0.1:8787',
      controlPlane: createControlPlaneClient({
        authStore: {
          getTokenState: () => ({ accessToken: 'access-token' }),
          getSnapshot: () => ({ deviceId: null }),
        },
        refreshSessionOnce: vi.fn(),
      }),
      fetcher,
    });

    await expect(api.createCheckout({ planId: 'pro' })).resolves.toMatchObject({
      amountCents: 26800,
      planId: 'pro',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'http://127.0.0.1:8787/alipay/subscriptions',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ planId: 'pro' }),
      })
    );
  });

  // 仅模拟会话刷新，不依赖商户资质或真实支付。
  it('retries a request once after refreshing an expired session', async () => {
    let accessToken = 'expired-token';
    const refreshSessionOnce = vi.fn(async () => {
      accessToken = 'fresh-token';
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(createResponse(401, { error: { code: 'UNAUTHORIZED' } }))
      .mockResolvedValueOnce(createResponse(200, { data: { subscription: null, pendingCheckout: null } }));
    const api = createAlipaySubscriptionTestAPI({
      baseUrl: 'http://localhost:8787',
      controlPlane: createControlPlaneClient({
        authStore: {
          getTokenState: () => ({ accessToken }),
          getSnapshot: () => ({ deviceId: null }),
        },
        refreshSessionOnce,
      }),
      fetcher,
    });

    await expect(api.getMine()).resolves.toEqual({
      subscription: null,
      pendingCheckout: null,
      pendingUpgrade: null,
    });
    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  // 仅模拟会话刷新，不依赖商户资质或真实支付。
  it('refreshes and retries when the API reports an expired token with HTTP 419', async () => {
    let accessToken = 'expired-token';
    const refreshSessionOnce = vi.fn(async () => {
      accessToken = 'fresh-token';
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(createResponse(419, { error: { code: 'token_expired' } }))
      .mockResolvedValueOnce(createResponse(200, { data: { subscription: null, pendingCheckout: null } }));
    const api = createAlipaySubscriptionTestAPI({
      baseUrl: 'http://localhost:8787',
      controlPlane: createControlPlaneClient({
        authStore: {
          getTokenState: () => ({ accessToken }),
          getSnapshot: () => ({ deviceId: null }),
        },
        refreshSessionOnce,
      }),
      fetcher,
    });

    await expect(api.getMine()).resolves.toEqual({
      subscription: null,
      pendingCheckout: null,
      pendingUpgrade: null,
    });
    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({
      headers: { Authorization: 'Bearer fresh-token' },
    });
  });

  it('schedules cancellation for the selected subscription record', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      createResponse(200, {
        data: { subscriptionId: 'subscription-1', cancelAtPeriodEnd: true },
      })
    );
    const api = createAlipaySubscriptionTestAPI({
      baseUrl: 'http://localhost:8787',
      controlPlane: createControlPlaneClient({
        authStore: {
          getTokenState: () => ({ accessToken: 'access-token' }),
          getSnapshot: () => ({ deviceId: null }),
        },
        refreshSessionOnce: vi.fn(),
      }),
      fetcher,
    });

    await expect(api.cancelAtPeriodEnd('subscription-1')).resolves.toEqual({
      subscriptionId: 'subscription-1',
      cancelAtPeriodEnd: true,
    });
    expect(fetcher).toHaveBeenCalledWith(
      'http://localhost:8787/alipay/subscriptions/subscription-1/cancel',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
