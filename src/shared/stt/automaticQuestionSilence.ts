/** 自动提问定稿等待时间的统一边界，单位均为毫秒。 */
export const MIN_AUTO_QUESTION_SILENCE_MS = 500;
export const MAX_AUTO_QUESTION_SILENCE_MS = 30000;
export const DEFAULT_AUTO_QUESTION_SILENCE_MS = 2000;

/** 将用户设置和历史值限制在可用范围内。 */
export const normalizeAutoQuestionSilenceMs = (
  /** 用户输入或持久化数据中的等待时间。 */
  value: unknown
): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(
        MAX_AUTO_QUESTION_SILENCE_MS,
        Math.max(MIN_AUTO_QUESTION_SILENCE_MS, Math.round(value))
      )
    : DEFAULT_AUTO_QUESTION_SILENCE_MS;
