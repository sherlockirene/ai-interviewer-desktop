// 中文：单次套餐购买故事复用正式账户购买组件与真实状态结构。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { PreloadAPI } from 'preload/api';
import type {
  PurchaseIntentSnapshot,
  PurchasePlanSummary,
} from 'shared/billing/purchase';
import { PlanPurchaseSettingsSection } from '../PlanPurchaseSettingsSection';

type PurchaseStoryScenario =
  | 'plans'
  | 'max-current'
  | 'pending'
  | 'approved'
  | 'anonymous';

/** 中文：Story 中模拟服务端公开套餐目录，不包含账户凭据。 */
const plans: PurchasePlanSummary[] = [
  {
    planId: 'free',
    name: '基础',
    priceLabel: '¥99',
    summary: '轻装上阵，适合首次体验后继续练习。',
    features: ['2 路并发，快速响应', '短期记忆，跟上追问节奏'],
    points: 9900,
  },
  {
    planId: 'pro',
    name: '进阶 Pro',
    priceLabel: '¥268',
    summary: '更高额度与更稳并发，适合连续多轮面试准备。',
    features: ['4 路并发，高频面试不断档', '长期记忆，跨场次调用历史回答'],
    points: 26800,
  },
  {
    planId: 'max',
    name: '高级 Max',
    priceLabel: '¥998',
    summary: '为重度训练与多任务并行设计。',
    features: ['6 路并发，复杂问题从容应对', '峰值时段优先调度'],
    points: 99800,
  },
];

/** 中文：构造 Story 用的服务端订单状态快照。 */
const createSnapshot = (
  /** 中文：本场景展示的服务端订单终态或待支付状态。 */
  status: PurchaseIntentSnapshot['status']
): PurchaseIntentSnapshot => ({
  id: 'story-intent-01',
  orderNo: 'STORY-20261113-01',
  status,
  points: 26800,
  createdAt: '2026-11-13T10:00:00.000Z',
  expiresAt: status === 'PENDING' ? '2026-11-13T10:10:00.000Z' : null,
  approvedAt: status === 'APPROVED' ? '2026-11-13T10:01:00.000Z' : null,
  expiredAt: status === 'EXPIRED' ? '2026-11-13T10:10:00.000Z' : null,
  paymentMethod: 'ALIPAY_WEB',
  amountCents: 23100,
  upgradeFromPlanId: status === 'PENDING' ? 'pro' : null,
});

/** 中文：每个故事场景通过相同的 preload 计费接口提供模拟服务端数据。 */
function PlanPurchaseStory({
  scenario = 'plans',
}: {
  /** 中文：选择展示套餐、待付款、已确认或匿名状态。 */
  scenario?: PurchaseStoryScenario;
}) {
  const billing = {
    listPlans: async () => plans,
    createIntent: async ({ planId }: { planId: string }) => ({
      orderNo: `STORY-${planId.toUpperCase()}`,
      purchaseIntentId: 'story-created-intent',
      status: 'PENDING' as const,
      createdAt: '2026-11-13T10:00:00.000Z',
      amountCents: 26800,
    }),
    getCurrentIntent: async () =>
      scenario === 'pending'
        ? createSnapshot('PENDING')
        : scenario === 'approved'
          ? createSnapshot('APPROVED')
          : null,
    openPaymentFormForOrder: async () => undefined,
    closePaymentWindow: async () => undefined,
  } satisfies Pick<
    PreloadAPI['billing'],
    | 'listPlans'
    | 'createIntent'
    | 'getCurrentIntent'
    | 'openPaymentFormForOrder'
    | 'closePaymentWindow'
  >;

  Object.defineProperty(window, 'App', {
    configurable: true,
    value: { billing },
  });

  return (
    <PlanPurchaseSettingsSection
      isAuthenticated={scenario !== 'anonymous'}
      currentPlanId={scenario === 'max-current' ? 'max' : 'pro'}
      onAccountRefresh={async () => undefined}
    />
  );
}

const meta = {
  title: 'Components/SettingsPage/PlanPurchaseSettingsSection',
  component: PlanPurchaseStory,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof PlanPurchaseStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AvailablePlans: Story = { args: { scenario: 'plans' } };
export const MaxTierCurrent: Story = { args: { scenario: 'max-current' } };
export const PendingPayment: Story = { args: { scenario: 'pending' } };
export const PaymentConfirmed: Story = { args: { scenario: 'approved' } };
export const Anonymous: Story = { args: { scenario: 'anonymous' } };
