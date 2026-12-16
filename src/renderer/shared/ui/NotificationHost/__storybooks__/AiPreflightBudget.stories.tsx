// 中文：请求前预算失败复用生产通知映射，展示各约束来源。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { AiContextBudgetError } from 'lib/ai/context/aiContextBudgetError';
import type { AiRequestResourcePolicy } from 'lib/ai/types';
import { mapAiTaskTerminalNotification } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import { NotificationHost } from '../NotificationHost';

const meta = {
  title: 'Renderer/Components/NotificationHost/AI Preflight Budget',
  component: NotificationHost,
  args: {
    messages: [],
    isInterviewBusy: false,
    onDismiss: () => undefined,
    onAction: () => undefined,
    onPauseAutoDismiss: () => undefined,
    onResumeAutoDismiss: () => undefined,
  },
} satisfies Meta<typeof NotificationHost>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：只组装示例资源策略，错误和消息由生产模块生成。 */
const budgetStory = (
  /** 中文：触发失败的冻结窗口和生成额度。 */
  policy: AiRequestResourcePolicy
): Story => {
  const notification = mapAiTaskTerminalNotification({
    scope: {
      taskType: 'interview-context-resume',
      requestId: 'budget-story',
      target: 'resume',
    },
    status: 'failed',
    hasUsableResult: false,
    persistence: 'not_required',
    occurredAt: '2026-10-02T00:00:00Z',
    failure: {
      code: 'ai_context_budget_exceeded',
      origin: 'task_contract',
      category: 'invalid_result',
      cause: new AiContextBudgetError(
        9000,
        8192,
        policy,
        'complete_request_text'
      ),
    },
  });
  return {
    args: {
      messages: notification
        ? [
            {
              ...notification,
              id: 'budget-story',
              createdAt: 1,
              ttlMs: null,
              dedupeKey: 'budget-story',
            },
          ]
        : [],
    },
  };
};

export const NoError: Story = {};
export const Processing: Story = { args: { isInterviewBusy: true } };
export const InputBudget: Story = budgetStory({
  maxOutputTokens: 8192,
  inputBudgetTokens: 8192,
  contextWindowLimitTokens: 131072,
});
export const CustomWindow: Story = budgetStory({
  maxOutputTokens: 8192,
  contextWindowTokens: 16640,
});
export const ModelWindow: Story = budgetStory({
  maxOutputTokens: 8192,
  contextWindowLimitTokens: 16640,
});
