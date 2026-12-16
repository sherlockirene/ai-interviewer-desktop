// 中文：通知历史导出格式。
import type { NotificationHistoryRecord } from '../types/notificationTypes';

/** 中文：将安全历史转换为所选文件格式。 */
export function serializeNotificationHistory(
  /** 中文：通知中心安全历史快照。 */ history: readonly NotificationHistoryRecord[],
  /** 中文：用户选定的文件格式。 */ format: 'text' | 'json'
): string {
  if (format === 'json') return JSON.stringify(history, null, 2);
  return history
    .map(
      item =>
        `[${new Date(item.createdAt).toLocaleString()}] ${item.level} (${item.code})\n${item.message}\n`
    )
    .join('\n');
}
