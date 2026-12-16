// 单题与整轮复盘连续滚动时的吸顶章节标题视觉验收 Story。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import type { InterviewSession } from 'shared/interview-replay/types';
import type { InterviewReplayReviewSectionsProps } from '../../InterviewReplayReviewSections';
import { InterviewReplayReviewSections } from '../../InterviewReplayReviewSections';
import { candidateCardReviewFixtures } from '../../reviewInsights/__storybooks__/singleCardReadyFixtures';

/** 中文：Story 复用真实回放页面要求的最小会话数据，不包含按钮或业务状态。 */
const session = {
  id: 'storybook-sticky-session',
  title: '后端架构面试回放',
  description: '复用真实复盘区域的视觉结构。',
  interviewer: 'Storybook',
  startedAt: 1735689600000,
  endedAt: 1735689600000,
  tags: ['storybook'],
  metadata: {},
} satisfies InterviewSession;

/** 中文：视觉 Story 的无副作用回调；真实按钮仍由业务组合组件创建。 */
const noop = () => undefined;

/** 中文：Story 复用的单卡正式结果，保持与生产业务面板相同的数据形状。 */
const cardReview = mergeCardReviewReady(
  {},
  {
    inputHash: 'storybook-sticky-card',
    inputCompleteness: 'with_candidate_answer',
    result: candidateCardReviewFixtures.medium.output,
    generatedAt: Date.now(),
  }
).review;

/** 中文：Story 复用的整轮正式结果元数据，模拟真实 session metadata.review。 */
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

/** 中文：浅深色验收外壳消费正式主题，内部复盘区域由生产组合组件渲染。 */
const ReplayReviewStickyFrame = ({
  children,
  mode = 'light',
}: {
  children: ReactNode;
  mode?: 'light' | 'dark';
}) => (
  <MemoryRouter initialEntries={['/interview/replay/storybook-sticky-session']}>
    <ThemeScope className="min-h-screen" preferences={{ accent: 'blue', mode }}>
      <div
        data-sticky-review-story
        className="min-h-screen bg-[var(--background)] p-4 text-[var(--foreground)]"
      >
        <div className="mx-auto max-w-5xl rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-3 shadow-2xl shadow-[var(--ui-panel-shadow)]">
          <div
            data-sticky-review-scroll-area
            className="h-[760px] overflow-y-auto custom-scrollbar minimal"
          >
            <div className="space-y-4 px-3 pb-8 pt-3">{children}</div>
          </div>
        </div>
      </div>
    </ThemeScope>
  </MemoryRouter>
);

/** 中文：正常态参数沿用真实回放页面的业务交付参数，Story 不自行组装动作。 */
const readyReviewSectionProps = {
  session,
  activeCardId: 'storybook-card-3',
  activeCardHeaderContext: {
    order: 3,
    questionTitle: '跨团队协作冲突处理',
  },
  candidateAnswerText: '我推动双方使用共同指标验收，试点后返工率下降约三成。',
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
    total: 0,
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

/** 中文：错误态保留生产错误分支，由生产代码创建重试和恢复按钮。 */
const errorReviewSectionProps = {
  ...readyReviewSectionProps,
  cardReview: {
    ...readyReviewSectionProps.cardReview,
    status: 'error' as const,
    error: {
      code: 'provider_error',
      message: '本次单题复盘生成失败，请重试。',
      retryable: true,
    },
  },
  sessionReview: {
    ...readyReviewSectionProps.sessionReview,
    status: 'error' as const,
    error: {
      code: 'provider_error',
      message: '本次整轮复盘生成失败，请重试。',
      retryable: true,
    },
  },
  onRestoreCardReview: noop,
  onRestoreSessionReview: noop,
} satisfies InterviewReplayReviewSectionsProps;

export const ReplayReviewStickySectionHeadersStory = ({
  mode,
}: {
  mode?: 'light' | 'dark';
}) => (
  <ReplayReviewStickyFrame mode={mode}>
    <InterviewReplayReviewSections {...readyReviewSectionProps} />
  </ReplayReviewStickyFrame>
);

export const ReplayReviewStickySectionHeadersErrorStory = () => (
  <ReplayReviewStickyFrame>
    <InterviewReplayReviewSections {...errorReviewSectionProps} />
  </ReplayReviewStickyFrame>
);

const meta = {
  component: ReplayReviewStickySectionHeadersStory,
  excludeStories: /.*Story$/,
  parameters: {
    layout: 'fullscreen',
  },
  tags: ['autodocs'],
  title: 'Renderer/Interview/ReplayReview/StickySectionHeaders',
} satisfies Meta<typeof ReplayReviewStickySectionHeadersStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ScrollableSections: Story = {
  args: { mode: 'light' },
};

export const ScrollableSectionsDark: Story = {
  args: { mode: 'dark' },
};

export const ErrorRecoverySections: Story = {
  render: () => <ReplayReviewStickySectionHeadersErrorStory />,
};
