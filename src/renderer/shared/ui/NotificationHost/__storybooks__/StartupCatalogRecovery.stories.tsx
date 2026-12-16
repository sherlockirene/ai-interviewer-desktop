// 中文：使用正式映射展示启动目录刷新和配置恢复错误，不另写提示文案。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { mapErrorToNotification } from 'renderer/application/domain/notification/mappings/shared/notificationMappings';
import { NotificationHost } from '../NotificationHost';

const meta = {
  title: 'Renderer/Components/NotificationHost/Startup Catalog Recovery',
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

/** 中文：场景仅转换公开错误摘要，复用生产通知和设置定位。 */
const notificationStory = (
  /** 中文：瞬时目录刷新失败或确定的配置恢复失败。 */
  refreshFailed: boolean
): Story => ({
  render: args => {
    const notification = mapErrorToNotification({
      source: 'ai',
      error: refreshFailed
        ? { code: 'retryable', reason: 'model_catalog_refresh_failed' }
        : { code: 'provider_not_configured' },
      capabilityContext: {
        domain: 'embedding',
        providerId: 'ollama',
        providerDisplayName: 'Ollama',
        source: 'byok',
        serviceId: 'embedding',
      },
    }).notification;
    return (
      <NotificationHost
        {...args}
        messages={
          notification
            ? [
                {
                  ...notification,
                  id: 'startup-catalog',
                  ttlMs: null,
                  dedupeKey: notification.dedupeKey ?? 'startup-catalog',
                  createdAt: 1,
                },
              ]
            : []
        }
      />
    );
  },
});

export const TemporaryConnectionFailure = notificationStory(true);
export const SelectedModelUnavailable = notificationStory(false);
export const Ready: Story = {};
