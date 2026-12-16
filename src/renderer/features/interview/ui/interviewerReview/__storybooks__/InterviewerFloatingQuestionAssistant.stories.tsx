// 正式出题助手的独立组件状态，完整应用验收仍使用生产入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { InterviewerFloatingQuestionAssistant } from '../InterviewerFloatingQuestionAssistant';

const meta = {
  title:
    'Renderer/Components/InterviewReplay/InterviewerReview/FloatingQuestionAssistant',
  component: InterviewerFloatingQuestionAssistant,
  args: {
    draft: {
      status: 'ready',
      sourceCardId: 'card-1',
      origin: 'ai_recommendation',
      nextQuestionIntent: 'follow_up',
      questionText: '跨机房复制延迟超过容忍窗口时，你会如何切换？',
      rationale: '回答尚未说明复制延迟与回切边界。',
      evaluationFocus: ['切换条件', '回滚验证'],
      referenceAnswer: {
        summary: '先确定切换阈值与数据丢失容忍度，再验证复制延迟与回滚方案。',
        keyPoints: ['明确切换阈值', '验证回滚方案'],
        explanation: '根据业务容忍度确定切换条件，并演练恢复流程。',
      },
      createdAt: 1,
      updatedAt: 1,
    },
    onRegenerate: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof InterviewerFloatingQuestionAssistant>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Ready: Story = {};

/** 中文：首次生成尚无草稿时的等待反馈。 */
export const Generating: Story = {
  args: {
    draft: {
      status: 'generating',
      sourceCardId: 'card-1',
      createdAt: 1,
      updatedAt: 1,
    },
    onCancel: () => {},
  },
};

/** 中文：生成失败后保留可读错误。 */
export const Error: Story = {
  args: {
    draft: {
      status: 'error',
      sourceCardId: 'card-1',
      createdAt: 1,
      updatedAt: 1,
      error: {
        code: 'provider_error',
        message: '生成失败，请重试。',
        retryable: true,
      },
    },
  },
};
