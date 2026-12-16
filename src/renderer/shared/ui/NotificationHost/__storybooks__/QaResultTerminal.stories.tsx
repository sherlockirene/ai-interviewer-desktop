// 中文：QA 完整度和真实终止原因均展示生产公共通知，不维护另一套文案。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { mapAiTaskTerminalNotification } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { NotificationHost } from '../NotificationHost';

const meta = {
  title: 'Renderer/Components/NotificationHost/QA Result Terminal',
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

/** 中文：以公共终态构造展示数据；补充通知 ID/时间而不改写生产文案。 */
const terminalStory = (
  /** 中文：该场景的完整度、真实错误或保存状态。 */
  patch: Partial<AiTaskUserFacingTerminalEvent>
): Story => {
  const notification = mapAiTaskTerminalNotification({
    scope: {
      sessionId: 'story',
      taskType: 'interview-answer',
      requestId: 'qa-result',
    },
    status: 'partial',
    hasUsableResult: true,
    persistence: 'succeeded',
    occurredAt: '2026-10-02T00:00:00Z',
    ...patch,
  });
  return {
    args: {
      messages: notification
        ? [
            {
              ...notification,
              ttlMs: notification.ttlMs ?? null,
              dedupeKey: notification.dedupeKey ?? 'qa-result',
              id: 'qa-result',
              createdAt: 1,
            },
          ]
        : [],
    },
  };
};

export const Complete: Story = terminalStory({ status: 'completed' });
export const IncompleteContent: Story = terminalStory({});
export const TimeoutWithContent: Story = terminalStory({
  failure: {
    origin: 'lifecycle',
    category: 'timeout',
    cause: { code: 'timeout' },
  },
});
export const NetworkWithContent: Story = terminalStory({
  failure: {
    origin: 'provider',
    category: 'network',
    cause: { reason: 'network_error' },
  },
});
export const UserCancelledWithContent: Story = terminalStory({
  failure: {
    origin: 'lifecycle',
    category: 'cancelled',
    cause: { code: 'cancelled' },
  },
});
export const EmptyResult: Story = terminalStory({
  status: 'failed',
  hasUsableResult: false,
  persistence: 'not_required',
  failure: {
    origin: 'task_contract',
    category: 'invalid_result',
    cause: { code: 'invalid_ai_result' },
  },
});
export const PersistenceFailed: Story = terminalStory({
  status: 'persistence_failed',
  persistence: 'failed',
});
