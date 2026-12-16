/** 中文：单次回答最多回看30轮短期面试历史，避免上下文无限增长。 */
export const MAX_SHORT_TERM_MEMORY_TURNS = 30;

/** 中文：长期检索最多加入10条相关片段，控制回答上下文的噪声和长度。 */
export const MAX_LONG_TERM_RETRIEVAL_RESULTS = 10;

/** 中文：将持久化或外部传入的记忆数量收敛为正整数及其能力上限。 */
export const normalizeMemorySettingLimit = (
  /** 中文：需要保存的记忆数量。 */
  value: number,
  /** 中文：此记忆能力允许的最大数量。 */
  max: number
): number => {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(Math.floor(value), max));
};
