// 中文：以生产复盘卡片验证报告式标题层级与图表分组。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review';
import type { InterviewReplayReviewSectionsProps } from 'renderer/features/interview/ui/InterviewReplayReviewSections';
import { InterviewReplayReviewSections } from 'renderer/features/interview/ui/InterviewReplayReviewSections';
import { candidateCardReviewFixtures } from 'renderer/features/interview/ui/reviewInsights/__storybooks__/singleCardReadyFixtures';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import type { InterviewSession } from 'shared/interview-replay/types';
import './reviewBoundaryHierarchy.css';

/** 中文：Story 使用的固定面试会话，只提供生产复盘容器所需的会话身份。 */
const session = {
  id: 'storybook-review-boundary-session',
  title: '后端架构面试回放',
  description: '比较单题复盘与整轮复盘的卡片边界。',
  interviewer: 'Storybook',
  startedAt: Date.UTC(2026, 9, 1),
  endedAt: Date.UTC(2026, 9, 1, 1),
  tags: ['storybook'],
  metadata: {},
} satisfies InterviewSession;

/** 中文：Story 中的动作只用于展示生产按钮，不触发外部操作。 */
const noop = () => undefined;

/** 中文：两种视觉方案共享的正式单题复盘结果。 */
const cardReview = mergeCardReviewReady(
  {},
  {
    inputHash: 'storybook-review-boundary-card',
    inputCompleteness: 'with_candidate_answer',
    result: candidateCardReviewFixtures.medium.output,
    generatedAt: Date.UTC(2026, 9, 1),
  }
).review;

/** 中文：复用正式 v2 整轮报告 fixture，确保多图表与诊断内容来自生产组件。 */
const sessionReview = {
  status: 'ready' as const,
  version: 2 as const,
  sourceCardCount:
    candidateSessionReviewReadyFixture.report.aggregate.totalCardCount,
  sourceCardIds:
    candidateSessionReviewReadyFixture.report.aggregate.includedCardIds,
  unreviewedCardIds:
    candidateSessionReviewReadyFixture.report.aggregate.excludedCardIds,
  result: candidateSessionReviewReadyFixture,
};

/** 中文：视觉验收只 mock 固定业务数据与无副作用回调，布局和交互仍由生产组件提供。 */
const reviewSectionProps = {
  session,
  activeCardId: 'storybook-review-boundary-card',
  activeCardHeaderContext: {
    order: 5,
    questionTitle:
      '如果核心推荐接口要从单机房演进到多机房容灾，你会如何制定迁移方案？',
  },
  candidateAnswerText:
    '多机房要先做数据复制，再通过 DNS 或网关切流，平时定期演练。可以先切少量读流量，确认没问题再逐步扩大；故障时切到备用机房。',
  cardReview,
  sessionReview,
  unboundAudioSegments: [],
  sttStatus: 'idle' as const,
  isInterviewerMode: false,
  showReviewPanel: true,
  showCandidateAnswerCard: false,
  showCardReviewCard: true,
  showSessionReviewCard: true,
  showCancelReview: false,
  isSessionReviewGenerating: false,
  visibleReviewProgress: undefined,
  sessionReviewOutcome: null,
  sessionReviewElapsedSeconds: 0,
  fallbackReviewProgress: {
    phase: 'generating_session' as const,
    completed: 0,
    total: 5,
  },
  sessionReviewAction: {
    visible: true,
    isGenerating: false,
    isCandidateNarrativeError: false,
    canGeneratePrimary: true,
    canGenerateSecondary: true,
    onGenerate: noop,
  },
  cardReviewAction: {
    visible: true,
    isGenerating: false,
    onGenerate: noop,
    onCancel: noop,
  },
  interviewerSessionReview: undefined,
  onOverlayAction: noop,
  onCloseReviewOutcome: noop,
  onRetryReview: noop,
} satisfies InterviewReplayReviewSectionsProps;

const ReviewBoundaryHierarchy = () => (
  <MemoryRouter
    initialEntries={['/interview/replay/storybook-review-boundary']}
  >
    <main className="review-boundary-preview">
      <header className="review-boundary-preview__intro">
        <p>视觉探索 · 03 单题与整轮复盘</p>
        <h1>先看问题与结论，再读图表证据</h1>
        <span>
          单题与整轮复盘沿用生产组件和数据。标题、结论与图表各有清晰层级；图表标题、说明和绘图区共用一块边界，原有图例配色不变。
        </span>
      </header>

      <section
        aria-label="单题与整轮复盘报告卡片"
        className="review-boundary-preview__report"
        data-review-report-story
      >
        <InterviewReplayReviewSections {...reviewSectionProps} />
      </section>
    </main>
  </MemoryRouter>
);

const meta = {
  title: 'Experimental/Review Boundary Hierarchy',
  component: ReviewBoundaryHierarchy,
  parameters: { layout: 'fullscreen' },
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
} satisfies Meta<typeof ReviewBoundaryHierarchy>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：查看生产单题和整轮报告卡片的层级处理，支持全局明暗主题切换。 */
export const ReducedRedundantDividers: Story = {};
