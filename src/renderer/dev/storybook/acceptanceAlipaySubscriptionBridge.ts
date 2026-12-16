/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import type {
  AlipaySubscriptionCancellation,
  AlipaySubscriptionCheckout,
  AlipaySubscriptionPlanSummary,
  AlipaySubscriptionSnapshot,
  AlipaySubscriptionUpgradeCheckout,
} from 'shared/billing/alipaySubscription';
import type { AcceptanceGroupContract } from './acceptanceMethodPolicy';

/** 中文：取自当前套餐目录的固定 Full Application 视觉验收数据，不发起网络请求。 */
const ACCEPTANCE_SUBSCRIPTION_PLANS: AlipaySubscriptionPlanSummary[] = [
  {
    planId: 'free',
    name: '基础',
    priceLabel: '¥99',
    summary: '适合首次体验，先把“听、转、答”完整跑通。',
    features: ['2 路并发，快速响应', '短期记忆，跟上追问节奏', '适合轻量练习'],
    points: 9900,
  },
  {
    planId: 'pro',
    name: '进阶 Pro',
    priceLabel: '¥268',
    summary: '更高额度与更稳并发，适合连续多轮面试准备。',
    features: [
      '4 路并发，高频面试不断档',
      '长期记忆，跨场次调用历史回答',
      '日额度覆盖连续投递周期',
    ],
    points: 26800,
  },
  {
    planId: 'max',
    name: '高级 Max',
    priceLabel: '¥998',
    summary: '为重度训练与多任务并行设计，提供高额度与优先资源。',
    features: [
      '6 路并发，复杂问题从容应对',
      '峰值时段优先调度',
      '长期记忆与最高日额度',
    ],
    points: 99800,
  },
];

