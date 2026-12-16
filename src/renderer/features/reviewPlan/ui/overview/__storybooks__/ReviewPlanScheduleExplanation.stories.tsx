// FSRS 排期机制静态流程图说明的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { ReviewPlanScheduleExplanation } from '../ReviewPlanScheduleExplanation';

const meta = {
  title: 'Renderer/ReviewPlan/Overview/ReviewPlanScheduleExplanation',
  component: ReviewPlanScheduleExplanation,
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
        className="min-h-screen bg-[var(--ui-surface-base)] p-4 text-[var(--ui-text-primary)]"
      >
        <div className="mx-auto max-w-6xl">
          <Story />
        </div>
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPlanScheduleExplanation>;

export default meta;
type Story = StoryObj<typeof meta>;

/** FSRS 排期循环与卡片记忆状态流转的纯静态说明。 */
export const Default: Story = {};
