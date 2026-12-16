// 中文：活动提示和历史记录共用的安全翻译解析器。
import i18next from 'i18next';
import type { NotificationTranslation } from 'renderer/application/domain/notification/types/notificationTypes';

/** 中文：渲染时解析通知键及嵌套插值键，语言切换后不会留下旧语言文字。 */
export const resolveNotificationTranslation = (
  /** 中文：通知保存的稳定翻译描述。 */
  translation: NotificationTranslation | undefined,
  /** 中文：旧通知或缺少语言资源时的安全回退文字。 */
  fallback: string
): string => {
  if (!translation) return fallback;
  const params = Object.fromEntries(
    Object.entries(translation.params ?? {}).map(([name, value]) => [
      name,
      typeof value === 'object'
        ? i18next.t(value.key, { ns: 'notification', defaultValue: value.key })
        : value,
    ])
  );
  return (
    i18next.t(translation.key, {
      ns: 'notification',
      ...params,
      defaultValue: fallback,
    }) || fallback
  );
};
