// Application-layer notification center with dedupe/ttl/priority management.
import type {
  NotificationHistoryRecord,
  NotificationInput,
  NotificationLevel,
  NotificationListener,
  NotificationMessage,
  NotificationState,
} from '../types/notificationTypes';
import { NotificationExpiry } from './NotificationExpiry';
import { createNotificationHistoryRecord } from './notificationHistoryRecord';
import {
  loadNotificationHistory,
  saveNotificationHistory,
  type NotificationHistoryStorage,
} from './notificationHistoryStorage';

const DEFAULT_TTL_BY_LEVEL: Record<NotificationLevel, number | null> = {
  info: 3_500,
  success: 3_500,
  warning: 5_000,
  error: null,
  fatal: null,
};

const LEVEL_PRIORITY: Record<NotificationLevel, number> = {
  fatal: 5,
  error: 4,
  warning: 3,
  success: 2,
  info: 1,
};

const compareByPriority = (
  left: NotificationMessage,
  right: NotificationMessage
): number => {
  const priorityDelta =
    LEVEL_PRIORITY[right.level] - LEVEL_PRIORITY[left.level];
  if (priorityDelta !== 0) {
    return priorityDelta;
  }
  return right.createdAt - left.createdAt;
};

const buildDedupeKey = (input: NotificationInput): string => {
  if (input.dedupeKey && input.dedupeKey.trim().length > 0) {
    return input.dedupeKey.trim();
  }
  const reason = input.reason?.trim() ?? '';
  return `${input.code}:${reason}`;
};

const cloneState = (state: NotificationState): NotificationState => ({
  messages: [...state.messages],
  // 中文：导航目标也必须隔离，读取快照不能成为历史状态的第二个写入者。
  history: structuredClone(state.history),
});

const resolveTtlMs = (input: NotificationInput): number | null => {
  // 中文：需要用户操作的提示不可在阅读或点击前自动消失。
  if (input.action || input.secondaryAction) return null;
  if (input.ttlMs === null) {
    return null;
  }
  if (typeof input.ttlMs === 'number') {
    return input.ttlMs;
  }
  return DEFAULT_TTL_BY_LEVEL[input.level];
};

const createNotificationMessage = (
  /** 中文：已映射且不含原始请求正文的提示输入。 */
  input: NotificationInput,
  /** 中文：跨活动消息和历史记录复用的稳定标识。 */
  id: string,
  /** 中文：提示的发生时间。 */
  now: number,
  /** 中文：同类提示的合并键。 */
  dedupeKey: string,
  /** 中文：活动提示 TTL；仅活动提示会启动倒计时。 */
  ttlMs: number | null
): NotificationMessage => ({
  id,
  level: input.level,
  code: input.code,
  reason: input.reason,
  message: input.message,
  messageTranslation: input.messageTranslation
    ? {
        key: input.messageTranslation.key,
        params: input.messageTranslation.params
          ? { ...input.messageTranslation.params }
          : undefined,
      }
    : undefined,
  action: input.action
    ? {
        ...input.action,
        labelTranslation: input.action.labelTranslation
          ? {
              key: input.action.labelTranslation.key,
              params: input.action.labelTranslation.params
                ? { ...input.action.labelTranslation.params }
                : undefined,
            }
          : undefined,
      }
    : undefined,
  secondaryAction: input.secondaryAction
    ? {
        ...input.secondaryAction,
        labelTranslation: input.secondaryAction.labelTranslation
          ? {
              key: input.secondaryAction.labelTranslation.key,
              params: input.secondaryAction.labelTranslation.params
                ? { ...input.secondaryAction.labelTranslation.params }
                : undefined,
            }
          : undefined,
      }
    : undefined,
  ttlMs,
  dedupeKey,
  createdAt: now,
  retryContext: input.retryContext,
  capabilityContext: input.capabilityContext,
});

/**
 * Single writer for renderer notification messages.
 */
export class NotificationCenter {
  private readonly listeners = new Set<NotificationListener>();
  private readonly expiry = new NotificationExpiry(id => this.dismiss(id));
  private state: NotificationState = { messages: [], history: [] };
  private idSeed = 0;

  constructor(
    /** 中文：可选的本机历史存储，不保存活动通知。 */ private storage?: NotificationHistoryStorage
  ) {
    this.state.history = loadNotificationHistory(storage);
    this.idSeed = this.state.history.reduce((max, record) => {
      const match = /^notification_(\d+)$/.exec(record.id);
      return match ? Math.max(max, Number(match[1]) + 1) : max;
    }, 0);
  }

  public getState(): NotificationState {
    return cloneState(this.state);
  }

