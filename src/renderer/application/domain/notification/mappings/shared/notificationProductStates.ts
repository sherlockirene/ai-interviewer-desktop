// Product-state notification matrix used by auth/ai/replay mappings.
import i18next from 'i18next';
import type {
  NotificationAction,
  NotificationInput,
  NotificationLevel,
} from '../../types/notificationTypes';

export type NotificationProductState =
  | 'anonymous_required'
  | 'reauth_required'
  | 'provider_not_configured'
  | 'purchase_required'
  | 'retryable_limited'
  | 'retryable_network'
  | 'retryable_model'
  | 'access_blocked'
  | 'fatal_unknown';

type ProductStateTemplate = {
  level: NotificationLevel;
  code: string;
  reason?: string;
  message: string;
  action?: NotificationAction;
  ttlMs: number | null;
  dedupeKey: string;
};

const t = (key: string, defaultValue: string): string =>
  i18next.t(key, { ns: 'notification', defaultValue }) || defaultValue;

const buildMatrix = (): Record<NotificationProductState, ProductStateTemplate> => ({
  anonymous_required: {
    level: 'warning',
    code: 'permission_denied',
    reason: 'auth_required',
    message: t('productStates.anonymous_required', '请先登录后再生成答案。'),
    action: {
      id: 'go_login',
      label: t('actions.goLogin', '去登录'),
    },
    ttlMs: null,
    dedupeKey: 'product:anonymous_required',
  },
  reauth_required: {
    level: 'warning',
    code: 'session_invalid',
    message: t('productStates.reauth_required', '登录状态已失效，请重新登录。'),
    action: {
      id: 'go_login',
      label: t('actions.reLogin', '重新登录'),
    },
    ttlMs: null,
    dedupeKey: 'product:reauth_required',
  },
  provider_not_configured: {
    level: 'warning',
    code: 'provider_not_configured',
    message: t('productStates.provider_not_configured', 'AI Provider 未配置，请前往设置完成配置。'),
    action: {
      id: 'open_settings',
      label: t('actions.openSettings', '打开设置'),
    },
    ttlMs: null,
    dedupeKey: 'product:provider_not_configured',
  },
  purchase_required: {
    level: 'warning',
    code: 'insufficient_balance',
    message: t('productStates.purchase_required', '余额不足，请前往购买页完成充值后重试。'),
    action: {
      id: 'open_web_purchase',
      label: t('actions.goRecharge', '去充值'),
    },
    ttlMs: null,
    dedupeKey: 'product:purchase_required',
  },
  retryable_limited: {
    level: 'warning',
    code: 'rate_limited',
    message: t('productStates.retryable_limited', '达到当前套餐限制，请稍后重试。'),
    ttlMs: 5_000,
    dedupeKey: 'product:retryable_limited',
  },
  retryable_network: {
    level: 'info',
    code: 'retryable',
    message: t('productStates.retryable_network', '请求失败，请稍后重试。'),
    ttlMs: 3_500,
    dedupeKey: 'product:retryable_network',
  },
  retryable_model: {
    level: 'info',
    code: 'retryable',
    message: t('productStates.retryable_model', '模型处理失败，请稍后重试。'),
    ttlMs: 3_500,
    dedupeKey: 'product:retryable_model',
  },
  access_blocked: {
    level: 'fatal',
    code: 'access_blocked',
    message: t('productStates.access_blocked', '账号或设备已被限制，请联系支持。'),
    action: {
      id: 'contact_support',
      label: t('actions.contactSupport', '联系支持'),
    },
    ttlMs: null,
    dedupeKey: 'product:access_blocked',
  },
  fatal_unknown: {
    level: 'error',
    code: 'fatal_unknown',
    message: t('productStates.fatal_unknown', '发生未知错误，请稍后重试或联系支持。'),
    action: {
      id: 'contact_support',
      label: t('actions.contactSupport', '联系支持'),
    },
    ttlMs: null,
    dedupeKey: 'product:fatal_unknown',
  },
});

// Lazy evaluation: matrix is built on first access, after i18n is initialized.
let _matrix: Record<NotificationProductState, ProductStateTemplate> | null = null;
const getMatrix = (): Record<NotificationProductState, ProductStateTemplate> => {
  if (!_matrix) {
    _matrix = buildMatrix();
  }
  return _matrix;
};
export const NOTIFICATION_PRODUCT_STATE_MATRIX = new Proxy(
  {} as Record<NotificationProductState, ProductStateTemplate>,
  {
    get(_target, prop) {
      return getMatrix()[prop as NotificationProductState];
    },
    has(_target, prop) {
      return prop in getMatrix();
    },
    ownKeys() {
      return Reflect.ownKeys(getMatrix());
    },
    getOwnPropertyDescriptor(_target, prop) {
      return Reflect.getOwnPropertyDescriptor(getMatrix(), prop);
    },
  }
);

/**
 * Builds a notification payload from the product-state matrix template.
 */
export const createNotificationFromProductState = (input: {
  state: NotificationProductState;
  message?: string;
  reason?: string;
  code?: string;
  ttlMs?: number | null;
  dedupeSuffix?: string;
  action?: NotificationAction;
}): NotificationInput => {
  const template = NOTIFICATION_PRODUCT_STATE_MATRIX[input.state];
  const dedupeKey = input.dedupeSuffix
    ? `${template.dedupeKey}:${input.dedupeSuffix}`
    : template.dedupeKey;
  return {
    level: template.level,
    code: input.code ?? template.code,
    reason: input.reason ?? template.reason,
    message: input.message ?? template.message,
    action: input.action ?? template.action,
    ttlMs: input.ttlMs === undefined ? template.ttlMs : input.ttlMs,
    dedupeKey,
  };
};
