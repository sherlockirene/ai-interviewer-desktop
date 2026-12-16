// 面试者整轮复盘 Ready 瀑布流的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { CandidateSessionReviewInsight } from '../CandidateSessionReviewInsight';
import '../reviewInsightHierarchy.css';
import { EMPTY_CARD_DISPLAY_MODEL } from './singleCardStateFixtures';

/** 整轮 Ready Story 的展示参数。 */
interface CandidateSessionStoryProps {
  /** 控制正文最大宽度，便于检查常规桌面布局。 */
  layout: 'desktop';
}

const ACTION_CLASS =
  'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)]';

/** 使用生产形状 fixture 渲染纯视觉整轮报告，不接入 AI 与业务状态机。 */
const CandidateSessionStory = (
  /** Storybook 可调视觉参数。 */ _props: CandidateSessionStoryProps
) => (
  <section
    data-session-review-card
    className="rounded-lg border border-[var(--ui-review-area-session-border)] bg-[var(--ui-review-area-session-surface)]"
  >
    <CandidateSessionReviewInsight
      displayModel={EMPTY_CARD_DISPLAY_MODEL}
      headerAction={
        <button className={ACTION_CLASS} type="button">
          重新生成整轮
        </button>
      }
      review={candidateSessionReviewReadyFixture}
      status="ready"
      title="整轮复盘"
    />
  </section>
);

const meta = {
  title: 'Renderer/Interview/SessionReviewReady/Candidate',
  component: CandidateSessionStory,
  args: { layout: 'desktop' },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'dark' },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
        className="min-h-screen bg-[var(--background)] text-[var(--foreground)]"
      >
        <main
          style={{
            height: '100vh',
            overflow: 'auto',
            padding: '20px clamp(12px, 2.2vw, 32px) 48px',
            scrollbarGutter: 'stable',
          }}
        >
          <Story />
        </main>
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof CandidateSessionStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 当前阶段唯一需要用户确认的整轮复盘 Ready 视觉。 */
export const Ready: Story = {};
