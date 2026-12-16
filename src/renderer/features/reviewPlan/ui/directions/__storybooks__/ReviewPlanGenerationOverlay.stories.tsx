// 全局计划生成阶段的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ReviewPlanGenerationJob } from 'shared/review-plan/types';
import { ReviewPlanGenerationOverlay } from '../ReviewPlanGenerationOverlay';

/** 为视觉验收建立一个不包含敏感内容的持久化任务。 */
const createJob = (
  /** 当前需要展示的生成阶段。 */ status: ReviewPlanGenerationJob['status']
): ReviewPlanGenerationJob => ({
  id: 'job-story',
  requestId: 'request-story',
  planId: 'plan-story',
  destination: { kind: 'new_plan' },
  direction: {
    title: '补齐失败恢复表达',
    reason: '本轮多张卡片缺少失败路径与验证证据。',
    expectedOutcome: '能够完整说明边界、补偿和验证闭环。',
    focusDimensions: ['完整度', '说服力'],
    priority: 'high',
    provenance: 'ai',
  },
  directionInputFingerprint: 'review-story',
  cards: [
    {
      cardId: 'card-1',
      questionTitle: '缓存一致性',
      reviewFocus: '失败窗口',
      priority: 'high',
    },
  ],
  status,
  attempt: status === 'repairing' ? 1 : 0,
  missingLabels: status === 'repairing' ? ['训练阶段', '卡片分配'] : [],
  createdAt: 1,
  updatedAt: 2,
});

const meta = {
  title: 'Renderer/ReviewPlan/Directions/ReviewPlanGenerationOverlay',
  component: ReviewPlanGenerationOverlay,
  args: { job: createJob('generating'), onCancel: () => undefined },
  parameters: {
    layout: 'fullscreen',
  },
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
        className="min-h-screen bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPlanGenerationOverlay>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 已确认草稿并准备冻结证据。 */
export const PreparingEvidence: Story = {
  args: { job: createJob('queued') },
};

/** 独立 AI 请求正在生成完整计划。 */
export const Generating: Story = {
  args: { job: createJob('generating') },
};

/** 客户端正在执行确定性完整度校验。 */
export const Validating: Story = {
  args: { job: createJob('validating') },
};

/** 首次结果不完整时进行一次串行修复。 */
export const Repairing: Story = {
  args: { job: createJob('repairing') },
};

/** 用户取消后保留创建草稿、等待再次确认。 */
export const Cancelled: Story = {
  args: { job: createJob('cancelled') },
};
