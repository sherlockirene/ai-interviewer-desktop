// 复习行动提醒在草稿、首次可练和新到期场景下的视觉状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { ReviewActionReminderDialog } from '../ReviewActionReminderDialog';

const meta = {
  title: 'Renderer/ReviewPlan/Overview/ReviewActionReminderDialog',
  component: ReviewActionReminderDialog,
  args: {
    isOpen: true,
    kind: 'ready',
    readyCount: 4,
    estimatedMinutes: 16,
    onDismiss: () => undefined,
    onResume: () => undefined,
    onRestart: () => undefined,
    onStart: () => undefined,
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
} satisfies Meta<typeof ReviewActionReminderDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 进入总览且今日正式队列已经可用。 */
export const Ready: Story = {};

/** 今日建议已完成，仅剩可提前卡时，入口文案与总览保持一致。 */
export const AheadReady: Story = {
  args: {
    readySegment: 'ahead',
    readyCount: 2,
    estimatedMinutes: 8,
  },
};

/** 未完成草稿优先，并解释到期卡会追加到队尾。 */
export const ResumeWithReadyCards: Story = {
  args: { kind: 'resume', readyCount: 3, estimatedMinutes: 12 },
};

/** 未完成模拟考试只能继续，不能重考。 */
export const ResumeExam: Story = {
  args: {
    kind: 'resume',
    readyCount: 4,
    estimatedMinutes: 20,
    resumablePracticeMode: 'exam',
  },
};

/** 总览停留期间有新的卡片到达可练时间。 */
export const NewlyDue: Story = {
  args: { kind: 'new_due', readyCount: 1, estimatedMinutes: 4 },
};
