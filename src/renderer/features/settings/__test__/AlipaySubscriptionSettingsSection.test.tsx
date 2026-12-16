/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { PreloadAPI } from 'preload/api';
import { AlipaySubscriptionSettingsSection } from '../ui/AlipaySubscriptionSettingsSection';
import { ALIPAY_SUBSCRIPTION_SETTINGS_TEXT as TEXT } from '../ui/SettingsPage/text/alipaySubscriptionSettingsText';

const activeSnapshot = {
  subscription: {
    id: 'subscription-1',
    planId: 'pro',
    status: 'ACTIVE' as const,
    currentPeriodStart: '2026-11-12T00:00:00.000Z',
    currentPeriodEnd: '2026-12-12T00:00:00.000Z',
    cancelAtPeriodEnd: false,
    monthlyAmountCents: 26800,
  },
  pendingCheckout: null,
};

const bridge = vi.hoisted(() => ({
  current: null as unknown as PreloadAPI['alipaySubscription'],
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as unknown as { App?: unknown }).App;
});

it('保留套餐与当前订阅概览，取消入口只在续费详情中出现', async () => {
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '适合连续多轮面试准备',
        features: ['长期记忆', '4 路并发'],
        points: 26800,
      },
    ]),
    getMine: vi
      .fn()
      .mockResolvedValueOnce(activeSnapshot)
      .mockResolvedValueOnce({
        ...activeSnapshot,
        subscription: {
          ...activeSnapshot.subscription,
          cancelAtPeriodEnd: true,
        },
      }),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn().mockResolvedValue({
      subscriptionId: 'subscription-1',
      cancelAtPeriodEnd: true,
    }),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);

  expect(await screen.findByText(TEXT.renewalEnabled)).toBeDefined();
  expect(screen.getAllByText('进阶 Pro')).toHaveLength(2);
  expect(screen.queryByRole('button', { name: TEXT.closeRenewal })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: TEXT.manageRenewal }));
  expect(
    await screen.findByRole('region', { name: TEXT.renewalDetails }),
  ).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: TEXT.closeRenewal }));
  expect(
    await screen.findByRole('dialog', { name: TEXT.cancelTitle }),
  ).toBeDefined();
  fireEvent.click(
    screen.getByRole('button', { name: TEXT.confirmCancellation }),
  );

  await waitFor(() => {
    expect(bridge.current.cancelAtPeriodEnd).toHaveBeenCalledWith(
      'subscription-1',
    );
    expect(bridge.current.getMine).toHaveBeenCalledTimes(2);
  });
  expect(await screen.findByText(TEXT.renewalDisabled)).toBeDefined();
});

it('生产签约从服务端套餐目录创建并打开服务端返回的地址', async () => {
  const checkout = {
    checkoutId: 'checkout-1',
    subscriptionId: 'pending-subscription-1',
    checkoutUrl: 'https://alipay.example.invalid/checkout/one-time-token',
    sandboxImportSchema: null,
    planId: 'pro',
    amountCents: 26800,
    points: 26800,
    expiresAt: '2026-11-12T12:00:00.000Z',
  };
  const openExternal = vi.fn().mockResolvedValue(undefined);
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '适合连续多轮面试准备',
        features: ['长期记忆'],
        points: 26800,
      },
    ]),
    getMine: vi.fn().mockResolvedValue({
      subscription: null,
      pendingCheckout: null,
    }),
    createCheckout: vi.fn().mockResolvedValue(checkout),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);
  fireEvent.click(await screen.findByRole('button', { name: TEXT.choosePlan }));

  await waitFor(() => {
    expect(bridge.current.createCheckout).toHaveBeenCalledWith({
      planId: 'pro',
    });
    expect(openExternal).toHaveBeenCalledWith(checkout.checkoutUrl);
  });
  expect(await screen.findByText(TEXT.pendingCheckout)).toBeDefined();
  expect(screen.queryByRole('button', { name: TEXT.copySandboxWorkbenchImport })).toBeNull();
});

