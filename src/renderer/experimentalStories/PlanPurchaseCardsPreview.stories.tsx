// 中文：在真实设置工作区内隔离预览套餐卡片，不创建订单或触发付款。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';
import { AuthSessionSettingsSection } from 'renderer/features/auth/ui/AuthSessionSettingsSection';
import { WorkspaceStory } from 'renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspace.stories';
import workspace from 'renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspace.stories';
import {
  PlanPurchaseCardsPreview,
  type PlanPurchasePreviewActionState,
  type PlanPurchasePreviewCatalogState,
  type PlanPurchasePreviewId,
} from './PlanPurchaseCardsPreview';

/** 中文：用于切换当前档位及套餐目录状态的实验 Story 参数。 */
interface PlanPurchaseCardsStoryProps {
  /** 中文：账户当前生效权益，只影响原型卡片状态。 */
  currentPlanId: PlanPurchasePreviewId;
  /** 中文：控制套餐展示、加载或目录读取失败画面。 */
  catalogState: PlanPurchasePreviewCatalogState;
  /** 中文：控制购买按钮默认态或固定展示的实色悬停态。 */
  purchaseActionState: PlanPurchasePreviewActionState;
}

const PLAN_NAME: Record<PlanPurchasePreviewId, string> = {
  free: '基础',
  pro: '进阶 Pro',
  max: '高级 Max',
};

const STORY_COPY = {
  chosen: '此预览不会创建订单或发起付款。',
  idle: '选择按钮仅用于检查交互反馈，不会触发付款。',
} as const;

/** 中文：构造确定性的已登录账户状态，避免故事依赖真实账号或当前时间。 */
const createAccountState = (
  /** 中文：以原账户档位标识决定账户摘要中的套餐身份图标。 */
  currentPlanId: PlanPurchasePreviewId
): AuthSessionViewState => ({
  session: {
    status: 'authenticated',
    userId: 'preview-user',
    sessionId: 'preview-session',
    deviceId: 'preview-device',
    accessTokenExpiresAt: Date.parse('2026-11-14T12:00:00.000Z'),
    lastAuthAt: Date.parse('2026-11-14T11:00:00.000Z'),
  },
  profile: {
    userId: 'preview-user',
    email: 'preview@example.com',
    planId: currentPlanId,
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: 1987,
    recentLedger: [],
  },
  isBusy: false,
  error: null,
  guidance: { action: 'none', message: null },
});

/** 中文：将真实账户设置工作区与隔离的套餐卡片原型组合展示。 */
function PlanPurchaseCardsStory({
  currentPlanId,
  catalogState: initialCatalogState,
  purchaseActionState,
}: PlanPurchaseCardsStoryProps) {
  const [catalogState, setCatalogState] = useState(initialCatalogState);
  const [chosenPlanId, setChosenPlanId] =
    useState<PlanPurchasePreviewId | null>(null);
  const authState = createAccountState(currentPlanId);
  const accountPanel = (
    <div className="plan-purchase-cards-page">
      <div className="plan-purchase-preview__account">
        <AuthSessionSettingsSection
          state={authState}
          onLoginPassword={async () => undefined}
          onRefresh={async () => undefined}
          onLogout={async () => undefined}
        />
      </div>
      <PlanPurchaseCardsPreview
        currentPlanId={currentPlanId}
        catalogState={catalogState}
        purchaseActionState={purchaseActionState}
        onChoosePlan={setChosenPlanId}
        onRetry={() => setCatalogState('ready')}
      />
      <p aria-live="polite" className="plan-purchase-preview__selection">
        {chosenPlanId
          ? `预览选择：${PLAN_NAME[chosenPlanId]} · ${STORY_COPY.chosen}`
          : STORY_COPY.idle}
      </p>
    </div>
  );

  return (
    <div className="plan-purchase-cards-story">
      <WorkspaceStory
        {...workspace.args}
        initialSectionId="account"
        authPanel={accountPanel}
      />
    </div>
  );
}

const meta = {
  title: 'Experimental/账户与计费/套餐卡片视觉',
  component: PlanPurchaseCardsStory,
  decorators: [
    Story => (
      <MemoryRouter initialEntries={['/main/settings']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { layout: 'fullscreen', controls: { disable: true } },
  args: {
    currentPlanId: 'pro',
    catalogState: 'ready',
    purchaseActionState: 'idle',
  },
} satisfies Meta<typeof PlanPurchaseCardsStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：默认视觉稿展示进阶档当前生效、基础档不可降、Max 可选。 */
export const 进阶档当前: Story = { name: '账户页 · 进阶档当前' };

/** 中文：可购买的 Max 按钮保持实色悬停外观，方便静态观察反馈。 */
export const 购买按钮实色悬停态: Story = {
  name: '购买按钮 · 实色悬停态',
  args: { purchaseActionState: 'hovered' },
};

/** 中文：展示基础档当前权益时两个更高套餐均可选择的状态。 */
export const 基础档当前: Story = {
  name: '账户页 · 基础档当前',
  args: { currentPlanId: 'free', catalogState: 'ready' },
};

/** 中文：展示高级档当前权益时低档位均不可选择的状态。 */
export const 高级档当前: Story = {
  name: '账户页 · 高级档当前',
  args: { currentPlanId: 'max', catalogState: 'ready' },
};

/** 中文：展示套餐读取期间保持卡片尺寸的加载骨架。 */
export const 套餐读取中: Story = {
  name: '套餐目录 · 读取中',
  args: { currentPlanId: 'pro', catalogState: 'loading' },
};

/** 中文：展示目录读取失败后的轻量提示和恢复入口。 */
export const 套餐读取失败: Story = {
  name: '套餐目录 · 读取失败',
  args: { currentPlanId: 'pro', catalogState: 'error' },
};
