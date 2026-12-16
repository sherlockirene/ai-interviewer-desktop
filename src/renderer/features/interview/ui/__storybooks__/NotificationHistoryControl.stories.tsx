// 中文：正式通知中心、计时器、Quick Control 和历史组件的接线验收故事。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { QuickControls } from 'renderer/features/stt';
import { NotificationHost } from 'renderer/shared/ui/NotificationHost/NotificationHost';
import { NotificationHistoryControl } from '../NotificationHistoryControl';

function RuntimePreview() {
  const { t } = useTranslation('common');
  const [center] = useState(() => new NotificationCenter());
  const [state, setState] = useState(() => center.getState());
  const [feedback, setFeedback] = useState('');
  const [quickControlsCollapsed, setQuickControlsCollapsed] = useState(true);
  const unreadCount = state.history.filter(item => !item.read).length;
  useEffect(() => {
    const unsubscribe = center.subscribe(setState);
    return () => {
      unsubscribe();
      center.clear();
    };
  }, [center]);
  const visible = useCallback(
    (ids: readonly string[]) => center.setVisibleMessages(ids),
    [center]
  );
  const action = (input: { messageId: string; actionId: string }) => {
    center.markRead(input.messageId);
    setFeedback(`已收到设置导航：${input.actionId}（不修改真实设置）`);
  };
  return (
    <main className="relative h-screen bg-zinc-900 p-8 text-zinc-200">
      <h1 className="text-lg">通知正式接线验收</h1>
      <p className="mt-3 text-sm text-zinc-400">
        发送提示后，收起触点显示未读状态；展开后可从铃铛查看历史和数量。
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          className="rounded-lg border border-zinc-600 px-3 py-2"
          onClick={() =>
            center.notify({
              level: 'success',
              code: 'preview_saved',
              message: '设置已保存。本提示收起后仍可在通知历史中查看。',
              ttlMs: 5000,
            })
          }
        >
          发送短提示
        </button>
        <button
          type="button"
          className="rounded-lg border border-zinc-600 px-3 py-2"
          onClick={() =>
            center.notify({
              level: 'warning',
              code: 'preview_settings',
              message:
                '模型目录暂时无法刷新，已保留原有选择。请检查服务地址后重试。',
              capabilityContext: {
                domain: 'embedding',
                providerId: 'ollama',
                providerDisplayName: 'Ollama',
                source: 'byok',
                normalizedReason: 'model_catalog_refresh_failed',
              },
              action: {
                id: 'open_settings',
                label: '检查服务设置',
                settingsTarget: {
                  section: 'provider',
                  domain: 'embedding',
                  providerId: 'ollama',
                },
              },
            })
          }
        >
          发送设置提醒
        </button>
      </div>
      <output className="mt-5 block text-sm">{feedback}</output>
      <QuickControls
        collapsedAttentionLabel={
          unreadCount > 0
            ? t('notificationInbox.unreadCount', { count: unreadCount })
            : undefined
        }
        isCollapsed={quickControlsCollapsed}
        onCollapsedChange={setQuickControlsCollapsed}
        audioDevices={[]}
        opacityPercent={100}
        isAlwaysOnTop={false}
        onAudioDeviceSelect={() => {}}
        onRefreshAudioDevices={() => {}}
        onOpacityChange={() => {}}
        onToggleAlwaysOnTop={() => {}}
        trailingControl={
          <NotificationHistoryControl
            history={state.history}
            markRead={id => center.markRead(id)}
            markAllRead={() => center.markAllRead()}
            clearHistory={() => center.clearHistory()}
            onAction={action}
          />
        }
      />
      <NotificationHost
        messages={state.messages}
        isInterviewBusy={false}
        onDismiss={id => center.dismiss(id)}
        onAction={action}
        onVisibleMessagesChange={visible}
        onPauseAutoDismiss={(id, reason) => center.pauseAutoDismiss(id, reason)}
        onResumeAutoDismiss={(id, reason) =>
          center.resumeAutoDismiss(id, reason)
        }
      />
    </main>
  );
}

const meta = {
  title: 'Components/Notifications/RuntimeIntegration',
  component: RuntimePreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof RuntimePreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SharedCenter: Story = {};
