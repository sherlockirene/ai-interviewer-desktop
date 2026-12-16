import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewerReviewPanel } from '../InterviewerReviewPanel';

const meta = {
  title:
    'Renderer/Components/InterviewReplay/InterviewerReview/InterviewerReviewPanel',
  component: InterviewerReviewPanel,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-6">
        <div className="mx-auto max-w-5xl">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    assessment: {
      status: 'ready',
      updatedAt: 20,
      result: {
        correctness: 'partial',
        score: 72,
        summary: '候选人理解 useMemo 基础用途，但边界说明不足。',
        strengths: ['能说明缓存昂贵计算'],
        weaknesses: ['缺少依赖变化和重新计算条件'],
        gapAnalysis: '回答覆盖了基础用途，遗漏缓存失效边界。',
        followUpAdvice: ['追问依赖数组变化', '追问与 React.memo 的区别'],
        capabilityScores: [
          {
            name: 'React 基础',
            score: 72,
            evidence: '能描述 useMemo 用于缓存计算结果。',
          },
        ],
        riskFlags: ['边界意识不足'],
        suggestedDecision: 'follow_up',
      },
    },
    nextQuestionDraft: {
      status: 'ready',
      sourceCardId: 'card-1',
      questionText: 'useMemo 的依赖数组变化时会发生什么？',
      referenceAnswer: {
        summary: '依赖变化时重新计算，依赖不变时复用缓存值。',
        keyPoints: ['依赖比较', '重新计算', '缓存更新'],
        explanation: 'React 会比较依赖数组，并在变化时重新执行计算函数。',
      },
      rationale: '继续考察缓存失效边界。',
      createdAt: 10,
      updatedAt: 10,
    },
    sessionReview: {
      status: 'ready',
      assessedCardIds: ['card-1'],
      unassessedCardIds: [],
      updatedAt: 30,
      result: {
        overallSummary: '候选人基础可用，但需要继续验证边界条件和工程实践。',
        dimensionSummary: [
          {
            name: 'React 基础',
            score: 72,
            evidence: '能解释常见 Hook 用途。',
          },
        ],
        strengths: ['表达清晰', '能快速抓住问题方向'],
        weaknesses: ['边界条件不足', '缺少工程实践例子'],
        hiringRecommendation: 'mixed',
        hiringRecommendationDetail:
          '整体表现合格，但建议继续验证工程细节和项目深度。',
        nextRoundAdvice: ['下一轮重点追问性能优化取舍和真实项目案例'],
      },
    },
  },
} satisfies Meta<typeof InterviewerReviewPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const PartialAssessment: Story = {
  args: {
    assessment: {
      status: 'ready',
      updatedAt: 21,
      result: {
        correctness: 'good',
        summary: '候选人回答覆盖了主要概念，但模型未返回可靠分数。',
        strengths: ['能说明核心场景'],
        weaknesses: ['缺少工程细节'],
        gapAnalysis: '',
        followUpAdvice: [],
        capabilityScores: [],
        riskFlags: [],
        suggestedDecision: 'follow_up',
      },
    },
    nextQuestionDraft: undefined,
    sessionReview: undefined,
  },
};

export const Generating: Story = {
  args: {
    assessment: { status: 'generating', updatedAt: 1 },
    nextQuestionDraft: {
      status: 'generating',
      sourceCardId: 'card-1',
      createdAt: 1,
      updatedAt: 1,
    },
    sessionReview: {
      status: 'generating',
      assessedCardIds: [],
      unassessedCardIds: [],
      updatedAt: 1,
    },
  },
};

export const CancelableAssessment: Story = {
  args: {
    assessment: { status: 'generating', updatedAt: 1 },
    nextQuestionDraft: {
      status: 'generating',
      sourceCardId: 'card-1',
      createdAt: 1,
      updatedAt: 1,
    },
    sessionReview: undefined,
    cardHeaderAction: (
      <button type="button" className="rounded border px-2 py-1 text-xs">
        取消生成
      </button>
    ),
  },
};

export const CancelableNextQuestionRegeneration: Story = {
  args: {
    nextQuestionDraft: {
      status: 'generating',
      sourceCardId: 'card-1',
      createdAt: 1,
      updatedAt: 1,
    },
    sessionReview: undefined,
    onCancelNextQuestion: () => undefined,
  },
};

export const AssessmentStale: Story = {
  args: {
    assessment: {
      status: 'stale',
      inputHash: 'previous-assessment-input',
      updatedAt: 40,
      result: {
        correctness: 'partial',
        score: 72,
        summary: '候选人回答已修改，当前展示的是修改前评分。',
        strengths: ['能说明缓存昂贵计算'],
        weaknesses: ['缺少依赖变化说明'],
        gapAnalysis: '需要重新生成以匹配最新回答。',
        followUpAdvice: ['重新生成评分'],
        capabilityScores: [],
        riskFlags: [],
        suggestedDecision: 'follow_up',
      },
    },
    nextQuestionDraft: undefined,
    sessionReview: undefined,
  },
};

export const SessionReviewStale: Story = {
  args: {
    assessment: undefined,
    nextQuestionDraft: undefined,
    sessionReview: {
      status: 'stale',
      assessedCardIds: ['card-1'],
      unassessedCardIds: [],
      updatedAt: 40,
      result: {
        overallSummary: '部分单题发生变化，当前展示的是上一版整轮评分。',
        dimensionSummary: [],
        strengths: ['表达清晰'],
        weaknesses: ['边界条件不足'],
        hiringRecommendation: 'mixed',
        nextRoundAdvice: ['重新生成整轮评分'],
      },
    },
  },
};

export const ErrorState: Story = {
  args: {
    onRegenerateNextQuestion: () => undefined,
    nextQuestionDraft: {
      status: 'error',
      sourceCardId: 'card-1',
      createdAt: 2,
      updatedAt: 2,
      error: {
        code: 'invalid_next_question_draft',
        message: '模型未生成有效的下一题草稿，请重试或更换模型。',
        retryable: true,
      },
    },
    sessionReview: {
      status: 'error',
      assessedCardIds: ['card-1'],
      unassessedCardIds: [],
      updatedAt: 2,
      error: {
        code: 'invalid_interviewer_session_review',
        message: '模型未生成有效的整轮评分，请重试或更换模型。',
        retryable: true,
      },
    },
  },
};

export const CandidateAnswerRequired: Story = {
  args: {
    assessment: {
      status: 'error',
      updatedAt: 2,
      error: {
        code: 'candidate_answer_required',
        message: '请先保存候选人的实际回答。保存回答后即可生成评分。',
        retryable: false,
      },
    },
    nextQuestionDraft: undefined,
    sessionReview: undefined,
  },
};

export const Empty: Story = {
  args: {
    assessment: undefined,
    nextQuestionDraft: undefined,
    sessionReview: undefined,
  },
};
