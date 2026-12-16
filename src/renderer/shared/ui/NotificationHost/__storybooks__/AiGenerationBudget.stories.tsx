// 中文：预算错误与长度终态使用生产通知映射，避免 Storybook 另写一套文案。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { mapAiTaskTerminalNotification } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import { NotificationHost } from '../NotificationHost';

const meta = {
  title: 'Renderer/Components/NotificationHost/AI Generation Budget',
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
/** 中文：输入生产公共终态，只补齐通知 ID 与展示时间。 */
const terminalStory = (
  code: string,
  usable = false,
  reason?: string
): Story => {
  const notification = mapAiTaskTerminalNotification({
    scope: {
      sessionId: 'story',
      taskType: 'interview-answer',
      requestId: 'budget-story',
    },
    status: usable ? 'partial' : 'failed',
    hasUsableResult: usable,
    persistence: 'not_required',
    occurredAt: '2026-10-02T00:00:00Z',
    failure: {
      origin: 'provider',
      category: 'configuration',
      code,
      reason,
      cause: {},
    },
  });
  return {
    args: {
      messages: notification
        ? [
            {
              ...notification,
              ttlMs: notification.ttlMs ?? null,
              dedupeKey: notification.dedupeKey ?? 'budget-story',
              id: 'budget-story',
              createdAt: 1,
            },
          ]
        : [],
    },
  };
};
export const InputTooLarge: Story = terminalStory('ai_context_budget_exceeded');
export const UnsupportedLimit: Story = terminalStory(
  'capability_unavailable',
  false,
  'generation_limit_unsupported'
);
export const LengthWithUsableResult: Story = terminalStory(
  'ai_generation_limit_reached',
  true
);
export const LengthWithoutUsableResult: Story = terminalStory(
  'ai_generation_limit_reached'
);
