// 真实单题评分分区接线后的 Ready、部分、生成、过期和错误状态。

import type { Meta, StoryObj } from '@storybook/react-vite';
import type { InterviewerAssessmentMetadata } from 'renderer/application/domain/replay/interviewerReview/types';
import { interviewerCardAssessmentFixtures } from '../../reviewInsights/__storybooks__/singleCardReadyFixtures';
import { InterviewerCardAssessmentSection } from '../InterviewerCardAssessmentSection';

const fixture = interviewerCardAssessmentFixtures.medium;
const dimensions = fixture.output.assessment.dimensions;

/** 将已批准的生产 fixture 包装成卡片持久化的 v2 metadata。 */
const buildReadyAssessment = (): InterviewerAssessmentMetadata => ({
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
});

const nextQuestionDraft = {
  status: 'ready' as const,
  sourceCardId: 'card-1',
  ...fixture.output.nextQuestion,
  createdAt: 10,
  updatedAt: 10,
};

const meta = {
  title: 'Renderer/Interview/SingleCardProduction/Interviewer',
  component: InterviewerCardAssessmentSection,
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-5">
        <div className="mx-auto max-w-4xl rounded-lg border border-white/8 bg-zinc-900/72 p-4">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    assessment: buildReadyAssessment(),
    nextQuestionDraft,
    cardHeaderAction: (
      <button className="rounded border px-2 py-1 text-xs" type="button">
        重新评分
      </button>
    ),
    onCancelNextQuestion: () => undefined,
    onConfirmNextQuestion: () => undefined,
    onRegenerateNextQuestion: () => undefined,
  },
} satisfies Meta<typeof InterviewerCardAssessmentSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const BriefDraft: Story = {
  args: {
    nextQuestionDraft: {
      ...nextQuestionDraft,
      questionText: '如何处理并发缓存？',
      referenceAnswer: {
        summary: '兼顾安全和性能。',
        keyPoints: ['线程安全性', '性能损耗'],
        explanation: '选择合适的锁。',
      },
    },
  },
};

export const MissingDraft: Story = {
  args: {
    nextQuestionDraft: undefined,
  },
};

export const ConfirmedDraft: Story = {
  args: {
    nextQuestionDraft: {
      ...nextQuestionDraft,
      status: 'confirmed',
      confirmedCardId: 'card-2',
      updatedAt: 20,
    },
  },
};

export const Generating: Story = {
  args: {
    assessment: { version: 2, status: 'generating', updatedAt: 11 },
    nextQuestionDraft: {
      status: 'generating',
      sourceCardId: 'card-1',
      createdAt: 11,
      updatedAt: 11,
    },
  },
};

export const Stale: Story = {
  args: {
    assessment: { ...buildReadyAssessment(), status: 'stale' },
  },
};

export const Incomplete: Story = {
  args: {
    assessment: (() => {
      const assessment = structuredClone(buildReadyAssessment());
      if (assessment.result?.dimensions) {
        assessment.result.dimensions.clarity = undefined;
      }
      assessment.scoreProfile = undefined;
      assessment.scoringCompleteness = {
        completed: 4,
        expected: 5,
        ratio: 0.8,
      };
      assessment.insightCompleteness = {
        completed: 23,
        expected: 29,
        ratio: 23 / 29,
      };
      return assessment;
    })(),
  },
};

export const ErrorState: Story = {
  args: {
    assessment: {
      version: 2,
      status: 'error',
      updatedAt: 12,
      error: {
        code: 'invalid_interviewer_assessment',
        message: '模型未生成有效评分，请重试或更换模型。',
        retryable: true,
      },
    },
    nextQuestionDraft: {
      status: 'error',
      sourceCardId: 'card-1',
      createdAt: 12,
      updatedAt: 12,
      error: {
        code: 'invalid_next_question_draft',
        message: '下一题生成失败，可以单独重试。',
        retryable: true,
      },
    },
  },
};
