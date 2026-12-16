// 中文：验证正式账户页只呈现一次性付款，并以服务端订单状态为准。
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import type { PurchasePlanSummary } from 'shared/billing/purchase';
import type { PlanPurchaseSettingsState } from '../../hooks/usePlanPurchaseSettings';
import { PlanPurchaseSettingsSection } from '../PlanPurchaseSettingsSection';

const { usePlanPurchaseSettings } = vi.hoisted(() => ({
  usePlanPurchaseSettings: vi.fn(),
}));

vi.mock('../../hooks/usePlanPurchaseSettings', () => ({
  usePlanPurchaseSettings,
}));

const plans: PurchasePlanSummary[] = [
  {
    planId: 'free',
    name: '基础',
    priceLabel: '¥99',
    summary: '轻量练习',
    features: ['2 路并发'],
    points: 9900,
  },
  {
    planId: 'pro',
    name: '进阶 Pro',
    priceLabel: '¥268',
    summary: '连续面试准备',
    features: ['4 路并发', '长期记忆'],
    points: 26800,
  },
  {
    planId: 'max',
    name: '高级 Max',
    priceLabel: '¥998',
    summary: '重度训练与多任务并行',
    features: ['6 路并发', '高峰优先'],
    points: 99800,
  },
];

const purchase = vi.fn<PlanPurchaseSettingsState['purchase']>();
const refresh = vi.fn<PlanPurchaseSettingsState['refresh']>();
const reopenPendingPayment = vi.fn<
  PlanPurchaseSettingsState['reopenPendingPayment']
>();

const planPurchaseStyles = readFileSync(
  'src/renderer/features/settings/ui/PlanPurchaseSettingsSection.css',
  'utf8'
);

const state: PlanPurchaseSettingsState = {
  plans,
  intent: null,
  accountSyncStatus: 'idle',
  isLoading: false,
  creatingPlanId: null,
  isRefreshing: false,
  error: null,
  refresh,
  purchase,
  reopenPendingPayment,
};

