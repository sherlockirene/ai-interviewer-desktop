// Builds rate-limited notification messages from backend details.
import i18next from 'i18next';
import { createNotificationFromProductState } from
  '../mappings/shared/notificationProductStates';
import type { NotificationInput } from '../types/notificationTypes';

const t = (key: string, defaultValue: string): string =>
  i18next.t(key, { ns: 'notification', defaultValue }) || defaultValue;

const asNonEmptyString = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

const resolvePlanFromSnapshot = (snapshot: unknown): string | null => {
  if (!snapshot || typeof snapshot !== 'object') {
    return null;
  }
  const planFromSnapshot = asNonEmptyString(
    (snapshot as { planId?: unknown }).planId
  );
  return planFromSnapshot ? planFromSnapshot.toLowerCase() : null;
};

const normalizePlanId = (value: unknown): string => {
  const plan = asNonEmptyString(value)?.toLowerCase();
  if (!plan) {
    return t('rateLimit.fallbackPlanLabel', '当前登录');
  }
  if (plan === 'free' || plan === 'pro' || plan === 'max') {
    return plan;
  }
  return plan;
};

const resolveLimitType = (input: {
  policy?: unknown;
  reason?: unknown;
  category?: unknown;
}): string => {
  const policy = typeof input.policy === 'string'
    ? input.policy.toLowerCase()
    : '';
  const reason = typeof input.reason === 'string'
    ? input.reason.toLowerCase()
    : '';
  if (policy === 'user_concurrency') {
    return t('rateLimit.types.userConcurrency', '用户并发');
  }
  if (policy === 'provider_concurrency') {
    return t('rateLimit.types.providerConcurrency', 'Provider并发');
  }
  if (policy === 'provider_hard_cap') {
    return t('rateLimit.types.providerGlobalConcurrency', 'Provider全局并发');
  }
  if (policy === 'reserve_per_min') {
    return t('rateLimit.types.perMinuteRate', '每分钟调用频率');
  }
  if (policy === 'settle_per_min') {
    return t('rateLimit.types.perMinuteSettlement', '每分钟结算频率');
  }
  if (reason === 'concurrency_limit') {
    return t('rateLimit.types.concurrency', '并发');
  }
  if (policy === 'daily_units' || reason === 'daily_limit') {
    return t('rateLimit.types.dailyQuota', '每日额度');
  }
  if (policy === 'pending_count') {
    return t('rateLimit.types.pendingSettlementCount', '待结算数量');
  }
  if (policy === 'pending_points') {
    return t('rateLimit.types.pendingSettlementPoints', '待结算点数');
  }
  if (
    policy === 'auth_password_login' ||
    policy === 'auth_token' ||
    policy === 'auth_request' ||
    policy === 'auth_verify'
  ) {
    return t('rateLimit.types.loginRate', '登录频率');
  }
  const category = typeof input.category === 'string'
    ? input.category.toLowerCase()
    : '';
  if (category === 'concurrency') {
    return t('rateLimit.types.concurrency', '并发');
  }
  if (category === 'daily_quota') {
    return t('rateLimit.types.dailyQuota', '每日额度');
  }
  if (category === 'pending') {
    return t('rateLimit.types.pendingSettlementQuota', '待结算额度');
  }
  if (category === 'rate_window') {
    return t('rateLimit.types.rate', '调用频率');
  }
  if (category === 'infra') {
    return t('rateLimit.types.availability', '服务可用性');
  }
  return t('rateLimit.types.rate', '调用频率');
};

const resolveRetryAfterSeconds = (value: unknown): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 30;
  }
  const seconds = Math.round(value);
  return seconds > 0 ? seconds : 1;
};

const normalizePolicy = (value: unknown): string => {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toLowerCase();
};

const normalizeRetryAfterMode = (
  value: unknown
): 'exact' | 'upper_bound' | null => {
  if (value === 'exact' || value === 'upper_bound') {
    return value;
  }
  return null;
};

const normalizeLimitCategory = (
  value: unknown
):
  | 'rate_window'
  | 'daily_quota'
  | 'pending'
  | 'concurrency'
  | 'infra'
  | null => {
  if (
    value === 'rate_window' ||
    value === 'daily_quota' ||
    value === 'pending' ||
    value === 'concurrency' ||
    value === 'infra'
  ) {
    return value;
  }
  return null;
};

const createRateLimitedMessage = (input: {
  planLabel: string;
  limitType: string;
  retryAfterSeconds: number;
  retryAfterMode: 'exact' | 'upper_bound';
  limitCategory:
    | 'rate_window'
    | 'daily_quota'
    | 'pending'
    | 'concurrency'
    | 'infra'
    | null;
}): string => {
  if (input.retryAfterMode === 'upper_bound') {
    return t('rateLimit.upperBoundTemplate',
      `达到${input.planLabel}套餐的${input.limitType}限制，预计最多${input.retryAfterSeconds}秒恢复（可能更早）。`)
      .replace('{{planLabel}}', input.planLabel)
      .replace('{{limitType}}', input.limitType)
      .replace('{{seconds}}', String(input.retryAfterSeconds));
  }
  if (input.limitCategory === 'daily_quota') {
    return t('rateLimit.dailyQuotaTemplate',
      `达到${input.planLabel}套餐的每日额度限制，约${input.retryAfterSeconds}秒后重置。`)
      .replace('{{planLabel}}', input.planLabel)
      .replace('{{seconds}}', String(input.retryAfterSeconds));
  }
  return t('rateLimit.exactTemplate',
    `达到${input.planLabel}套餐的${input.limitType}限制，${input.retryAfterSeconds}秒后重试。`)
    .replace('{{planLabel}}', input.planLabel)
    .replace('{{limitType}}', input.limitType)
    .replace('{{seconds}}', String(input.retryAfterSeconds));
};

export const createRateLimitedNotification = (input: {
  retryAfterSeconds?: unknown;
  retryAfterMode?: unknown;
  limitCategory?: unknown;
  limitSnapshot?: unknown;
  policy?: unknown;
  reason?: unknown;
  planId?: unknown;
}): NotificationInput => {
  const policy = normalizePolicy(input.policy);
  const retryAfterMode = normalizeRetryAfterMode(input.retryAfterMode);
  const limitCategory = normalizeLimitCategory(input.limitCategory);
  const planLabel = normalizePlanId(
    input.planId ?? resolvePlanFromSnapshot(input.limitSnapshot)
  );
  const limitType = resolveLimitType({
    policy,
    reason: input.reason,
    category: limitCategory,
  });
  const retryAfterSeconds = resolveRetryAfterSeconds(input.retryAfterSeconds);
  return {
    ...createNotificationFromProductState({
      state: 'retryable_limited',
      message: createRateLimitedMessage({
        planLabel,
        limitType,
        retryAfterSeconds,
        retryAfterMode: retryAfterMode ?? 'upper_bound',
        limitCategory,
      }),
      dedupeSuffix: `${planLabel}:${limitType}:${policy}:${
        retryAfterMode ?? 'upper_bound'
      }:${limitCategory ?? 'unknown'}`,
    }),
    code: 'rate_limited',
    // Persistent: user needs to see retryAfterSeconds countdown
    ttlMs: null,
  };
};
