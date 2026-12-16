// 中文：验证一次性套餐购买的服务端状态同步与支付窗口调用。
// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PreloadAPI } from 'preload/api';
import type { PurchaseIntentSnapshot } from 'shared/billing/purchase';
import { usePlanPurchaseSettings } from '../usePlanPurchaseSettings';

const createSnapshot = (
  status: PurchaseIntentSnapshot['status'],
): PurchaseIntentSnapshot => ({
  id: 'intent-1',
  orderNo: 'order-1',
  status,
  points: 26800,
  createdAt: '2026-11-13T10:00:00.000Z',
  expiresAt: status === 'PENDING' ? '2026-11-13T10:10:00.000Z' : null,
  approvedAt: status === 'APPROVED' ? '2026-11-13T10:01:00.000Z' : null,
  expiredAt: null,
  paymentMethod: 'ALIPAY_WEB',
  amountCents: 26800,
  upgradeFromPlanId: null,
});

const setBillingAPI = (billing: PreloadAPI['billing']) => {
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: { billing },
  });
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as unknown as { App?: unknown }).App;
});

describe('usePlanPurchaseSettings', () => {
  it('加载服务端套餐和当前订单，购买待付订单后打开服务端付款表单', async () => {
    const billing = {
      listPlans: vi.fn().mockResolvedValue([
        {
          planId: 'pro',
          name: '进阶 Pro',
          priceLabel: '¥268',
          summary: '连续面试准备',
          features: ['更高额度'],
          points: 26800,
        },
      ]),
      createIntent: vi.fn().mockResolvedValue({
        orderNo: 'order-1',
        purchaseIntentId: 'intent-1',
        status: 'PENDING',
        createdAt: '2026-11-13T10:00:00.000Z',
        amountCents: 26800,
      }),
      getCurrentIntent: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(createSnapshot('PENDING')),
      openPaymentFormForOrder: vi.fn().mockResolvedValue(undefined),
    };
    setBillingAPI(billing as unknown as PreloadAPI['billing']);
    const onAccountRefresh = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      usePlanPurchaseSettings(true, onAccountRefresh),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.plans[0]?.planId).toBe('pro');
    expect(billing.getCurrentIntent).toHaveBeenCalledOnce();

    await act(async () => result.current.purchase('pro'));

    expect(billing.createIntent).toHaveBeenCalledWith({ planId: 'pro' });
    expect(billing.openPaymentFormForOrder).toHaveBeenCalledWith('order-1');
    expect(result.current.intent).toMatchObject({
      orderNo: 'order-1',
      status: 'PENDING',
      amountCents: 26800,
    });
    expect(onAccountRefresh).not.toHaveBeenCalled();
  });

  it('待付款状态聚焦刷新后只在服务端确认成功时刷新账户资料一次', async () => {
    const closePaymentWindow = vi.fn().mockResolvedValue(undefined);
    const billing = {
      listPlans: vi.fn().mockResolvedValue([]),
      createIntent: vi.fn(),
      getCurrentIntent: vi
        .fn()
        .mockResolvedValueOnce(createSnapshot('PENDING'))
        .mockResolvedValue(createSnapshot('APPROVED')),
      openPaymentFormForOrder: vi.fn(),
      closePaymentWindow,
    };
    setBillingAPI(billing as unknown as PreloadAPI['billing']);
    const onAccountRefresh = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      usePlanPurchaseSettings(true, onAccountRefresh),
    );

    await waitFor(() =>
      expect(result.current.intent?.status).toBe('PENDING'),
    );

    act(() => window.dispatchEvent(new Event('focus')));
    await waitFor(() =>
      expect(result.current.intent?.status).toBe('APPROVED'),
    );
    await waitFor(() =>
      expect(result.current.accountSyncStatus).toBe('synced'),
    );
    expect(onAccountRefresh).toHaveBeenCalledOnce();
    expect(closePaymentWindow).toHaveBeenCalledOnce();

    act(() => window.dispatchEvent(new Event('focus')));
    await new Promise(resolve => window.setTimeout(resolve, 0));
    expect(billing.getCurrentIntent).toHaveBeenCalledTimes(2);
    expect(onAccountRefresh).toHaveBeenCalledOnce();
  });

  it('账户资料刷新失败后，手动刷新可再次同步已确认订单', async () => {
    const billing = {
      listPlans: vi.fn().mockResolvedValue([]),
      createIntent: vi.fn(),
      getCurrentIntent: vi.fn().mockResolvedValue(createSnapshot('APPROVED')),
      openPaymentFormForOrder: vi.fn(),
      closePaymentWindow: vi.fn().mockResolvedValue(undefined),
    };
    setBillingAPI(billing as unknown as PreloadAPI['billing']);
    const onAccountRefresh = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('account_refresh_failed'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() =>
      usePlanPurchaseSettings(true, onAccountRefresh),
    );

    await waitFor(() =>
      expect(result.current.accountSyncStatus).toBe('failed'),
    );

    await act(async () => result.current.refresh());

    await waitFor(() =>
      expect(result.current.accountSyncStatus).toBe('synced'),
    );
    expect(onAccountRefresh).toHaveBeenCalledTimes(2);
  });

  it('匿名账户仍能读取公开套餐，但不查询个人订单', async () => {
    const billing = {
      listPlans: vi.fn().mockResolvedValue([]),
      createIntent: vi.fn(),
      getCurrentIntent: vi.fn(),
      openPaymentFormForOrder: vi.fn(),
    };
    setBillingAPI(billing as unknown as PreloadAPI['billing']);
    const { result } = renderHook(() =>
      usePlanPurchaseSettings(false),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(billing.listPlans).toHaveBeenCalledOnce();
    expect(billing.getCurrentIntent).not.toHaveBeenCalled();
  });
});
