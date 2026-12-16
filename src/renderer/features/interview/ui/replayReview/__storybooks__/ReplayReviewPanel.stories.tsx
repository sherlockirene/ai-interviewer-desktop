import type { Meta, StoryObj } from '@storybook/react-vite';
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review';
import { candidateCardReviewFixtures } from '../../reviewInsights/__storybooks__/singleCardReadyFixtures';

import { ReplayReviewPanel } from '../ReplayReviewPanel';

const meta = {
  title: 'Renderer/Components/InterviewReplay/ReplayReview/ReplayReviewPanel',
  component: ReplayReviewPanel,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-6">
        <div className="mx-auto max-w-4xl">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    cardReview: {
      status: 'ready',
      intent: '考察 React 性能优化边界',
      expectedCapabilities: ['React', '性能优化'],
      reviewFocus: '区分缓存计算结果和阻止组件重新渲染',
      priority: 'high',
      candidateAssessment: {
        correctness: 'partial',
        strengths: ['能说出 useMemo 用于缓存计算结果'],
        weaknesses: ['把 useMemo 误认为可以阻止所有重新渲染'],
        gapAnalysis: '实际回答遗漏了依赖数组变化和 memo/useCallback 的边界。',
        improvementAdvice: [
          '补充依赖变化时重新计算的解释',
          '对比 React.memo 的作用',
        ],
      },
    },
    sessionReview: {
      status: 'ready',
      result: {
        overallSummary: '本轮主要短板集中在性能优化边界和异步控制取舍。',
        capabilityThemes: ['React', '异步控制'],
        strengths: ['能快速识别常见 API'],
        weaknesses: ['边界条件和取舍表达不足'],
        priorityCards: [
          {
            cardId: 'card-1',
            reason: '这张卡暴露了 React 性能优化概念边界不清。',
            reviewFocus: '复习 useMemo、useCallback、React.memo 的差异',
            priority: 'high',
          },
        ],
        nextStudyPlan: ['整理 React 性能优化 API 对比表'],
      },
    },
  },
} satisfies Meta<typeof ReplayReviewPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

const candidateV2Ready = mergeCardReviewReady(
  {},
  {
    inputHash: 'storybook-candidate-v2',
    inputCompleteness: 'with_candidate_answer',
    result: candidateCardReviewFixtures.medium.output,
    generatedAt: Date.now(),
  }
).review;

/** 真实经过 v2 metadata、Display adapter 和业务面板接线的单卡复盘验收入口。 */
export const CandidateV2BusinessReady: Story = {
  args: {
    cardHeaderAction: <button type="button">重新生成</button>,
    cardReview: candidateV2Ready,
    sessionReview: undefined,
    showSessionSection: false,
  },
};

export const Ready: Story = {};

/** 验证通用 Primitives 能将模型返回的对象数组渲染为表格。 */
export const StructuredSessionFields: Story = {
  args: {
    sessionReview: {
      status: 'ready',
      result: {
        overallSummary: '本轮复盘包含结构化能力主题和学习计划。',
        capabilityThemes: [
          {
            themeName: '系统架构设计',
            strengths: ['高并发处理'],
            weaknesses: ['方案细节不足'],
          },
        ],
        strengths: ['能快速识别核心问题'],
        weaknesses: ['容量估算表达不完整'],
        priorityCards: [],
        nextStudyPlan: [
          {
            planType: '技术学习',
            goals: ['补齐容量规划'],
            resources: ['官方文档', '压测报告'],
          },
        ],
      },
    },
  },
};

export const Generating: Story = {
  args: {
    cardReview: {
      status: 'generating',
    },
    sessionReview: {
      status: 'generating',
    },
  },
};

export const ErrorState: Story = {
  args: {
    cardReview: {
      status: 'error',
      error: {
        code: 'invalid_replay_card_review',
        message: '模型未生成有效的单卡复盘，请重试或更换模型。',
        retryable: true,
      },
    },
    cardRecoveryActions: {
      retry: <button type="button">重试</button>,
      restore: <button type="button">返回空态</button>,
    },
    sessionReview: undefined,
    showSessionSection: false,
  },
};

/** 真实经过本轮复盘业务面板的错误态；与单卡错误态分开验收，避免视觉示例叠加。 */
export const SessionErrorState: Story = {
  args: {
    cardReview: undefined,
    sessionReview: {
      status: 'error',
      error: {
        code: 'invalid_replay_session_review',
        message: '模型未生成有效的本轮复盘，请重试或更换模型。',
        retryable: true,
      },
    },
    sessionRecoveryActions: {
      retry: <button type="button">重试</button>,
      restore: <button type="button">返回空态</button>,
    },
    showCardSection: false,
  },
};

export const WithoutCandidateAnswer: Story = {
  args: {
    cardReview: {
      status: 'ready',
      intent: '考察缓存边界',
      expectedCapabilities: ['React'],
      reviewFocus: '复习缓存计算与渲染控制的区别',
      priority: 'medium',
    },
    sessionReview: undefined,
  },
};

export const Empty: Story = {
  args: {
    cardReview: undefined,
    sessionReview: undefined,
  },
};