it('当前订阅只开放升档，并先展示服务端确认的差额与权益再打开支付宝', async () => {
  const upgrade = {
    upgradeId: 'upgrade-1',
    subscriptionId: 'subscription-1',
    targetPlanId: 'max',
    amountCents: 16900,
    pointsToGrant: 16900,
    monthlyAmountCents: 99800,
    checkoutUrl: 'https://alipay.example.invalid/upgrade/confirm',
    sandboxImportSchema: null,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };
  const openExternal = vi.fn().mockResolvedValue(undefined);
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '当前方案',
        features: ['连续多轮面试准备'],
        points: 26800,
      },
      {
        planId: 'max',
        name: '高级 Max',
        priceLabel: '¥998',
        summary: '更高额度',
        features: ['更高并发'],
        points: 99800,
      },
    ]),
    getMine: vi.fn().mockResolvedValue({
      ...activeSnapshot,
      pendingUpgrade: null,
    }),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn().mockResolvedValue(upgrade),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);
  const maxPlan = await screen.findByRole('article', { name: '高级 Max' });
  fireEvent.click(within(maxPlan).getByRole('button', { name: TEXT.upgradePlan }));

  await waitFor(() => {
    expect(bridge.current.createUpgrade).toHaveBeenCalledWith({
      subscriptionId: 'subscription-1',
      planId: 'max',
    });
  });
  const confirmation = await screen.findByRole('dialog', {
    name: TEXT.upgradeConfirmTitle,
  });
  expect(within(confirmation).getByText('¥169')).toBeDefined();
  expect(
    within(confirmation).getByText(`16,900 ${TEXT.pointsUnit}`),
  ).toBeDefined();
  expect(
    within(confirmation).getByText(`¥998 ${TEXT.billingPeriod}`),
  ).toBeDefined();
  expect(within(confirmation).getByText(TEXT.upgradeKeepsRenewalDate)).toBeDefined();
  expect(openExternal).not.toHaveBeenCalled();

  fireEvent.click(
    within(confirmation).getByRole('button', { name: TEXT.confirmUpgrade }),
  );
  await waitFor(() =>
    expect(openExternal).toHaveBeenCalledWith(upgrade.checkoutUrl),
  );
  expect(screen.getAllByText('进阶 Pro').length).toBeGreaterThan(0);
  expect(screen.getAllByText(TEXT.upgradeAwaitingConfirmation).length).toBeGreaterThan(0);
});

it('升档支付入口过期后不再显示重开入口，并提示刷新服务端状态', async () => {
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi.fn().mockResolvedValue({
      ...activeSnapshot,
      pendingUpgrade: {
        id: 'upgrade-expired',
        subscriptionId: 'subscription-1',
        status: 'CONFIRMING',
        targetPlanId: 'max',
        amountCents: 16900,
        pointsToGrant: 16900,
        monthlyAmountCents: 99800,
        checkoutUrl: 'https://alipay.example.invalid/expired',
        sandboxImportSchema: null,
        expiresAt: '2099-01-01T00:00:00.000Z',
      },
    }),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);

  const pending = await screen.findByTestId('pending-upgrade');
  expect(within(pending).getByText(TEXT.upgradeLinkExpired)).toBeDefined();
  expect(within(pending).getByText(TEXT.upgradeExpiredHelp)).toBeDefined();
  expect(within(pending).queryByRole('button', { name: TEXT.openUpgradeAgain })).toBeNull();
  expect(within(pending).queryByRole('button', { name: TEXT.reviewUpgrade })).toBeNull();
  expect(within(pending).getByRole('button', { name: TEXT.refresh })).toBeDefined();
});

it('原订阅已失效但升档付款结果未确认时，说明原因并阻止新订单', async () => {
  const createCheckout = vi.fn();
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([
      {
        planId: 'free',
        name: '基础版',
        priceLabel: '免费',
        summary: '基础能力',
        features: [],
        points: 0,
      },
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '进阶能力',
        features: [],
        points: 26800,
      },
    ]),
    getMine: vi.fn().mockResolvedValue({
      subscription: null,
      pendingCheckout: null,
      pendingUpgrade: {
        id: 'upgrade-confirming',
        subscriptionId: 'subscription-expired',
        status: 'CONFIRMING',
        targetPlanId: 'max',
        amountCents: 73000,
        pointsToGrant: 73000,
        monthlyAmountCents: 99800,
        checkoutUrl: null,
        sandboxImportSchema: null,
        expiresAt: '2000-01-01T00:00:00.000Z',
      },
    }),
    createCheckout,
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);

  const pending = await screen.findByTestId('pending-upgrade');
  expect(within(pending).getByText(TEXT.upgradeExpiredHelp)).toBeDefined();
  const freePlan = await screen.findByRole('article', { name: '基础版' });
  const proPlan = await screen.findByRole('article', { name: '进阶 Pro' });
  expect(
    within(freePlan).getByRole('button', { name: TEXT.choosePlan }),
  ).toHaveProperty('disabled', true);
  expect(
    within(proPlan).getByRole('button', { name: TEXT.choosePlan }),
  ).toHaveProperty('disabled', true);
  expect(createCheckout).not.toHaveBeenCalled();
});

