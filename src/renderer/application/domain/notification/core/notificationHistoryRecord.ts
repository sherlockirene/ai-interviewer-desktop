// 中文：将活动消息投影为历史，明确白名单，不复制请求级字段。
import type {
  NotificationAction,
  NotificationHistoryRecord,
  NotificationMessage,
} from '../types/notificationTypes';

const safeAction = (
  /** 中文：仅保留导航动作，过期历史不得自动启动 AI/STT 或权限操作。 */
  action: NotificationAction | undefined
): NotificationAction | undefined => {
  if (
    !action ||
    ![
      'open_settings',
      'open_local_models',
      'go_login',
      'open_web_purchase',
      'contact_support',
      'open_session',
    ].includes(action.id)
  )
    return undefined;
  return {
    id: action.id,
    ...(action.sessionId ? { sessionId: action.sessionId } : {}),
    label: action.label,
    labelTranslation: action.labelTranslation
      ? {
          key: action.labelTranslation.key,
          params: action.labelTranslation.params
            ? { ...action.labelTranslation.params }
            : undefined,
        }
      : undefined,
    settingsTarget: action.settingsTarget
      ? { ...action.settingsTarget }
      : undefined,
  };
};

/** 中文：历史投影只复制已映射提示和公开能力摘要，不复制原始异常。 */
export const createNotificationHistoryRecord = (
  /** 中文：业务已完成映射的活动消息。 */
  message: NotificationMessage,
  /** 中文：相同问题的历史次数，首次为一。 */
  occurrences: number
): NotificationHistoryRecord => {
  const context = message.capabilityContext;
  return {
    id: message.id,
    level: message.level,
    code: message.code,
    reason: message.reason,
    message: message.message,
    messageTranslation: message.messageTranslation
      ? {
          key: message.messageTranslation.key,
          params: message.messageTranslation.params
            ? { ...message.messageTranslation.params }
            : undefined,
        }
      : undefined,
    createdAt: message.createdAt,
    dedupeKey: message.dedupeKey,
    action: safeAction(message.action),
    secondaryAction: safeAction(message.secondaryAction),
    capabilityContext: context
      ? {
          domain: context.domain,
          providerId: context.providerId,
          providerDisplayName: context.providerDisplayName,
          serviceId: context.serviceId,
          source: context.source,
          normalizedReason: context.normalizedReason,
        }
      : undefined,
    read: false,
    occurrences,
  };
};
