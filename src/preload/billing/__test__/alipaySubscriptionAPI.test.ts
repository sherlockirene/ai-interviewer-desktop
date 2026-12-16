/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import { describe, expect, it, vi } from 'vitest';
import { createControlPlaneClient } from '../../controlPlane/client/controlPlaneClient';
import { createAlipaySubscriptionAPI } from '../alipaySubscriptionAPI';

const response = (status: number, payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const createControlPlane = (token = 'access-token') =>
  createControlPlaneClient({
    authStore: {
      getTokenState: () => ({ accessToken: token }),
      getSnapshot: () => ({ deviceId: 'desktop-device' }),
    },
    refreshSessionOnce: async () => undefined,
  });

describe('Alipay subscription production API', () => {
  it('恢复服务端保存的签约入口，同时拒绝不安全的地址', async () => {
    const pendingCheckout = {
      id: 'checkout-1',
      planId: 'pro',
      amountCents: 26800,
      points: 26800,
      expiresAt: '2099-12-01T00:00:00.000Z',
      checkoutUrl: 'https://open.alipay.com/checkout/1',
      sandboxImportSchema: 'alipays://platformapi/startApp?biz_content=sandbox',
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        response(200, { data: { subscription: null, pendingCheckout } }),
      )
      .mockResolvedValueOnce(
        response(200, {
          data: {
            subscription: null,
            pendingCheckout: {
              ...pendingCheckout,
              checkoutUrl: 'http://example.com',
            },
          },
        }),
      );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });
    await expect(api.getMine()).resolves.toMatchObject({ pendingCheckout });
    await expect(api.getMine()).rejects.toMatchObject({
      message: 'invalid_checkout_url',
    });
  });

  it('用户显式刷新订阅状态时请求服务端立即查支付宝', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, { data: { subscription: null, pendingCheckout: null } }),
    );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await api.getMine(true);

    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/alipay/subscriptions/me?forceProviderRefresh=true',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('服务端状态不确定时丢弃旧签约入口并接受未知到期时间', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        data: {
          subscription: null,
          pendingCheckout: {
            id: 'checkout-1',
            planId: 'pro',
            amountCents: 26800,
            points: 26800,
            status: 'CONFIRMING',
            checkoutUrl: 'https://open.alipay.com/stale-checkout',
            sandboxImportSchema: 'alipays://stale-schema',
            expiresAt: null,
          },
        },
      }),
    );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await expect(api.getMine()).resolves.toMatchObject({
      pendingCheckout: {
        status: 'CONFIRMING',
        checkoutUrl: null,
        sandboxImportSchema: null,
        expiresAt: null,
      },
    });
  });

  it('解析服务端标记为确认中的待升级记录并丢弃已到期支付入口', async () => {
    const pendingUpgrade = {
      id: 'upgrade-confirming',
      subscriptionId: 'subscription-1',
      status: 'CONFIRMING',
      targetPlanId: 'max',
      amountCents: 73000,
      pointsToGrant: 73000,
      monthlyAmountCents: 99800,
      checkoutUrl: null,
      sandboxImportSchema: null,
      expiresAt: '2026-11-12T00:00:00.000Z',
    };
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        data: { subscription: null, pendingCheckout: null, pendingUpgrade },
      }),
    );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await expect(api.getMine()).resolves.toMatchObject({ pendingUpgrade });
  });

  it('loads only public display fields from the server plan catalog', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        plans: [
          {
            planId: 'pro',
            features: {
              displayName: '进阶 Pro',
              price: '¥268',
              summary: '连续多轮面试准备',
              features: ['长期记忆', '4 路并发'],
              purchaseOptions: [{ points: 26800 }],
            },
          },
        ],
      }),
    );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await expect(api.listPlans()).resolves.toEqual([
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '连续多轮面试准备',
        features: ['长期记忆', '4 路并发'],
        points: 26800,
      },
    ]);
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/plans',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('sends only the plan ID and uses the server checkout price', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        data: {
          checkoutId: 'checkout-1',
          subscriptionId: 'subscription-1',
          checkoutUrl: 'https://open.alipay.com/checkout/1',
          sandboxImportSchema: 'alipays://platformapi/startApp?biz_content=sandbox',
          planId: 'pro',
          amountCents: 26800,
          points: 26800,
          expiresAt: '2026-12-01T00:00:00.000Z',
        },
      }),
    );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await expect(api.createCheckout({ planId: 'pro' })).resolves.toMatchObject({
      amountCents: 26800,
      points: 26800,
      checkoutUrl: 'https://open.alipay.com/checkout/1',
      sandboxImportSchema: 'alipays://platformapi/startApp?biz_content=sandbox',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/alipay/subscriptions',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ planId: 'pro' }),
      }),
    );
  });

  it('creates a server-priced upgrade for the current subscription and parses its preview', async () => {
    const upgrade = {
      upgradeId: 'upgrade-1',
      subscriptionId: 'subscription-1',
      targetPlanId: 'max',
      amountCents: 16900,
      pointsToGrant: 16900,
      monthlyAmountCents: 99800,
      checkoutUrl: 'https://open.alipay.com/checkout/upgrade-1',
      sandboxImportSchema: null,
      expiresAt: '2026-12-01T00:00:00.000Z',
    };
    const fetcher = vi.fn().mockResolvedValue(response(200, { data: upgrade }));
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await expect(
      api.createUpgrade({ subscriptionId: 'subscription-1', planId: 'max' }),
    ).resolves.toEqual(upgrade);
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/alipay/subscriptions/subscription-1/upgrade',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ planId: 'max' }),
      }),
    );
  });

  it('rejects an unsafe sandbox workbench import schema', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        data: {
          checkoutId: 'checkout-1',
          subscriptionId: 'subscription-1',
          checkoutUrl: 'https://open.alipay.com/checkout/1',
          sandboxImportSchema: 'javascript:alert(1)',
          planId: 'pro',
          amountCents: 26800,
          points: 26800,
          expiresAt: '2026-12-01T00:00:00.000Z',
        },
      }),
    );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
    });

    await expect(api.createCheckout({ planId: 'pro' })).rejects.toMatchObject({
      message: 'invalid_sandbox_import_schema',
    });
  });

  it('refreshes expired authentication and schedules period-end cancellation', async () => {
    let token = 'expired-token';
    const refresh = vi.fn(async () => {
      token = 'fresh-token';
    });
    const controlPlane = createControlPlaneClient({
      authStore: {
        getTokenState: () => ({ accessToken: token }),
        getSnapshot: () => ({ deviceId: 'desktop-device' }),
      },
      refreshSessionOnce: refresh,
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        response(419, { error: { code: 'token_expired' } }),
      )
      .mockResolvedValueOnce(
        response(200, {
          data: { subscriptionId: 'subscription-1', cancelAtPeriodEnd: true },
        }),
      );
    const api = createAlipaySubscriptionAPI({
      baseUrl: 'https://api.example.test',
      controlPlane,
      fetcher,
    });

    await expect(api.cancelAtPeriodEnd('subscription-1')).resolves.toEqual({
      subscriptionId: 'subscription-1',
      cancelAtPeriodEnd: true,
    });
    expect(refresh).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({
      headers: expect.objectContaining({ Authorization: 'Bearer fresh-token' }),
    });
  });
});