  public subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public notify(input: NotificationInput): NotificationMessage {
    const now = Date.now();
    const dedupeKey = buildDedupeKey(input);
    const ttlMs = resolveTtlMs(input);
    const existing = this.state.messages.find(
      message => message.dedupeKey === dedupeKey
    );
    const previous = this.state.history.find(
      record => record.dedupeKey === dedupeKey
    );
    const nextMessage = createNotificationMessage(
      input,
      existing?.id ?? previous?.id ?? this.createMessageId(),
      now,
      dedupeKey,
      ttlMs
    );
    if (existing) {
      this.state = {
        ...this.state,
        messages: this.state.messages
          .map(message => (message.id === existing.id ? nextMessage : message))
          .sort(compareByPriority),
      };
    } else {
      this.state = {
        ...this.state,
        messages: [...this.state.messages, nextMessage].sort(compareByPriority),
      };
    }
    const record = createNotificationHistoryRecord(
      nextMessage,
      (previous?.occurrences ?? 0) + 1
    );
    this.state.history = [
      record,
      ...this.state.history.filter(item => item.dedupeKey !== dedupeKey),
    ].slice(0, 100);
    this.expiry.reset(nextMessage.id, nextMessage.ttlMs);
    this.emit();
    return nextMessage;
  }

  /** 中文：只写入通知历史，不创建活动提示、不启动计时器或打断当前页面。 */
  public recordHistory(input: NotificationInput): NotificationHistoryRecord {
    const now = Date.now();
    const dedupeKey = buildDedupeKey(input);
    const existing = this.state.messages.find(
      message => message.dedupeKey === dedupeKey
    );
    const previous = this.state.history.find(
      record => record.dedupeKey === dedupeKey
    );
    const message = createNotificationMessage(
      input,
      existing?.id ?? previous?.id ?? this.createMessageId(),
      now,
      dedupeKey,
      resolveTtlMs(input)
    );
    const record = createNotificationHistoryRecord(
      message,
      (previous?.occurrences ?? 0) + 1
    );
    this.state = {
      ...this.state,
      history: [
        record,
        ...this.state.history.filter(item => item.dedupeKey !== dedupeKey),
      ].slice(0, 100),
    };
    this.emit();
    return structuredClone(record);
  }

  public dismiss(id: string): void {
    const hasTarget = this.state.messages.some(message => message.id === id);
    if (!hasTarget) {
      return;
    }
    this.expiry.remove(id);
    this.state = {
      ...this.state,
      messages: this.state.messages.filter(message => message.id !== id),
    };
    this.emit();
  }

  public dismissByDedupeKey(dedupeKey: string): void {
    const target = this.state.messages.find(
      message => message.dedupeKey === dedupeKey
    );
    if (!target) {
      return;
    }
    this.dismiss(target.id);
  }

  public clear(): void {
    if (this.state.messages.length === 0 && this.state.history.length === 0) {
      return;
    }
    this.expiry.clear();
    this.state = { messages: [], history: [] };
    this.emit();
  }

  /** 中文：显式阅读，不清除活动提示或标记业务问题解决。 */
  public markRead(/** 中文：稳定历史记录 ID。 */ id: string): void {
    this.updateHistory(record =>
      record.id === id ? { ...record, read: true } : record
    );
  }

  /** 中文：批量标记已有记录，新通知仍为未读。 */
  public markAllRead(): void {
    this.updateHistory(record => ({ ...record, read: true }));
  }

  /** 中文：仅清空历史，保留尚未关闭的活动提示。 */
  public clearHistory(): void {
    this.state = { ...this.state, history: [] };
    this.emit();
  }

  private updateHistory(
    /** 中文：只变更阅读状态的记录投影。 */ update: (
      record: NotificationHistoryRecord
    ) => NotificationHistoryRecord
  ): void {
    this.state = { ...this.state, history: this.state.history.map(update) };
    this.emit();
  }

  /**
   * Releases timers/listeners for test and story isolation.
   */
  public dispose(): void {
    this.storage = undefined;
    this.clear();
    this.listeners.clear();
  }

  /** 中文：入口报告实际展示的提示，未展示的不计时。 */
  public setVisibleMessages(
    /** 中文：实际可见提示 ID。 */ ids: readonly string[]
  ): void {
    this.expiry.setVisible(ids);
  }
  /** 中文：后台窗口不消耗展示时间。 */
  public setForeground(/** 中文：是否前台。 */ foreground: boolean): void {
    this.expiry.setForeground(foreground);
  }
  /** 中文：悬停与聚焦独立暂停。 */
  public pauseAutoDismiss(
    /** 中文：提示 ID。 */ id: string,
    /** 中文：交互原因。 */ reason = 'interaction'
  ): void {
    this.expiry.interaction(id, reason, true);
  }
  /** 中文：仅恢复对应交互原因，其他暂停仍生效。 */
  public resumeAutoDismiss(
    /** 中文：提示 ID。 */ id: string,
    /** 中文：交互原因。 */ reason = 'interaction'
  ): void {
    this.expiry.interaction(id, reason, false);
  }

  private createMessageId(): string {
    const next = this.idSeed;
    this.idSeed += 1;
    return `notification_${next}`;
  }

  private emit(): void {
    saveNotificationHistory(this.storage, this.state.history);
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