/** 中文：创建不接触支付宝、网络或真实账号的订阅桥。 */
export const createAcceptanceAlipaySubscriptionBridge = (
  /** 中文：是否为页面展示一份已生效的 Pro 订阅。 */
  withActiveSubscription: boolean,
  /** 中文：是否展示一份沙箱待签约记录，所有入口均由内存夹具提供。 */
  withSandboxPendingCheckout = false
): AcceptanceGroupContract<'alipaySubscription'> => {
  let snapshot: AlipaySubscriptionSnapshot = {
    subscription: withActiveSubscription
      ? {
          id: 'story-subscription-pro',
          planId: 'pro',
          status: 'ACTIVE',
          currentPeriodStart: '2026-11-01T00:00:00.000Z',
          currentPeriodEnd: '2026-12-01T00:00:00.000Z',
          cancelAtPeriodEnd: false,
          monthlyAmountCents: 26800,
        }
      : null,
    pendingCheckout: withSandboxPendingCheckout
      ? {
          id: 'story-sandbox-checkout-1',
          planId: 'pro',
          amountCents: 26800,
          points: 26800,
          status: 'PENDING',
          checkoutUrl: 'https://storybook.invalid/sandbox-short-link',
          sandboxImportSchema: 'alipays://storybook.invalid/sandbox-import',
          expiresAt: '2026-12-01T00:15:00.000Z',
        }
      : null,
    pendingUpgrade: null,
  };

  return {
    listPlans: async () =>
      ACCEPTANCE_SUBSCRIPTION_PLANS.map(plan => ({
        ...plan,
        features: [...plan.features],
      })),
    getMine: async () => ({
      subscription: snapshot.subscription ? { ...snapshot.subscription } : null,
      pendingCheckout: snapshot.pendingCheckout
        ? { ...snapshot.pendingCheckout }
        : null,
      pendingUpgrade: snapshot.pendingUpgrade
        ? { ...snapshot.pendingUpgrade }
        : null,
    }),
    createCheckout: async input => {
      const plan = ACCEPTANCE_SUBSCRIPTION_PLANS.find(
        candidate => candidate.planId === input.planId
      );
      if (!plan) throw new Error('storybook_subscription_plan_not_found');
      const checkout: AlipaySubscriptionCheckout = {
        checkoutId: 'story-checkout-1',
        subscriptionId: 'story-subscription-pending',
        checkoutUrl: 'https://storybook.invalid/subscription/checkout',
        planId: plan.planId,
        amountCents: Number(plan.priceLabel.replace(/[^0-9]/g, '')) * 100,
        points: plan.points ?? 0,
        expiresAt: '2026-12-01T00:15:00.000Z',
      };
      snapshot = {
        ...snapshot,
        pendingCheckout: {
          id: checkout.checkoutId,
          planId: checkout.planId,
          amountCents: checkout.amountCents,
          points: checkout.points,
          status: 'PENDING',
          checkoutUrl: checkout.checkoutUrl,
          expiresAt: checkout.expiresAt,
        },
      };
      return checkout;
    },
    createUpgrade: async input => {
      const subscription = snapshot.subscription;
      const targetPlan = ACCEPTANCE_SUBSCRIPTION_PLANS.find(
        candidate => candidate.planId === input.planId
      );
      const currentPlan = ACCEPTANCE_SUBSCRIPTION_PLANS.find(
        candidate => candidate.planId === subscription?.planId
      );
      if (
        !subscription ||
        subscription.id !== input.subscriptionId ||
        !targetPlan ||
        !currentPlan ||
        targetPlan.points === null ||
        currentPlan.points === null
      ) {
        throw new Error('storybook_subscription_upgrade_unavailable');
      }
      const amountCents =
        Number(targetPlan.priceLabel.replace(/[^0-9]/g, '')) * 100 -
        Number(currentPlan.priceLabel.replace(/[^0-9]/g, '')) * 100;
      const upgrade: AlipaySubscriptionUpgradeCheckout = {
        upgradeId: 'story-upgrade-1',
        subscriptionId: subscription.id,
        targetPlanId: targetPlan.planId,
        amountCents,
        pointsToGrant: targetPlan.points - currentPlan.points,
        monthlyAmountCents:
          Number(targetPlan.priceLabel.replace(/[^0-9]/g, '')) * 100,
        checkoutUrl: 'https://storybook.invalid/subscription/upgrade',
        sandboxImportSchema: null,
        expiresAt: '2026-12-01T00:15:00.000Z',
      };
      snapshot = {
        ...snapshot,
        pendingUpgrade: {
          id: upgrade.upgradeId,
          subscriptionId: upgrade.subscriptionId,
          status: 'PENDING',
          targetPlanId: upgrade.targetPlanId,
          amountCents: upgrade.amountCents,
          pointsToGrant: upgrade.pointsToGrant,
          monthlyAmountCents: upgrade.monthlyAmountCents,
          checkoutUrl: upgrade.checkoutUrl,
          sandboxImportSchema: upgrade.sandboxImportSchema,
          expiresAt: upgrade.expiresAt,
        },
      };
      return upgrade;
    },
    cancelAtPeriodEnd: async (
      /** 中文：只允许操作验收夹具中的订阅 ID。 */
      subscriptionId: string
    ): Promise<AlipaySubscriptionCancellation> => {
      if (snapshot.subscription?.id !== subscriptionId) {
        throw new Error('storybook_subscription_not_found');
      }
      snapshot = {
        ...snapshot,
        subscription: {
          ...snapshot.subscription,
          cancelAtPeriodEnd: true,
        },
      };
      return { subscriptionId, cancelAtPeriodEnd: true };
    },
  };
};

/** 中文：验收打开签约链接时不调用系统浏览器或触发外部副作用。 */
export const createAcceptanceExternalBridge: AcceptanceGroupContract<'external'> =
  {
    openExternal: async (
      /** 中文：验收仅接收签约 URL，不导航、不写日志、不访问网络。 */
      _url: string
    ) => undefined,
  };
