// 中文：通知视觉验收的虚构安全数据，不读取真实凭据或业务请求。
import type {
  NotificationInboxItem,
  NotificationInboxText,
} from '../notificationInboxTypes';

export const inboxText: NotificationInboxText = {
  title: '通知',
  open: '打开通知',
  close: '关闭通知',
  all: '全部',
  unread: '未读',
  markAllRead: '全部已读',
  markRead: '标记已读',
  clear: '清空记录',
  confirmClear: '确认清空',
  cancel: '取消',
  clearHint: '清空仅删除通知记录，不会更改设置或解决服务问题。',
  emptyTitle: '暂无通知',
  emptyDescription: '服务提醒和操作结果会保留在这里。',
  readTitle: '没有未读通知',
  readDescription: '切换到“全部”可查看之前的通知。',
  retention: '本次运行 · 最近 100 条',
  unreadCount: count => `${count} 条未读`,
  repeated: count => `已提醒 ${count} 次`,
};

export const inboxItems: NotificationInboxItem[] = [
  {
    id: 'catalog',
    level: 'warning',
    title: '模型列表暂时无法刷新',
    contextLabel: 'Ollama / 向量模型 / BYOK',
    timeLabel: '刚刚',
    message:
      '已保留原有模型和服务选择。请检查 Ollama 是否正在运行，以及设置中的服务地址。',
    read: false,
    occurrences: 3,
    action: {
      id: 'open_settings',
      label: '检查服务设置',
      settingsTarget: {
        section: 'provider',
        domain: 'embedding',
        providerId: 'ollama',
      },
    },
  },
  {
    id: 'stt',
    level: 'error',
    title: '持续识别鉴权失败',
    contextLabel: '腾讯 ASR / 持续识别 / BYOK',
    timeLabel: '2 分钟前',
    message:
      '请检查 AppID 和已保存的凭据，并确认实时识别服务已开通。当前选择不会自动切换到其他来源。',
    read: false,
    occurrences: 1,
    action: { id: 'open_settings', label: '检查语音设置' },
  },
  {
    id: 'review',
    level: 'success',
    title: '复习计划已生成',
    contextLabel: '复盘与复习',
    timeLabel: '10:42',
    message: '计划已保存，可在复习页继续查看。',
    read: true,
    occurrences: 1,
  },
  {
    id: 'budget',
    level: 'warning',
    title: '简历提取未开始',
    contextLabel: 'Ollama / 资料提取 / BYOK',
    timeLabel: '10:38',
    message:
      '完整输入超过可用上下文窗口。请减少输入，或增大上下文窗口、降低生成上限后重试。核心内容没有被截断，也没有发送模型请求。',
    read: true,
    occurrences: 1,
    action: { id: 'open_settings', label: '调整模型参数' },
  },
  {
    id: 'saved',
    level: 'success',
    title: '凭据已验证并保存',
    contextLabel: '阿里云 DashScope / BYOK',
    timeLabel: '10:31',
    message: '可用模型已更新，原有任务设置保持不变。',
    read: true,
    occurrences: 1,
  },
];
