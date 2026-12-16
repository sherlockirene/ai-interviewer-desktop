// Formatting helpers for auth session settings view model.
import i18n from 'i18n';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';

export const formatEpochTime = (epochMs: number | null): string => {
  if (epochMs === null) {
    return '-';
  }
  return new Date(epochMs).toISOString();
};

export const formatBalance = (value: number): string =>
  value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const splitBalanceParts = (
  value: number
): { integer: string; decimal: string } => {
  const formatted = formatBalance(value);
  const [integer, decimal = '00'] = formatted.split('.');
  return { integer, decimal };
};

export const formatLastSync = (
  /** 中文：账户最近一次通过服务端认证的时间戳；为空时表示尚未同步。 */
  lastAuthAt: number | null
): string => {
  if (lastAuthAt === null) {
    return AUTH_SESSION_SETTINGS_TEXT.lastSyncFallback;
  }
  const elapsedMs = Math.max(0, Date.now() - lastAuthAt);
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const relativeTime = new Intl.RelativeTimeFormat(
    i18n.resolvedLanguage ?? i18n.language ?? 'zh-CN',
    { numeric: 'auto' }
  );
  if (elapsedSec < 60) {
    return relativeTime.format(-elapsedSec, 'second');
  }
  const elapsedMin = Math.floor(elapsedSec / 60);
  if (elapsedMin < 60) {
    return relativeTime.format(-elapsedMin, 'minute');
  }
  const elapsedHour = Math.floor(elapsedMin / 60);
  if (elapsedHour < 24) {
    return relativeTime.format(-elapsedHour, 'hour');
  }
  const elapsedDay = Math.floor(elapsedHour / 24);
  return relativeTime.format(-elapsedDay, 'day');
};
