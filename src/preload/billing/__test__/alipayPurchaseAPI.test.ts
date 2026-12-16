import { describe, expect, it, vi } from 'vitest';
import { createControlPlaneClient } from '../../controlPlane/client/controlPlaneClient';
import { createAlipayPurchaseAPI } from '../alipayPurchaseAPI';

const response = (status: number, payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const createControlPlane = (
  token = 'access-token',
  refreshSessionOnce = async () => undefined,
) =>
  createControlPlaneClient({
    authStore: {
      getTokenState: () => ({ accessToken: token }),
      getSnapshot: () => ({ deviceId: 'desktop-device' }),
    },
    refreshSessionOnce,
  });

describe('Alipay one-time purchase API', () => {
  it('读取公开套餐展示字段，不依赖订阅接口', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        plans: [
          {
            planId: 'pro',
            features: {
              displayName: '进阶 Pro',
              price: '¥268',
              summary: '适合长期准备',
              features: ['长期记忆'],
              purchaseOptions: [{ points: 26800 }],
            },
          },
        ],
      }),
    );
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
      openPaymentForm: vi.fn(),
      closePaymentWindow: vi.fn(),
    });

    await expect(api.listPlans()).resolves.toEqual([
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '适合长期准备',
        features: ['长期记忆'],
        points: 26800,
      },
    ]);
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/plans',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('只把目标套餐交给服务器决定价格与升档差额', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        ok: true,
        orderNo: 'order-123',
        purchaseIntentId: 'intent-123',
        status: 'PENDING',
        createdAt: '2026-11-13T10:00:00.000Z',
        amountCents: 16900,
      }),
    );
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
      openPaymentForm: vi.fn(),
      closePaymentWindow: vi.fn(),
    });

    await expect(api.createIntent({ planId: 'max' })).resolves.toMatchObject({
      orderNo: 'order-123',
      amountCents: 16900,
      status: 'PENDING',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/purchase/intents/me',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ planId: 'max' }),
        headers: expect.objectContaining({
          Authorization: 'Bearer access-token',
          'x-device-id': 'desktop-device',
        }),
      }),
    );
  });

  it('从服务端读取当前订单的终态和过期信息', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(200, {
        data: {
          id: 'intent-123',
          orderNo: 'order-123',
          status: 'APPROVED',
          points: 26800,
          createdAt: '2026-11-13T10:00:00.000Z',
          expiresAt: null,
          approvedAt: '2026-11-13T10:01:00.000Z',
          expiredAt: null,
          paymentMethod: 'ALIPAY_WEB',
          amountCents: 26800,
          upgradeFromPlanId: null,
        },
      }),
    );
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
      openPaymentForm: vi.fn(),
      closePaymentWindow: vi.fn(),
    });

    await expect(api.getCurrentIntent()).resolves.toMatchObject({
      orderNo: 'order-123',
      status: 'APPROVED',
      amountCents: 26800,
      approvedAt: '2026-11-13T10:01:00.000Z',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/purchase/intents/me',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('401 响应体不是 JSON 时仍通过认证控制面刷新并重试', async () => {
    const refreshSessionOnce = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(
        response(200, {
          ok: true,
          orderNo: 'order-123',
          purchaseIntentId: 'intent-123',
          status: 'PENDING',
          createdAt: '2026-11-13T10:00:00.000Z',
          amountCents: 9900,
        }),
      );
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane('access-token', refreshSessionOnce),
      fetcher,
      openPaymentForm: vi.fn(),
      closePaymentWindow: vi.fn(),
    });

    await expect(api.createIntent({ planId: 'free' })).resolves.toMatchObject({
      orderNo: 'order-123',
      status: 'PENDING',
    });

    expect(refreshSessionOnce).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('拿到服务端付款表单后交给独立支付窗口打开', async () => {
    const openPaymentForm = vi.fn().mockResolvedValue(undefined);
    const html = '<form action="https://openapi.alipay.com/gateway.do"></form>';
    const fetcher = vi.fn().mockResolvedValue(
      response(200, { ok: true, formHtml: html }),
    );
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
      openPaymentForm,
      closePaymentWindow: vi.fn(),
    });

    await api.openPaymentFormForOrder('order-123');

    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.test/alipay/payment-url',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ orderNo: 'order-123' }),
      }),
    );
    expect(openPaymentForm).toHaveBeenCalledWith(html);
  });

  it('服务端付款表单为空或格式错误时不打开窗口', async () => {
    const openPaymentForm = vi.fn();
    const fetcher = vi.fn().mockResolvedValue(
      response(200, { ok: true, formHtml: '<script>alert(1)</script>' }),
    );
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      fetcher,
      openPaymentForm,
      closePaymentWindow: vi.fn(),
    });

    await expect(api.openPaymentFormForOrder('order-123')).rejects.toThrow();
    expect(openPaymentForm).not.toHaveBeenCalled();
  });

  it('将服务端付款成功后的关闭请求交给主进程收银台通道', async () => {
    const closePaymentWindow = vi.fn().mockResolvedValue(undefined);
    const api = createAlipayPurchaseAPI({
      baseUrl: 'https://api.example.test',
      controlPlane: createControlPlane(),
      openPaymentForm: vi.fn(),
      closePaymentWindow,
    });

    await api.closePaymentWindow();

    expect(closePaymentWindow).toHaveBeenCalledOnce();
  });
});
