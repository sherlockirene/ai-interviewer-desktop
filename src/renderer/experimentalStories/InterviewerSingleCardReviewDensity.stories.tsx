// 中文：以生产评分分区检查图表密度、响应式排布和主题操作按钮。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { InterviewerAssessmentMetadata } from 'renderer/application/domain/replay/interviewerReview/types';
import { InterviewerCardAssessmentSection } from 'renderer/features/interview/ui/interviewerReview/InterviewerCardAssessmentSection';
import { REVIEW_ACTION_SECONDARY_BUTTON_CLASS } from 'renderer/features/interview/ui/reviewInsights/ReviewRecoveryActions';
import { interviewerCardAssessmentFixtures } from 'renderer/features/interview/ui/reviewInsights/__storybooks__/singleCardReadyFixtures';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';

const fixture = interviewerCardAssessmentFixtures.medium;
const dimensions = fixture.output.assessment.dimensions;

const assessment: InterviewerAssessmentMetadata = {
  version: 2,
  status: 'ready',
  updatedAt: 10,
  scoreProfile: {
    rubricVersion: 1,
    dimensions,
    contributions: {
      relevance: 12,
      reliability: 22.5,
      coverage: 13,
      substantiation: 11,
      clarity: 11.25,
    },
    totalScore: fixture.derived.totalScore,
    scoreBand: 'partial',
  },
  scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
  insightCompleteness: { completed: 29, expected: 29, ratio: 1 },
  result: {
    correctness: 'unknown',
    summary: fixture.output.assessment.summary,
    strengths: [],
    weaknesses: [],
    gapAnalysis: '',
    followUpAdvice: [],
    capabilityScores: [],
    dimensions,
    competencySignals: fixture.output.assessment.competencySignals,
    riskFlags: fixture.output.assessment.riskFlags,
    suggestedDecision: fixture.output.assessment.suggestedDecision,
    decisionRationale: fixture.output.assessment.decisionRationale,
  },
};

const nextQuestionDraft = {
  status: 'ready' as const,
  sourceCardId: 'single-card-density-preview',
  ...fixture.output.nextQuestion,
  createdAt: 10,
  updatedAt: 10,
};

const noop = () => undefined;

const meta = {
  title: 'Experimental/Interviewer Single Card Review Density',
  component: InterviewerCardAssessmentSection,
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'reviewDesktop',
      viewports: {
        reviewDesktop: {
          name: 'Desktop App · 1600 × 1000',
          styles: { width: '1600px', height: '1000px' },
          type: 'desktop',
        },
      },
    },
  },
  args: {
    assessment,
    cardContext: {
      order: 3,
      questionTitle: '缓存失效时，如何保证数据一致性？',
    },
    cardHeaderAction: (
      <button className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS} type="button">
        重新评分
      </button>
    ),
    nextQuestionDraft,
    onCancelNextQuestion: noop,
    onConfirmNextQuestion: noop,
    onRegenerateNextQuestion: noop,
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'blue',
        }}
        className="h-screen w-full overflow-x-hidden overflow-y-auto bg-[var(--ui-surface-base)] p-6 text-[var(--ui-text-primary)]"
      >
        <main
          className="mx-auto w-full max-w-[1600px] rounded-xl border border-[var(--ui-border)] bg-[var(--ui-review-area-single-surface)] p-5"
          data-card-review-card
        >
          <Story />
        </main>
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof InterviewerCardAssessmentSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ProductionReady: Story = {};
