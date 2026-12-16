// 中文：公共通知导航决策，不读取凭据、不执行请求，外部能力由容器提供。
import {
  type SettingsNavigationTarget,
  normalizeSettingsNavigationTarget,
} from 'shared/settingsNavigationTarget';
import type { NotificationAction } from '../types/notificationTypes';

/** 中文：主页面和设置页的导航端口，不承载请求执行接口。 */
interface NotificationNavigationPorts {
  /** 中文：打开设置并定位，不更改选择。 */
  openSettings: (target: SettingsNavigationTarget | null) => void;
  /** 中文：打开已经由公共配置解析的购买地址。 */
  openExternal: (url: string) => void;
  /** 中文：显示现有支持页面或面板。 */
  contactSupport: () => void;
  /** 中文：公共配置中的购买地址，缺失时定位账户设置。 */
  purchaseUrl: string | null;
  /** 中文：地址缺失时记录安全诊断。 */
  onPurchaseUnavailable?: () => void;
  /** 中文：定位安全保存的关联会话。 */
  openSession?: (sessionId: string) => void;
}

export function runNotificationNavigation(
  /** 中文：通知记录中原有的安全导航动作。 */ action: NotificationAction,
  /** 中文：页面提供的现有导航实现。 */ ports: NotificationNavigationPorts
): boolean {
  switch (action.id) {
    case 'open_session':
      if (!action.sessionId?.trim() || !ports.openSession) return false;
      ports.openSession(action.sessionId);
      return true;
    case 'open_settings':
      ports.openSettings(
        action.settingsTarget === undefined
          ? null
          : normalizeSettingsNavigationTarget(action.settingsTarget)
      );
      return true;
    case 'go_login':
      ports.openSettings({ section: 'account' });
      return true;
    case 'contact_support':
      ports.contactSupport();
      return true;
    case 'open_web_purchase':
      if (ports.purchaseUrl) ports.openExternal(ports.purchaseUrl);
      else {
        ports.onPurchaseUnavailable?.();
        ports.openSettings({ section: 'account' });
      }
      return true;
    default:
      return false;
  }
}
