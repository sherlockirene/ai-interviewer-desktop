// 中文：通知历史的安全展示契约，组件不读取业务状态或原始请求。
import type {
  NotificationAction,
  NotificationLevel,
} from 'renderer/application/domain/notification/types/notificationTypes';

/** 中文：历史列表仅接收可展示字段，不携带密钥、请求正文或重试上下文。 */
export interface NotificationInboxItem {
  /** 中文：稳定记录标识，操作回调使用此 ID。 */
  id: string;
  /** 中文：通知严重程度，用图标表达，不代表是否已解决。 */
  level: NotificationLevel;
  /** 中文：简短标题。 */
  title: string;
  /** 中文：完整安全说明，不截断核心内容。 */
  message: string;
  /** 中文：能力、服务商和来源的安全摘要。 */
  contextLabel?: string;
  /** 中文：由上层本地化后的时间文字。 */
  timeLabel: string;
  /** 中文：按本地日历日期分组的标签。 */
  dateGroup?: string;
  /** 中文：该记录是否已读。 */
  read: boolean;
  /** 中文：同类提醒的累计次数。 */
  occurrences: number;
  /** 中文：已有恢复动作，正式接入时复用原动作分发。 */
  action?: NotificationAction;
  /** 中文：原通知中保留的第二个安全导航动作。 */
  secondaryAction?: NotificationAction;
}

/** 中文：所有文案由上层本地化，展示组件不内联产品文字。 */
export interface NotificationInboxText {
  title: string;
  open: string;
  close: string;
  all: string;
  unread: string;
  markAllRead: string;
  markRead: string;
  clear: string;
  confirmClear: string;
  cancel: string;
  clearHint: string;
  emptyTitle: string;
  emptyDescription: string;
  readTitle: string;
  readDescription: string;
  retention: string;
  /** 中文：导出入口与两种文件格式的本地化名称。 */
  export?: string;
  exportText?: string;
  exportJson?: string;
  unreadCount: (count: number) => string;
  repeated: (count: number) => string;
}

/** 中文：受控历史数据与操作端口；展开和筛选仅为组件内交互状态。 */
export interface NotificationInboxProps {
  /** 中文：上层按时间倒序提供近期记录。 */
  items: readonly NotificationInboxItem[];
  /** 中文：完整本地化文案。 */
  text: NotificationInboxText;
  /** 中文：预览或恢复交互时的初始展开状态。 */
  initialOpen?: boolean;
  /** 中文：只标记已读，不代表问题已经解决。 */
  onMarkRead: (id: string) => void;
  /** 中文：批量标记当前记录已读。 */
  onMarkAllRead: () => void;
  /** 中文：用户二次确认后清空历史，不修改能力设置。 */
  onClear: () => void;
  /** 中文：将记录 ID 和原恢复动作交给上层。 */
  onAction: (id: string, action: NotificationAction) => void;
  /** 中文：请求导出完整历史，不受当前筛选影响。 */
  onExport?: (format: 'text' | 'json') => void;
  /** 中文：导出失败的可读提示。 */
  exportError?: string;
}
