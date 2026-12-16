import { createPortal } from 'react-dom';
// 中文：设置页保留同一历史入口，仅复用公共导航，不提供历史重试接口。
import { useNavigate } from 'react-router-dom';
import { runNotificationNavigation } from 'renderer/application/domain/notification/core/notificationNavigation';
import { openNotificationSession } from 'renderer/application/domain/notification/core/notificationSessionNavigation';
import { resolveWebPurchaseUrl } from 'renderer/application/domain/notification/mappings/shared/notificationActionUrls';
import type { NotificationActionId } from 'renderer/application/domain/notification/types/notificationTypes';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { useNotificationState } from 'renderer/features/interview/hooks/useNotificationState';
import { NotificationHistoryControl } from 'renderer/features/interview/ui/NotificationHistoryControl';
import {
  NotificationHost,
  type NotificationHostActionInput,
} from 'renderer/shared/ui/NotificationHost/NotificationHost';

/** 中文：设置页只执行安全导航动作，不展示无法在设置上下文执行的重试动作。 */
const SETTINGS_NAVIGATION_ACTIONS = new Set<NotificationActionId>([
  'go_login',
  'open_settings',
  'open_web_purchase',
  'contact_support',
  'open_session',
]);

export function SettingsNotificationControl() {
  const state = useNotificationState();
  const navigate = useNavigate();
  // 中文：通知正文始终可见；设置页不执行的操作仅在展示副本隐藏。
  const visibleMessages = state.messages.map(message => ({
    ...message,
    action:
      message.action && SETTINGS_NAVIGATION_ACTIONS.has(message.action.id)
        ? message.action
        : undefined,
    secondaryAction:
      message.secondaryAction &&
      SETTINGS_NAVIGATION_ACTIONS.has(message.secondaryAction.id)
        ? message.secondaryAction
        : undefined,
  }));
  const handleAction = (input: NotificationHostActionInput) => {
    const activeMessage = state.messages.find(
      item => item.id === input.messageId
    );
    const record =
      activeMessage ?? state.history.find(item => item.id === input.messageId);
    const action = [record?.action, record?.secondaryAction].find(
      item => item?.id === input.actionId
    );
    if (!action || !SETTINGS_NAVIGATION_ACTIONS.has(action.id)) return;

    if (action.id !== 'open_session') state.markRead(input.messageId);
    const didNavigate = runNotificationNavigation(action, {
      openSettings: target =>
        navigate('/settings', { state: { settingsTarget: target } }),
      openSession: sessionId => {
        const service = getInterviewReplayRuntime().service;
        void openNotificationSession(sessionId, {
          selectSession: id => service.selectSession(id),
          getViewState: () => service.getViewState(),
          onUnavailable: () =>
            getNotificationRuntime().center.notify({
              level: 'warning',
              code: 'notification_session_unavailable',
              message: '关联会话不可用，可能已被删除。',
              messageTranslation: { key: 'sessionUnavailable' },
            }),
        }).then(opened => {
          if (opened) {
            state.markRead(input.messageId);
            if (activeMessage) state.dismiss(input.messageId);
            navigate('/');
          }
        });
      },
      openExternal: url => {
        void window.App?.external.openExternal(url);
      },
      contactSupport: () => navigate('/about'),
      purchaseUrl:
        input.actionId === 'open_web_purchase' ? resolveWebPurchaseUrl() : null,
    });
    if (activeMessage && didNavigate && action.id !== 'open_session')
      state.dismiss(input.messageId);
  };

  return (
    <>
      <NotificationHistoryControl {...state} onAction={handleAction} />
      {createPortal(
        <NotificationHost
          messages={visibleMessages}
          isInterviewBusy={false}
          onDismiss={state.dismiss}
          onAction={handleAction}
          onPauseAutoDismiss={state.pauseAutoDismiss}
          onResumeAutoDismiss={state.resumeAutoDismiss}
          onVisibleMessagesChange={state.setVisibleMessages}
        />,
        document.body
      )}
    </>
  );
}
