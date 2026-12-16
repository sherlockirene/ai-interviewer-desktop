// NotificationHost renders non-modal banner and toast surfaces for MainScreen.
import { createI18nTextProxy } from 'i18n/proxyText';
import { useEffect } from 'react';
import type {
  NotificationActionId,
  NotificationMessage,
} from 'renderer/application/domain/notification/types/notificationTypes';
import { NotificationList } from './notificationHost/NotificationList';
import { useNotificationActions } from './notificationHost/useNotificationActions';

export type NotificationHostActionInput = {
  /** 中文：被点击的活动通知或历史记录标识。 */
  messageId: string;
  /** 中文：点击的通知动作标识；由页面容器按能力安全分发。 */
  actionId: NotificationActionId;
};

export interface NotificationHostProps {
  messages: NotificationMessage[];
  currentSessionId?: string | null;
  isInterviewBusy: boolean;
  onDismiss: (id: string) => void;
  onAction: (input: NotificationHostActionInput) => void;
  onPauseAutoDismiss: (id: string, reason?: string) => void;
  onResumeAutoDismiss: (id: string, reason?: string) => void;
  /** 中文：仅报告真正显示的通知，排队提示不得提前计时。 */
  onVisibleMessagesChange?: (ids: readonly string[]) => void;
}

const MAX_TOAST_COUNT = 2;
const MAX_BANNER_COUNT = 3;

const NOTIFICATION_HOST_TEXT_FALLBACK = {
  close: 'Close notification',
  overflowSuffix: ' notifications',
  hostAriaLabel: 'Notification host',
  bannerAriaLabel: 'Inline notification banner',
  toastAriaLabel: 'Toast notifications',
  expand: 'Expand',
  collapse: 'Collapse',
  dismissAll: 'Dismiss all',
} as const;

const TEXT = createI18nTextProxy(
  'common',
  'notificationHost',
  NOTIFICATION_HOST_TEXT_FALLBACK
);

const isBannerMessage = (message: NotificationMessage): boolean =>
  message.ttlMs === null || message.level === 'fatal';

const isToastMessage = (
  message: NotificationMessage,
  bannerIds: ReadonlySet<string>
): boolean => !bannerIds.has(message.id);

const sortByCreatedAtDesc = (
  left: NotificationMessage,
  right: NotificationMessage
): number => {
  const time = right.createdAt - left.createdAt;
  if (time) return time;
  const leftOrder = /^notification_(\d+)$/.exec(left.id);
  const rightOrder = /^notification_(\d+)$/.exec(right.id);
  return leftOrder && rightOrder
    ? Number(rightOrder[1]) - Number(leftOrder[1])
    : 0;
};

/**
 * Renders low-distraction notifications with banner/toast split policies.
 */
export function NotificationHost({
  messages,
  currentSessionId,
  isInterviewBusy,
  onDismiss,
  onAction,
  onPauseAutoDismiss,
  onResumeAutoDismiss,
  onVisibleMessagesChange,
}: NotificationHostProps) {
  const bannerCandidates = messages
    .filter(message => isBannerMessage(message))
    .sort(sortByCreatedAtDesc);
  const visibleBanners = bannerCandidates.slice(0, MAX_BANNER_COUNT);
  const bannerIds = new Set(bannerCandidates.map(message => message.id));
  const bannerOverflowCount = Math.max(
    0,
    bannerCandidates.length - visibleBanners.length
  );
  const toastCandidates = messages
    .filter(message => isToastMessage(message, bannerIds))
    .sort(sortByCreatedAtDesc);

  const visibleToasts = isInterviewBusy
    ? visibleBanners.length > 0
      ? []
      : toastCandidates.slice(0, 1)
    : toastCandidates.slice(0, MAX_TOAST_COUNT);
  const overflowCount = isInterviewBusy
    ? 0
    : Math.max(0, toastCandidates.length - visibleToasts.length);
  const visibleKey = JSON.stringify([
    ...visibleBanners.map(message => message.id),
    ...visibleToasts.map(message => message.id),
  ]);
  useEffect(() => {
    onVisibleMessagesChange?.(JSON.parse(visibleKey));
  }, [visibleKey, onVisibleMessagesChange]);
  useEffect(
    () => () => onVisibleMessagesChange?.([]),
    [onVisibleMessagesChange]
  );
  const actions = useNotificationActions({
    onDismiss,
    onAction,
    onPauseAutoDismiss,
    onResumeAutoDismiss,
  });
  const overflow = (count: number) => `+${count}${TEXT.overflowSuffix}`;

  if (messages.length === 0) return null;

  return (
    <NotificationList
      visibleBanners={visibleBanners.map(message => ({
        ...message,
        action:
          message.action?.id === 'open_session' &&
          currentSessionId &&
          message.action.sessionId === currentSessionId
            ? undefined
            : message.action,
        secondaryAction:
          message.secondaryAction?.id === 'open_session' &&
          currentSessionId &&
          message.secondaryAction.sessionId === currentSessionId
            ? undefined
            : message.secondaryAction,
      }))}
      bannerOverflowCount={bannerOverflowCount}
      dismissableCount={bannerCandidates.length + toastCandidates.length}
      visibleToasts={visibleToasts.map(message => ({
        ...message,
        action:
          message.action?.id === 'open_session' &&
          currentSessionId &&
          message.action.sessionId === currentSessionId
            ? undefined
            : message.action,
        secondaryAction:
          message.secondaryAction?.id === 'open_session' &&
          currentSessionId &&
          message.secondaryAction.sessionId === currentSessionId
            ? undefined
            : message.secondaryAction,
      }))}
      overflowCount={overflowCount}
      text={{
        close: TEXT.close,
        overflow,
        hostAriaLabel: TEXT.hostAriaLabel,
        bannerAriaLabel: TEXT.bannerAriaLabel,
        toastAriaLabel: TEXT.toastAriaLabel,
        expand: TEXT.expand,
        collapse: TEXT.collapse,
        dismissAll: TEXT.dismissAll,
      }}
      dismiss={actions.dismiss}
      dismissBanners={() => {
        for (const message of bannerCandidates) onDismiss(message.id);
      }}
      dismissAll={() => {
        for (const message of [...bannerCandidates, ...toastCandidates])
          onDismiss(message.id);
      }}
      runAction={actions.runAction}
      pause={actions.pause}
      resume={actions.resume}
    />
  );
}
