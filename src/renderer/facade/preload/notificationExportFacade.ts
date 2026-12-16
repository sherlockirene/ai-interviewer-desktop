import { serializeNotificationHistory } from 'renderer/application/domain/notification/core/notificationHistoryExport';
// 中文：通过受限的预加载桥请求保存通知文件。
import type { NotificationHistoryRecord } from 'renderer/application/domain/notification/types/notificationTypes';

/** 中文：导出安全历史；桥接不可用时反馈失败。 */
export async function saveNotificationHistoryExport(
  /** 中文：通知中心历史快照。 */ history: readonly NotificationHistoryRecord[],
  /** 中文：用户选定格式。 */ format: 'text' | 'json'
): Promise<'saved' | 'cancelled' | 'failed'> {
  try {
    return await window.App.notificationExport.save({
      format,
      contents: serializeNotificationHistory(history, format),
    });
  } catch {
    return 'failed';
  }
}
