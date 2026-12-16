// 复盘、评分和复习界面共享的五维视觉语义。

/** 五维评价使用的稳定业务标识。 */
export type ReviewDimensionVisualId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

/** 五维在所有复盘相关界面中的固定辨识色。 */
export const REVIEW_DIMENSION_COLORS: Record<ReviewDimensionVisualId, string> =
  {
    relevance: 'var(--chart-2)',
    reliability: 'var(--chart-1)',
    coverage: 'var(--chart-3)',
    substantiation: 'var(--chart-4)',
    clarity: 'var(--chart-5)',
  };

/** 将中文维度名称映射为稳定业务标识。 */
const REVIEW_DIMENSION_IDS_BY_LABEL: Partial<
  Record<string, ReviewDimensionVisualId>
> = {
  切题度: 'relevance',
  可靠性: 'reliability',
  完整度: 'coverage',
  说服力: 'substantiation',
  清晰度: 'clarity',
};

/** 获取已知维度的统一辨识色，未知标签保持调用方默认样式。 */
export const getReviewDimensionColor = (
  /** 用户可见的维度名称。 */ label: string
): string | undefined => {
  const dimensionId = REVIEW_DIMENSION_IDS_BY_LABEL[label];
  return dimensionId ? REVIEW_DIMENSION_COLORS[dimensionId] : undefined;
};
