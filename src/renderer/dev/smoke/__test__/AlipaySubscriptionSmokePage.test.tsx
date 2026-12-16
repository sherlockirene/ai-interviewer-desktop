/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AlipaySubscriptionSnapshot } from 'shared/billing/alipaySubscription';
import { AlipaySubscriptionSmokePage } from '../pages/AlipaySubscriptionSmokePage';

const checkout = {
  checkoutId: 'checkout-1',
  subscriptionId: 'subscription-1',
  checkoutUrl: 'https://sandbox.example/checkout?token=private',
  planId: 'pro',
  amountCents: 26800,
  points: 26800,
  expiresAt: '2026-11-11T01:00:00.000Z',
};

const activeSubscription = {
  id: 'subscription-1',
  planId: 'pro',
  status: 'ACTIVE' as const,
  currentPeriodStart: '2026-11-11T00:00:00.000Z',
  currentPeriodEnd: '2026-12-11T00:00:00.000Z',
  cancelAtPeriodEnd: false,
  monthlyAmountCents: 26800,
};

const createAppBridge = (input?: {
  /** 中文：当前模拟的本地登录状态。 */
  status?: 'anonymous' | 'authenticated';
  /** 中文：当前模拟的有效订阅。 */
  subscription?: typeof activeSubscription | null;
  /** 中文：当前模拟的未决签约订单。 */
  pendingCheckout?: AlipaySubscriptionSnapshot['pendingCheckout'];
}) => {
  const auth = {
    getSessionSnapshot: vi.fn().mockResolvedValue({
      status: input?.status ?? 'anonymous',
      userId: input?.status === 'authenticated' ? 'user-1' : null,
    }),
    loginPassword: vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user-1',
    }),
  };
  const alipaySubscriptionTest = {
    getMine: vi.fn().mockResolvedValue({
      subscription: input?.subscription ?? null,
      pendingCheckout: input?.pendingCheckout ?? null,
    }),
    createCheckout: vi.fn().mockResolvedValue(checkout),
    cancelAtPeriodEnd: vi.fn().mockResolvedValue({
      subscriptionId: 'subscription-1',
      cancelAtPeriodEnd: true,
    }),
  };
  const external = { openExternal: vi.fn().mockResolvedValue(undefined) };

  Object.defineProperty(window, 'App', {
    configurable: true,
    value: { auth, alipaySubscriptionTest, external },
  });
  return { auth, alipaySubscriptionTest, external };
};

describe('AlipaySubscriptionSmokePage', () => {
  afterEach(() => {
    cleanup();
    delete (window as Partial<Window>).App;
  });

  it('logs in without saving credentials, creates a server-priced checkout, and opens it externally', async () => {
    const { auth, alipaySubscriptionTest, external } = createAppBridge();
    render(<AlipaySubscriptionSmokePage />);

    await screen.findByRole('heading', { name: '支付宝订阅沙箱验收' });
    fireEvent.change(screen.getByLabelText('邮箱'), {
      target: { value: 'tester@example.com' },
    });
    fireEvent.change(screen.getByLabelText('密码'), {
      target: { value: 'test-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: '登录本地账号' }));

    await waitFor(() => expect(auth.loginPassword).toHaveBeenCalledWith({
      email: 'tester@example.com',
      password: 'test-password',
      rememberSession: false,
    }));
    await screen.findByText('当前账号没有有效订阅');

    fireEvent.change(screen.getByLabelText('沙箱套餐'), {
      target: { value: 'pro' },
    });
    fireEvent.click(screen.getByRole('button', { name: '创建签约单' }));

    await waitFor(() =>
      expect(alipaySubscriptionTest.createCheckout).toHaveBeenCalledWith({
        planId: 'pro',
      })
    );
    expect(await screen.findByText(/¥268\.00/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: '打开支付宝沙箱签约页' })
    );
    expect(external.openExternal).toHaveBeenCalledWith(checkout.checkoutUrl);
  });

  it('requires explicit confirmation before scheduling period-end cancellation', async () => {
    const { alipaySubscriptionTest } = createAppBridge({
      status: 'authenticated',
      subscription: activeSubscription,
    });
    alipaySubscriptionTest.cancelAtPeriodEnd.mockImplementation(
      async subscriptionId => {
        alipaySubscriptionTest.getMine.mockResolvedValue({
          subscription: { ...activeSubscription, cancelAtPeriodEnd: true },
          pendingCheckout: null,
        });
        return { subscriptionId, cancelAtPeriodEnd: true };
      }
    );
    render(<AlipaySubscriptionSmokePage />);

    fireEvent.click(
      await screen.findByRole('button', { name: '预约周期末取消' })
    );
    expect(
      screen.getByText('当前周期内仍可使用；周期结束后停止续费。')
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '确认预约取消' }));

    await waitFor(() =>
      expect(alipaySubscriptionTest.cancelAtPeriodEnd).toHaveBeenCalledWith(
        'subscription-1'
      )
    );
    expect(await screen.findByText('本周期结束后取消')).toBeTruthy();
  });

  it('shows safe API errors without rendering checkout URLs', async () => {
    const { alipaySubscriptionTest } = createAppBridge({
      status: 'authenticated',
    });
    alipaySubscriptionTest.createCheckout.mockRejectedValueOnce(
      new Error('HTTP 409 · CONFLICT')
    );
    render(<AlipaySubscriptionSmokePage />);
    await screen.findByText('当前账号没有有效订阅');

    fireEvent.click(screen.getByRole('button', { name: '创建签约单' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'HTTP 409 · CONFLICT'
    );
    expect(screen.queryByText(checkout.checkoutUrl)).toBeNull();
  });

  it('shows a confirming checkout without inventing an expiry time', async () => {
    createAppBridge({
      status: 'authenticated',
      pendingCheckout: {
        id: 'checkout-creating',
        planId: 'pro',
        amountCents: 26800,
        points: 26800,
        status: 'CONFIRMING',
        expiresAt: null,
      },
    });
    render(<AlipaySubscriptionSmokePage />);

    expect(await screen.findByText(/等待支付宝确认/)).toBeTruthy();
    expect(screen.queryByText(/到期/)).toBeNull();
    expect(screen.queryByRole('button', { name: '打开支付宝沙箱签约页' })).toBeNull();
  });
});
