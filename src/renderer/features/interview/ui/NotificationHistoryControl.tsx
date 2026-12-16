import { useState } from 'react';
// 中文：正式页面共用已确认的通知 UI，历史与操作由通知中心和容器提供。
import { useTranslation } from 'react-i18next';
import type { NotificationHistoryRecord } from 'renderer/application/domain/notification/types/notificationTypes';
import { saveNotificationHistoryExport } from 'renderer/facade/preload/notificationExportFacade';
import type { NotificationHostActionInput } from 'renderer/shared/ui/NotificationHost/NotificationHost';
import { NotificationInbox } from 'renderer/shared/ui/NotificationHost/NotificationInbox';
import type { NotificationInboxText } from 'renderer/shared/ui/NotificationHost/notificationInboxTypes';
import { resolveNotificationTranslation } from 'renderer/shared/ui/NotificationHost/resolveNotificationTranslation';

/** 中文：只读安全历史与已有动作端口，不拥有第二套通知状态。 */
interface NotificationHistoryControlProps {
  /** 中文：由唯一通知中心提供的安全记录。 */
  history: readonly NotificationHistoryRecord[];
  /** 中文：标记指定记录已读，不解决服务问题。 */
  markRead: (id: string) => void;
  /** 中文：批量标记，不收起活动提示。 */
  markAllRead: () => void;
  /** 中文：仅清空历史。 */
  clearHistory: () => void;
  /** 中文：交给既有动作分发，不创建请求。 */
  onAction: (input: NotificationHostActionInput) => void;
}

export function NotificationHistoryControl({
  history,
  markRead,
  markAllRead,
  clearHistory,
  onAction,
}: NotificationHistoryControlProps) {
  const { t, i18n } = useTranslation('common');
  const [exportFailed, setExportFailed] = useState(false);
  const label = (key: string) => t(`notificationInbox.${key}`);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const dateGroup = (
    /** 中文：通知发生的毫秒时间戳。 */ timestamp: number
  ): string => {
    const date = new Date(timestamp);
    if (date.toDateString() === today.toDateString()) return label('today');
    if (date.toDateString() === yesterday.toDateString())
      return label('yesterday');
    return date.toLocaleDateString(i18n.language);
  };
  const resolveNotificationText = (
    /** 中文：创建时的回退文案；旧版历史记录仍可正常显示。 */
    fallback: string,
    /** 中文：历史记录保存的稳定翻译键与安全参数。 */
    translation?: NotificationHistoryRecord['messageTranslation']
  ): string => resolveNotificationTranslation(translation, fallback);
  const resolveAction = (
    /** 中文：历史允许执行的安全导航动作。 */
    action: NotificationHistoryRecord['action']
  ): NotificationHistoryRecord['action'] =>
    action
      ? {
          ...action,
          label: resolveNotificationTranslation(
            action.labelTranslation,
            action.label
          ),
        }
      : undefined;
  const text: NotificationInboxText = {
    title: label('title'),
    open: label('open'),
    close: label('close'),
    all: label('all'),
    unread: label('unread'),
    markAllRead: label('markAllRead'),
    markRead: label('markRead'),
    clear: label('clear'),
    confirmClear: label('confirmClear'),
    cancel: label('cancel'),
    clearHint: label('clearHint'),
    emptyTitle: label('emptyTitle'),
    emptyDescription: label('emptyDescription'),
    readTitle: label('readTitle'),
    readDescription: label('readDescription'),
    retention: label('retention'),
    export: label('export'),
    exportText: label('exportText'),
    exportJson: label('exportJson'),
    unreadCount: count => t('notificationInbox.unreadCount', { count }),
    repeated: count => t('notificationInbox.repeated', { count }),
  };
  return (
    <NotificationInbox
      items={history.map(record => ({
        ...record,
        message: resolveNotificationText(
          record.message,
          record.messageTranslation
        ),
        title: label(`levels.${record.level}`),
        dateGroup: dateGroup(record.createdAt),
        timeLabel: new Date(record.createdAt).toLocaleTimeString(
          i18n.language,
          { hour: '2-digit', minute: '2-digit' }
        ),
        contextLabel: record.capabilityContext
          ? [
              record.capabilityContext.providerDisplayName ??
                record.capabilityContext.providerId,
              label(`domains.${record.capabilityContext.domain}`),
              record.capabilityContext.source === 'byok' ? 'BYOK' : 'Server',
            ].join(' / ')
          : undefined,
        // 中文：历史投影已过滤重试和授权，仅显示安全导航动作。
        action: resolveAction(record.action),
        secondaryAction: resolveAction(record.secondaryAction),
      }))}
      text={text}
      onMarkRead={markRead}
      onMarkAllRead={markAllRead}
      onClear={clearHistory}
      exportError={exportFailed ? label('exportFailed') : undefined}
      onExport={format => {
        setExportFailed(false);
        void saveNotificationHistoryExport(history, format).then(result =>
          setExportFailed(result === 'failed')
        );
      }}
      onAction={(messageId, action) =>
        onAction({ messageId, actionId: action.id })
      }
    />
  );
}
