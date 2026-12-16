// 永久删除计划边界确认的 Storybook 验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { ReviewPlanDeleteDialog } from '../ReviewPlanDeleteDialog';

const meta = {
  title: 'Renderer/ReviewPlan/Overview/ReviewPlanDeleteDialog',
  component: ReviewPlanDeleteDialog,
  args: {
    isDeleting: false,
    isOpen: true,
    onCancel: () => undefined,
    onConfirm: () => undefined,
    planTitle: '缓存一致性补强',
  },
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
} satisfies Meta<typeof ReviewPlanDeleteDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 默认二次确认状态。 */
export const Ready: Story = {};

/** 删除提交后锁定重复操作。 */
export const Deleting: Story = {
  args: { isDeleting: true },
};

/** 执行中工作流阻止删除时保留原计划并解释处理方式。 */
export const BlockedByWorkflow: Story = {
  args: {
    errorMessage:
      '计划仍有生成或调整工作流正在执行，请等待完成或先取消工作流后再删除。',
  },
};