it('本机时钟显示已过期但服务端仍为待付款时，不擅自改判为确认中', async () => {
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi.fn().mockResolvedValue({
      ...activeSnapshot,
      pendingUpgrade: {
        id: 'upgrade-provider-pending',
        subscriptionId: 'subscription-1',
        status: 'PENDING',
        targetPlanId: 'max',
        amountCents: 73000,
        pointsToGrant: 73000,
        monthlyAmountCents: 99800,
        checkoutUrl: 'https://alipay.example.invalid/pending-upgrade',
        sandboxImportSchema: null,
        expiresAt: '2000-01-01T00:00:00.000Z',
      },
    }),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);

  const pending = await screen.findByTestId('pending-upgrade');
  expect(
    within(pending).getByText(TEXT.upgradeAwaitingConfirmation),
  ).toBeDefined();
  expect(
    within(pending).getByRole('button', { name: TEXT.openUpgradeAgain }),
  ).toBeDefined();
});

it('沙箱签约停留在应用中并提供工作台导入和打开入口', async () => {
  const checkout = {
    checkoutId: 'checkout-sandbox-1',
    subscriptionId: 'pending-sandbox-subscription-1',
    checkoutUrl: 'https://u.alipay.cn/browser-entry',
    sandboxImportSchema:
      'alipays://platformapi/startApp?biz_content=sandbox-import',
    planId: 'pro',
    amountCents: 26800,
    points: 26800,
    expiresAt: '2026-11-12T12:00:00.000Z',
  };
  const openExternal = vi.fn().mockResolvedValue(undefined);
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([
      {
        planId: 'pro',
        name: '进阶 Pro',
        priceLabel: '¥268',
        summary: '适合连续多轮面试准备',
        features: ['长期记忆'],
        points: 26800,
      },
    ]),
    getMine: vi.fn().mockResolvedValue({ subscription: null, pendingCheckout: null }),
    createCheckout: vi.fn().mockResolvedValue(checkout),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);
  fireEvent.click(await screen.findByRole('button', { name: TEXT.choosePlan }));

  expect(
    await screen.findByText(TEXT.sandboxCheckoutRequiresWorkbench),
  ).toBeDefined();
  await waitFor(() => {
    expect(bridge.current.createCheckout).toHaveBeenCalledWith({ planId: 'pro' });
  });
  expect(openExternal).not.toHaveBeenCalled();

  fireEvent.click(
    await screen.findByRole('button', { name: TEXT.copySandboxWorkbenchImport }),
  );
  await waitFor(() => {
    expect(writeText).toHaveBeenCalledWith(checkout.sandboxImportSchema);
  });
  fireEvent.click(
    await screen.findByRole('button', { name: TEXT.openSandboxWorkbench }),
  );
  await waitFor(() => {
    expect(openExternal).toHaveBeenCalledWith(
      'https://b.alipay.com/page/checkout-management/subscription-test/sandbox',
    );
  });
  expect(await screen.findByText(TEXT.sandboxWorkbenchImportCopied)).toBeDefined();
});

it('重新进入账户页后仍能打开待签约地址', async () => {
  const checkoutUrl = 'https://alipay.example.invalid/checkout/resume';
  const openExternal = vi.fn().mockResolvedValue(undefined);
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi.fn().mockResolvedValue({
      subscription: null,
      pendingCheckout: {
        id: 'checkout-1',
        planId: 'pro',
        amountCents: 26800,
        points: 26800,
        status: 'PENDING',
        expiresAt: '2099-11-12T12:00:00.000Z',
        checkoutUrl,
      },
    }),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal },
    },
  });
  render(<AlipaySubscriptionSettingsSection isAuthenticated />);
  fireEvent.click(
    await screen.findByRole('button', { name: TEXT.openCheckoutAgain }),
  );
  await waitFor(() => expect(openExternal).toHaveBeenCalledWith(checkoutUrl));
});

it('支付宝状态尚未确定时隐藏过期签约链接并提示确认中', async () => {
  const confirmingSnapshot = {
    subscription: null,
    pendingUpgrade: null,
    pendingCheckout: {
      id: 'checkout-1',
      planId: 'pro',
      amountCents: 26800,
      points: 26800,
      expiresAt: '2026-11-12T12:00:00.000Z',
      checkoutUrl: null,
      status: 'CONFIRMING' as const,
    },
  };
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi.fn()
      .mockResolvedValueOnce(confirmingSnapshot)
      .mockResolvedValueOnce({
        subscription: null,
        pendingUpgrade: null,
        pendingCheckout: null,
      }),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });

  render(<AlipaySubscriptionSettingsSection isAuthenticated />);

  const confirmingMessage = await screen.findByText(
    TEXT.pendingCheckoutConfirming,
  );
  expect(screen.queryByRole('button', { name: TEXT.openCheckoutAgain })).toBeNull();
  fireEvent.click(
    within(confirmingMessage.closest('output') as HTMLElement).getByRole(
      'button',
      { name: TEXT.refresh },
    ),
  );
  await waitFor(() => {
    expect(bridge.current.getMine).toHaveBeenNthCalledWith(2, true);
    expect(screen.queryByText(TEXT.pendingCheckoutConfirming)).toBeNull();
  });
});

