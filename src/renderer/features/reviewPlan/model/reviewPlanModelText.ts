import i18n from 'i18n/index';
import { translateI18nText } from 'i18n/proxyText';

const getLocale = (): string =>
  i18n.resolvedLanguage ?? i18n.language ?? 'zh-CN';

/** 将复习计划模型层的展示文案统一路由到 reviewPlan namespace。 */
export const reviewPlanModelText = (
  key: string,
  fallback: string,
  options: Record<string, unknown> = {}
): string => translateI18nText('reviewPlan', `model.${key}`, fallback, options);

/** 使用当前语言格式化计划模型中的日期。 */
export const formatReviewPlanDate = (date: Date): string =>
  new Intl.DateTimeFormat(getLocale(), {
    month: 'short',
    day: 'numeric',
  }).format(date);

/** 使用当前语言格式化计划模型中的日期和时间。 */
export const formatReviewPlanDateTime = (date: Date): string =>
  (() => {
    const locale = getLocale();
    const formatted = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
    return locale.startsWith('zh-')
      ? formatted.replace(/(\d+)月(\d+)日/, '$1 月 $2 日')
      : formatted;
  })();

/** 使用当前语言格式化计划模型中的时刻。 */
export const formatReviewPlanTime = (date: Date): string =>
  new Intl.DateTimeFormat(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

/** 使用当前语言格式化计划模型中的星期。 */
export const formatReviewPlanWeekday = (date: Date): string =>
  new Intl.DateTimeFormat(getLocale(), { weekday: 'short' }).format(date);
