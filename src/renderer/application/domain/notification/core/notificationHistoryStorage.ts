// 中文：只存储通知历史快照；存储不可用不影响即时提示。
import type { NotificationHistoryRecord } from '../types/notificationTypes';

/** 中文：通知历史所需的本地存储能力。 */
export interface NotificationHistoryStorage {
  /** 中文：读取指定键的持久化数据。 */
  getItem(key: string): string | null;
  /** 中文：写入指定键的持久化数据。 */
  setItem(key: string, value: string): void;
}

const KEY = 'notification-history-v1';

/** 中文：读取历史，损坏或不可用时返回空列表。 */
export function loadNotificationHistory(
  storage?: NotificationHistoryStorage
): NotificationHistoryRecord[] {
  try {
    const raw = storage?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (record): record is NotificationHistoryRecord =>
          record !== null &&
          typeof record === 'object' &&
          typeof record.id === 'string' &&
          typeof record.code === 'string' &&
          typeof record.message === 'string' &&
          typeof record.dedupeKey === 'string' &&
          typeof record.createdAt === 'number' &&
          typeof record.read === 'boolean' &&
          typeof record.occurrences === 'number' &&
          ['info', 'success', 'warning', 'error', 'fatal'].includes(
            record.level
          )
      )
      .slice(0, 100)
      .map(record => {
        // 中文：旧版 Ollama 记录只有生成时的字符串，按明确原因恢复翻译键。
        if (record.reason !== 'ollama_connection_refused') return record;
        return {
          ...record,
          messageTranslation: record.messageTranslation ?? { key: 'ai.ollamaConnectionRefused' },
          ...(record.action?.id === 'open_settings'
            ? { action: { ...record.action, labelTranslation: record.action.labelTranslation ?? { key: 'actions.openSettings' } } }
            : {}),
        };
      });
  } catch {
    return [];
  }
}

/** 中文：同步历史变更，写入失败时保持通知功能可用。 */
export function saveNotificationHistory(
  storage: NotificationHistoryStorage | undefined,
  history: NotificationHistoryRecord[]
): void {
  try {
    storage?.setItem(KEY, JSON.stringify(history));
  } catch {
    /* 存储不可用时保留内存状态。 */
  }
}
