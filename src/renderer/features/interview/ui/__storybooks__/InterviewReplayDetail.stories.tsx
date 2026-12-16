// Storybook stories for InterviewReplayDetail with pending STT capture states.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { InterviewReplayDetail } from '../InterviewReplayDetail';

const baseSession = {
  id: 'session-1',
  title: '后端架构面试回放',
  description: '聚焦服务端鉴权与计费链路',
  interviewer: 'Mock Interviewer',
  startedAt: 1735689600000,
  endedAt: null,
  tags: ['backend', 'auth', 'billing'],
  metadata: {},
};

const baseOverlayState = {
  status: 'idle' as const,
  stt: { status: 'listening' as const },
  ai: { status: 'idle' as const },
  pendingQuestion: {
    text: '如何设计一个幂等的 settle/report 链路？',
    source: 'stt' as const,
    timestamp: 1735689600000,
  },
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
};

const reviewOverlayState = {
  ...baseOverlayState,
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'useMemo 的依赖数组变化时会发生什么？',
        answer: {
          summary: '依赖变化时会重新计算缓存值。',
          keyPoints: ['依赖比较', '重新计算', '避免陈旧值'],
          explanation: 'React 会比较依赖数组，并在变化时执行 factory。',
        },
        candidateAnswerText: '依赖变化时缓存会失效并重新计算。',
        isActive: true,
        review: {
          status: 'ready' as const,
          intent: '考察 React 缓存失效边界。',
          expectedCapabilities: ['解释依赖比较', '说明重新计算条件'],
          reviewFocus: '补齐依赖数组变化后的行为。',
          priority: 'medium' as const,
        },
      },
    ],
    activeCardId: 'card-1',
    totalCount: 1,
    hasMore: false,
  },
};

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayDetail',
  component: InterviewReplayDetail,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="mx-auto h-[760px] w-full max-w-[920px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    session: baseSession,
    overlayViewState: baseOverlayState,
    isAlwaysOnTop: false,
    pendingSttState: 'capturing',
    pendingSttAudioLevel: 0.48,
    pendingSttSpeechActive: true,
    pendingSttWindowBufferedSec: 22,
    pendingSttWindowDurationSec: 60,
    cardQuery: '',
    onCardQueryChange: () => {},
    onOverlayAction: () => {},
    onUpdateSession: () => {},
  },
} satisfies Meta<typeof InterviewReplayDetail>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Capturing: Story = {};

export const SilenceBand: Story = {
  args: {
    pendingSttAudioLevel: 0.14,
    pendingSttSpeechActive: false,
    pendingSttWindowBufferedSec: 39,
  },
};

export const CommitRetry: Story = {
  args: {
    overlayViewState: {
      ...baseOverlayState,
      status: 'retryable_error',
    },
  },
};

export const ReviewCardsWithActions: Story = {
  args: {
    session: {
      ...baseSession,
      metadata: {
        review: {
          status: 'ready',
          result: {
            overallSummary: '整体回答方向正确，但边界说明需要更完整。',
            capabilityThemes: ['React 缓存', '工程表达'],
            strengths: ['能识别缓存失效'],
            weaknesses: ['缺少依赖比较细节'],
            priorityCards: [],
            nextStudyPlan: ['补充 useMemo 依赖变化案例'],
          },
        },
      },
    },
    overlayViewState: reviewOverlayState,
    onGenerateSessionReview: () => undefined,
  },
};

/** 标准 QA 在思考过程展开与收起之间自然改变高度。 */
export const ShortAnswerWithReasoning: Story = {
  args: {
    ...ReviewCardsWithActions.args,
    overlayViewState: {
      ...reviewOverlayState,
      cards: {
        ...reviewOverlayState.cards,
        all: reviewOverlayState.cards.all.map(card => ({
          ...card,
          answer: {
            ...card.answer,
            reasoning: Array.from(
              { length: 8 },
              () =>
                '先比较依赖数组中的值，再判断是否重新计算；同时检查闭包与引用稳定性。'
            ).join('\n\n'),
          },
        })),
      },
    },
  },
};

/** 长答案超过工作区上限后只在 QA 内滚动。 */
export const LongQaAnswer: Story = {
  args: {
    ...ReviewCardsWithActions.args,
    overlayViewState: {
      ...reviewOverlayState,
      cards: {
        ...reviewOverlayState.cards,
        all: reviewOverlayState.cards.all.map(card => ({
          ...card,
          answer: {
            ...card.answer,
            explanation: Array.from(
              { length: 32 },
              (_, index) =>
                `### 验证步骤 ${index + 1}\n\nReact 使用 Object.is 逐项比较依赖。依赖变化时重新执行 factory，未变化时复用上次缓存。请结合状态更新、对象引用和闭包说明实际行为。`
            ).join('\n\n'),
          },
        })),
      },
    },
  },
};

export const CompletingCardReviews: Story = {
  args: {
    overlayViewState: reviewOverlayState,
    reviewStatus: 'generating',
    reviewProgress: {
      phase: 'reviewing_cards',
      completed: 1,
      total: 3,
      currentCardIndex: 2,
    },
    onCancelReviewGeneration: () => {},
  },
};

export const CompletingAudioTranscripts: Story = {
  args: {
    overlayViewState: reviewOverlayState,
    reviewStatus: 'generating',
    reviewProgress: {
      phase: 'transcribing_audio',
      completed: 1,
      total: 3,
      currentCardIndex: 2,
    },
    onCancelReviewGeneration: () => {},
  },
};

export const GeneratingSessionReview: Story = {
  args: {
    overlayViewState: reviewOverlayState,
    reviewStatus: 'generating',
    reviewProgress: {
      phase: 'generating_session',
      completed: 3,
      total: 3,
    },
    onCancelReviewGeneration: () => {},
  },
};

export const ReviewFailed: Story = {
  args: {
    overlayViewState: reviewOverlayState,
    reviewStatus: 'error',
  },
};

const emptyInterviewerOverlayState = {
  ...baseOverlayState,
  interviewMode: 'interviewer' as const,
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
};

export const FirstQuestionIdle: Story = {
  args: {
    overlayViewState: emptyInterviewerOverlayState,
    firstQuestionStatus: 'idle',
    onGenerateFirstQuestion: () => undefined,
  },
};

export const FirstQuestionGenerating: Story = {
  args: {
    overlayViewState: emptyInterviewerOverlayState,
    firstQuestionStatus: 'generating',
    onGenerateFirstQuestion: () => undefined,
  },
};

export const FirstQuestionError: Story = {
  args: {
    overlayViewState: emptyInterviewerOverlayState,
    firstQuestionStatus: 'error',
    firstQuestionErrorMessage:
      '没有可用的简历、岗位或知识库内容，请至少填写一个出题方向。',
    onGenerateFirstQuestion: () => undefined,
  },
};
