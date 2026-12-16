// 面试官整轮评分 Ready 瀑布流的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { InterviewerSessionReviewInsight } from '../InterviewerSessionReviewInsight';
import { interviewerSessionReviewReadyFixture } from './interviewerSessionReviewReadyFixtures';
import { EMPTY_CARD_DISPLAY_MODEL } from './singleCardStateFixtures';

/** 整轮评分 Ready Story 的展示参数。 */
interface InterviewerSessionStoryProps {
  /** 常规桌面视觉宽度。 */
  layout: 'desktop';
}

const ACTION_CLASS =
  'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-xs text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]';

/** 使用生产形状 fixture 渲染纯视觉决策报告，不接入 AI 与业务状态机。 */
const InterviewerSessionStory = (
  /** Storybook 可调视觉参数。 */ _props: InterviewerSessionStoryProps
) => (
  <div className="mx-auto max-w-6xl rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-4 shadow-2xl">
    <InterviewerSessionReviewInsight
      displayModel={EMPTY_CARD_DISPLAY_MODEL}
      headerAction={
        <button className={ACTION_CLASS} type="button">
          重新生成整轮评分
        </button>
      }
      review={interviewerSessionReviewReadyFixture}
      status="ready"
      title="整轮评分"
    />
  </div>
);

const meta = {
  title: 'Renderer/Interview/SessionReviewReady/Interviewer',
  component: InterviewerSessionStory,
  args: { layout: 'desktop' },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'dark' },
  },
  decorators: [
    Story => (
      <div className="min-h-screen bg-[var(--ui-surface-base)] p-4 text-[var(--ui-text-primary)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof InterviewerSessionStory>;
export default meta;
type Story = StoryObj<typeof meta>;
/** 当前阶段唯一需要用户确认的面试官整轮评分 Ready 视觉。 */
export const Ready: Story = {};