it('从收银台返回应用时重新查询订阅状态', async () => {
  const listen = vi.spyOn(window, 'addEventListener');
  const refreshAccount = vi.fn().mockResolvedValue(undefined);
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi
      .fn()
      .mockResolvedValueOnce({
        subscription: null,
        pendingCheckout: {
          id: 'checkout-1',
          planId: 'pro',
          amountCents: 26800,
          points: 26800,
          status: 'PENDING',
          expiresAt: '2099-11-12T12:00:00.000Z',
          checkoutUrl: 'https://alipay.example.invalid/resume',
        },
      })
      .mockResolvedValue(activeSnapshot),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });
  render(
    <AlipaySubscriptionSettingsSection
      isAuthenticated
      onSubscriptionActivated={refreshAccount}
    />,
  );
  await screen.findByText(TEXT.pendingCheckout);
  // 待签约文案可能先于被动 effect 提交。等监听器就绪，再模拟一次真实的窗口聚焦。
  await waitFor(() =>
    expect(listen).toHaveBeenCalledWith('focus', expect.any(Function)),
  );
  expect(bridge.current.getMine).toHaveBeenCalledTimes(1);
  fireEvent.focus(window);
  expect(bridge.current.getMine).toHaveBeenCalledTimes(2);
  expect(await screen.findByText(TEXT.renewalEnabled)).toBeDefined();
  await waitFor(() => expect(refreshAccount).toHaveBeenCalledTimes(1));
});

it('用户离开后再次进入时订阅已生效，会同步账户余额', async () => {
  const refreshAccount = vi.fn().mockResolvedValue(undefined);
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi.fn().mockResolvedValue(activeSnapshot),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });
  render(
    <AlipaySubscriptionSettingsSection
      isAuthenticated
      onSubscriptionActivated={refreshAccount}
    />,
  );
  await screen.findByText(TEXT.renewalEnabled);
  await waitFor(() => expect(refreshAccount).toHaveBeenCalledTimes(1));
});

it('账户刷新失败后再次刷新状态可以重试同步', async () => {
  const refreshAccount = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]), getMine: vi.fn().mockResolvedValue(activeSnapshot),
    createCheckout: vi.fn(), createUpgrade: vi.fn(), cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', { configurable: true, value: {
    alipaySubscription: bridge.current, external: { openExternal: vi.fn() },
  } });
  render(<AlipaySubscriptionSettingsSection isAuthenticated onSubscriptionActivated={refreshAccount} />);
  await waitFor(() => expect(refreshAccount).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: TEXT.refresh }));
  await waitFor(() => expect(refreshAccount).toHaveBeenCalledTimes(2));
});

it('待签约时定期查询并在离开页面后停止', async () => {
  const interval = vi
    .spyOn(window, 'setInterval')
    .mockReturnValue(123 as unknown as ReturnType<typeof window.setInterval>);
  const clear = vi.spyOn(window, 'clearInterval');
  bridge.current = {
    listPlans: vi.fn().mockResolvedValue([]),
    getMine: vi
      .fn()
      .mockResolvedValueOnce({
        subscription: null,
        pendingCheckout: {
          id: 'checkout-1',
          planId: 'pro',
          amountCents: 26800,
          points: 26800,
          status: 'PENDING',
          expiresAt: '2099-11-12T12:00:00.000Z',
          checkoutUrl: 'https://alipay.example.invalid/resume',
        },
      })
      .mockResolvedValue(activeSnapshot),
    createCheckout: vi.fn(),
    createUpgrade: vi.fn(),
    cancelAtPeriodEnd: vi.fn(),
  };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      alipaySubscription: bridge.current,
      external: { openExternal: vi.fn() },
    },
  });
  render(<AlipaySubscriptionSettingsSection isAuthenticated />);
  await screen.findByText(TEXT.pendingCheckout);
  await waitFor(() =>
    expect(interval).toHaveBeenCalledWith(expect.any(Function), 5000),
  );
  const tick = interval.mock.calls.find(
    (call) => call[1] === 5000,
  )?.[0] as () => void;
  await act(async () => {
    tick();
  });
  expect(await screen.findByText(TEXT.renewalEnabled)).toBeDefined();
  expect(bridge.current.listPlans).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledWith(123);
});
