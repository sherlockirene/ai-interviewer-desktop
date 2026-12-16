// 计划小调整已应用与重大调整待确认的正常态视觉验收。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { PlanAdjustmentDisplayModel } from '../../../model/reviewPlanDisplayModels';
import {
  PlanAdjustmentRecovery,
  type PlanAdjustmentRecoveryStatus,
} from '../PlanAdjustmentRecovery';
import { PlanAdjustmentSummary } from '../PlanAdjustmentSummary';
import { PlanChangeApproval } from '../PlanChangeApproval';
import {
  approvalRequiredAdjustmentFixture,
  autoAppliedAdjustmentFixture,
} from './planAdjustmentReadyFixtures';
import {
  checkpointErrorAdjustmentFixture,
  recoveringAdjustmentFixture,
  rejectedAdjustmentFixture,
  requestTimeoutAdjustmentFixture,
  versionConflictAdjustmentFixture,
} from './planAdjustmentStateFixtures';

/** 计划调整 Story 的纯展示参数。 */
interface PlanAdjustmentStoryProps {
  /** 当前正常态使用的调整展示模型。 */
  model: PlanAdjustmentDisplayModel;
}

/** 按调整等级展示自动应用或人工确认界面。 */
const PlanAdjustmentStory = ({ model }: PlanAdjustmentStoryProps) => {
  if (model.status === 'applied') {
    return (
      <PlanAdjustmentSummary model={model} onBackToPlan={() => undefined} />
    );
  }
  if (model.status === 'approval_required') {
    return (
      <PlanChangeApproval
        model={model}
        onApprove={() => undefined}
        onBackToPlan={() => undefined}
        onReject={() => undefined}
      />
    );
  }
  return (
    <PlanAdjustmentRecovery
      model={{
        ...model,
        status: model.status as PlanAdjustmentRecoveryStatus,
      }}
      onBackToPlan={() => undefined}
      onRestore={() => undefined}
      onRetry={() => undefined}
    />
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/Adjustment/PlanAdjustment',
  component: PlanAdjustmentStory,
  args: { model: autoAppliedAdjustmentFixture },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent:
            context.globals.accent === 'blue' ||
            context.globals.accent === 'violet'
              ? context.globals.accent
              : 'mint',
        }}
        className="min-h-screen bg-[var(--ui-surface-base)] p-4 text-[var(--ui-text-primary)]"
      >
        <div className="mx-auto w-full max-w-5xl">
          <Story />
        </div>
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof PlanAdjustmentStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 小幅调整经规则校验后已生成并应用新版本。 */
export const AutoApplied: Story = {};

/** 重大调整只生成候选版本，当前版本在确认前继续生效。 */
export const ApprovalRequired: Story = {
  args: { model: approvalRequiredAdjustmentFixture },
};

/** 基础版本落后时保留旧补丁供对照，只允许重新生成。 */
export const VersionConflict: Story = {
  args: { model: versionConflictAdjustmentFixture },
};

/** 用户拒绝后保留当前计划和完整调整记录。 */
export const Rejected: Story = {
  args: { model: rejectedAdjustmentFixture },
};

/** 调整请求超时时当前计划继续可用并可安全重试。 */
export const RequestTimeout: Story = {
  args: { model: requestTimeoutAdjustmentFixture },
};

/** 恢复进行中不提供可重入的重试或恢复动作。 */
export const Recovering: Story = {
  args: { model: recoveringAdjustmentFixture },
};

/** checkpoint 异常时明确业务计划安全并提供恢复入口。 */
export const CheckpointError: Story = {
  args: { model: checkpointErrorAdjustmentFixture },
};
