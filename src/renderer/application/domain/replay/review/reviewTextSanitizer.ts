// Shared replay review text sanitization helpers.

const PROMPT_LEAK_MARKERS = [
  'JSON对象',
  '输出将是',
  '如果候选人回答中缺失',
  '仅包含所要求的字段',
];

/**
 * 清洗复盘聚合输入文本，避免历史 AI 输出中的 prompt 残留污染下一次整轮请求。
 */
export const sanitizeReviewText = (value: string): string => {
  let text = value.replace(/```(?:json)?/giu, '').trim();
  for (const marker of PROMPT_LEAK_MARKERS) {
    const index = text.indexOf(marker);
    if (index >= 0) {
      text = text.slice(0, index).trim();
    }
  }
  return text.replace(/\s+/gu, ' ').trim();
};

/**
 * 清洗复盘聚合输入数组；空字符串会被过滤，保持传给 AI 的结构紧凑。
 */
export const sanitizeReviewTextArray = (values: string[]): string[] =>
  values.map(sanitizeReviewText).filter(value => value.length > 0);
