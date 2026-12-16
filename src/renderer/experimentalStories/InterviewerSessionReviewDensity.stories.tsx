import type { Meta, StoryObj } from '@storybook/react-vite';
import { InterviewerSessionReviewDensityMetrics } from 'renderer/features/interview/ui/reviewInsights/InterviewerSessionReviewDensityMetrics';
import { InterviewerSessionReviewInsight } from 'renderer/features/interview/ui/reviewInsights/InterviewerSessionReviewInsight';
import { REVIEW_ACTION_SECONDARY_BUTTON_CLASS } from 'renderer/features/interview/ui/reviewInsights/ReviewRecoveryActions';
import { interviewerSessionReviewReadyFixture } from 'renderer/features/interview/ui/reviewInsights/__storybooks__/interviewerSessionReviewReadyFixtures';
import { EMPTY_CARD_DISPLAY_MODEL } from 'renderer/features/interview/ui/reviewInsights/__storybooks__/singleCardStateFixtures';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';

/** 复用生产整轮评分组件，仅在实验范围内调整阅读层级与卡片密度。 */
export const InterviewerSessionReviewDensity = () => (
  <main data-round-score-density="story">
    <article data-round-score-density-frame>
      <InterviewerSessionReviewInsight
        displayModel={EMPTY_CARD_DISPLAY_MODEL}
        headerAction={
          <button
            className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS}
            type="button"
          >
            重新生成整轮评分
          </button>
        }
        decisionOverviewLayout="evidence-bento"
        decisionOverviewRadarHeight={520}
        decisionSummaryVisuals={
          <InterviewerSessionReviewDensityMetrics
            review={interviewerSessionReviewReadyFixture}
          />
        }
        review={interviewerSessionReviewReadyFixture}
        status="ready"
        title="整轮评分"
      />
    </article>
  </main>
);

const meta = {
  title: 'Experimental/Interviewer Session Review/Density',
  component: InterviewerSessionReviewDensity,
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'reviewDesktop',
      viewports: {
        reviewDesktop: {
          name: 'Desktop App · 1920 × 1080',
          styles: { width: '1920px', height: '1080px' },
          type: 'desktop',
        },
      },
    },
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
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof InterviewerSessionReviewDensity>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 整页高保真原型：不改数据、评分逻辑和复盘操作。 */
export const FullRound: Story = {
  name: '实验 · 整轮评分报告布局',
};