describe('PlanPurchaseSettingsSection', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    usePlanPurchaseSettings.mockReturnValue(state);
    await i18n.changeLanguage('en');
  });

  afterEach(() => cleanup());

  it('英文环境下本地化套餐展示、积分单位和单次付款说明', () => {
    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="free"
      />
    );

    expect(screen.getByRole('heading', { name: 'Plans & credits' })).toBeTruthy();
    expect(
      screen.getByText(/一次性付款，不会自动续费|One-time payment\. It does not renew automatically/)
    ).toBeTruthy();
    expect(screen.getByText('Basic')).toBeTruthy();
    expect(screen.getByText('Pro')).toBeTruthy();
    expect(screen.getByText('2 concurrent AI requests for quick responses')).toBeTruthy();
    expect(screen.getByText('¥268')).toBeTruthy();
    expect(
      screen.getByRole('group', { name: '26,800 points' })
    ).toBeTruthy();
    expect(
      screen.queryByText(/Turn off auto-renewal|Manage renewal|Monthly renewal|月度订阅|管理续费/)
    ).toBeNull();
  });

  it('套餐卡片突出价格，并按额度、期限、购买入口、权益顺序展示', () => {
    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="free"
      />
    );

    const card = screen.getByRole('article', { name: 'Pro' });
    const parts = [
      card.querySelector('.account-plan-purchase__plan-heading'),
      card.querySelector('.account-plan-purchase__summary'),
      card.querySelector('.account-plan-purchase__price'),
      card.querySelector('.account-plan-purchase__quota'),
      card.querySelector('.account-plan-purchase__primary'),
      card.querySelector('.account-plan-purchase__features'),
    ];

    expect(parts.every(Boolean)).toBe(true);
    for (let index = 0; index < parts.length - 1; index += 1) {
      expect(
        Boolean(
          parts[index]!.compareDocumentPosition(parts[index + 1]!) &
            Node.DOCUMENT_POSITION_FOLLOWING
        )
      ).toBe(true);
    }
    expect(
      within(card).getByRole('img', { name: 'Pro tier icon' })
    ).toBeTruthy();
    expect(within(card).getByText('¥268')).toBeTruthy();
    expect(within(card).getByText('26,800')).toBeTruthy();
    expect(within(card).getByText('Valid for 30 days')).toBeTruthy();
    const particleField = card.querySelector(
      '[data-testid="plan-purchase-particle-field"]'
    );
    expect(particleField?.getAttribute('aria-hidden')).toBe('true');
    expect(particleField?.getAttribute('data-particle-count')).toBe('400');
    expect(particleField?.getAttribute('data-particle-shape')).toBe('sparkle');
    expect(particleField?.querySelector('canvas')).not.toBeNull();
  });

  it('正式套餐按钮使用实色主题底，禁用态使用不透明中性底', () => {
    render(
      <PlanPurchaseSettingsSection
        isAuthenticated={false}
        currentPlanId="pro"
      />
    );

    const disabledButton = screen.getAllByRole('button', {
      name: /选择此方案|Choose this plan/,
    })[0];
    expect((disabledButton as HTMLButtonElement).disabled).toBe(true);
    expect(planPurchaseStyles).toMatch(
      /\.account-plan-purchase__primary\s*\{[^}]*background:\s*var\(--ui-action\);/s
    );
    expect(planPurchaseStyles).toMatch(
      /\.account-plan-purchase__primary:disabled\s*\{[^}]*background:\s*var\(--ui-surface-raised\);[^}]*opacity:\s*1;/s
    );
  });

  it('当前档仍可购买该档点数，维持正式业务语义', () => {
    render(
      <PlanPurchaseSettingsSection isAuthenticated currentPlanId="pro" />
    );

    const currentPlanCard = screen.getByRole('article', { name: 'Pro' });
    expect(
      (within(currentPlanCard).getByRole('button') as HTMLButtonElement)
        .disabled
    ).toBe(false);
  });

  it('Max 用户的低档按钮禁用并显示降档说明，Max 点数购买仍可用', async () => {
    await i18n.changeLanguage('zh-CN');
    render(
      <PlanPurchaseSettingsSection isAuthenticated currentPlanId="max" />
    );

    const basicButton = screen.getByRole('button', {
      name: '暂不支持降档：基础',
    });
    const proButton = screen.getByRole('button', {
      name: '暂不支持降档：进阶 Pro',
    });
    const maxButton = screen.getByRole('button', {
      name: '购买此档额度：高级 Max',
    });

    expect((basicButton as HTMLButtonElement).disabled).toBe(true);
    expect((proButton as HTMLButtonElement).disabled).toBe(true);
    expect(basicButton.getAttribute('title')).toBe(
      '当前权益高于该套餐，暂不支持降档。'
    );
    expect(basicButton.className).toContain('is-downgrade');
    expect(proButton.className).toContain('is-downgrade');
    expect((maxButton as HTMLButtonElement).disabled).toBe(false);
    expect(maxButton.className).not.toContain('is-downgrade');
    expect(planPurchaseStyles).toMatch(
      /\.account-plan-purchase__primary\.is-downgrade:disabled\s*\{[^}]*background:\s*var\(--ui-surface-raised\);/s
    );

    fireEvent.click(basicButton);
    expect(purchase).not.toHaveBeenCalled();
  });

  it('Pro 用户只能购买当前档或升档，基础档显示为不可降档', () => {
    render(
      <PlanPurchaseSettingsSection isAuthenticated currentPlanId="pro" />
    );

    expect(
      (screen.getByRole('button', {
        name: 'Downgrade unavailable: Basic',
      }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', {
        name: 'Buy credits for this tier: Pro',
      }) as HTMLButtonElement).disabled
    ).toBe(false);
    expect(
      (screen.getByRole('button', {
        name: 'Choose this plan: Max',
      }) as HTMLButtonElement).disabled
    ).toBe(false);
  });

  it('当前套餐名称与档位标记同排，说明文字使用卡片完整宽度', () => {
    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="pro"
      />
    );

    const card = screen.getByRole('article', { name: 'Pro' });
    const heading = card.querySelector('.account-plan-purchase__plan-heading');
    const titleRow = card.querySelector(
      '.account-plan-purchase__title-row'
    );
    const identity = card.querySelector('.account-plan-purchase__identity');
    const summary = card.querySelector('.account-plan-purchase__summary');

    expect(titleRow?.contains(card.querySelector('h3'))).toBe(true);
    expect(titleRow?.contains(card.querySelector('.account-plan-purchase__icon'))).toBe(true);
    expect(titleRow?.contains(card.querySelector('.account-plan-purchase__current'))).toBe(true);
    expect(summary?.parentElement).toBe(heading);
    expect(identity?.contains(summary)).toBe(false);
  });

  it('点击套餐只提交 planId，并提示本次金额以服务端订单为准', () => {
    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="free"
      />
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: /Choose this plan: Pro|选择此方案：进阶 Pro/,
      })
    );

    expect(purchase).toHaveBeenCalledWith('pro');
  });

  it('存在待付款订单时显示实际应付金额、刷新和重新打开入口', () => {
    usePlanPurchaseSettings.mockReturnValue({
      ...state,
      intent: {
        orderNo: 'order-1',
        status: 'PENDING',
        amountCents: 23100,
        expiresAt: '2026-11-13T10:10:00.000Z',
      },
    });

    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="pro"
      />
    );

    expect(screen.getByText(/等待支付宝确认|Waiting for Alipay confirmation/)).toBeTruthy();
    expect(screen.getByText(/本次应付 ¥231|Due now ¥231/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: /刷新付款状态|Refresh payment status/,
      })
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: /重新打开支付宝付款|Reopen Alipay payment/,
      })
    );

    expect(refresh).toHaveBeenCalledOnce();
    expect(reopenPendingPayment).toHaveBeenCalledOnce();
    expect(
      screen
        .getAllByRole('button', { name: /选择此方案|Choose this plan/ })
        .every(button =>
        (button as HTMLButtonElement).disabled
        )
    ).toBe(true);
  });

  it('匿名用户可查看套餐，但购买按钮不可用', () => {
    render(
      <PlanPurchaseSettingsSection
        isAuthenticated={false}
        currentPlanId={null}
      />
    );

    expect(screen.getByText(/登录后即可购买|Sign in to purchase/)).toBeTruthy();
    expect(
      screen
        .getAllByRole('button', { name: /选择此方案|Choose this plan/ })
        .every(button => (button as HTMLButtonElement).disabled)
    ).toBe(true);
  });

  it('中文环境下套餐和订单状态使用中文翻译', async () => {
    await i18n.changeLanguage('zh-CN');
    usePlanPurchaseSettings.mockReturnValue({
      ...state,
      intent: {
        orderNo: 'order-zh',
        status: 'PENDING',
        amountCents: 23100,
        expiresAt: '2026-11-13T10:10:00.000Z',
      },
    });

    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="pro"
      />
    );

    expect(screen.getByRole('heading', { name: '套餐与额度' })).toBeTruthy();
    expect(screen.getByText('支付宝一次性付款')).toBeTruthy();
    expect(screen.getByText('等待支付宝确认')).toBeTruthy();
    const expectedExpiry = new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date('2026-11-13T10:10:00.000Z'));
    expect(screen.getByText(`订单有效至 ${expectedExpiry}`)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '刷新付款状态' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '重新打开支付宝付款' })
    ).toBeTruthy();
  });

  it('服务器确认付款并完成账户刷新后显示已完成状态', async () => {
    await i18n.changeLanguage('zh-CN');
    usePlanPurchaseSettings.mockReturnValue({
      ...state,
      accountSyncStatus: 'synced',
      intent: {
        orderNo: 'order-synced',
        status: 'APPROVED',
        amountCents: 26800,
        expiresAt: null,
      },
    });

    render(
      <PlanPurchaseSettingsSection
        isAuthenticated
        currentPlanId="pro"
      />
    );

    expect(screen.getByText('套餐和额度已更新。')).toBeTruthy();
  });
});
