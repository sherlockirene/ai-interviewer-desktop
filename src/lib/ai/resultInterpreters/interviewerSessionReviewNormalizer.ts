// 面试官整轮评分的错位语义字段归一化，避免单个异常维度丢弃有效结果。

import { isRecord, readOptionalFlexibleStringArray, readOptionalString } from './resultInterpreterParsing';

/** 整轮评价中被模型错误放进维度数组的语义区块。 */
export type InterviewerSessionNestedSections = {
  /** 从错位区块恢复的优势。 */
  strengths: string[];
  /** 从错位区块恢复的不足。 */
  weaknesses: string[];
  /** 从错位区块恢复的录用建议原文。 */
  hiringRecommendation?: string;
  /** 从错位区块恢复的下一轮建议。 */
  nextRoundAdvice: string[];
};

const EMPTY_INTERVIEWER_SESSION_NESTED_SECTIONS: InterviewerSessionNestedSections =
  {
    strengths: [],
    weaknesses: [],
    nextRoundAdvice: [],
  };

/** 合并多个文本字段，去除模型重复输出和空白项。 */
export const mergeInterviewerReviewTextItems = (
  ...values: string[][]
): string[] =>
  [...new Set(values.flat().map(value => value.trim()).filter(Boolean))];

const normalizeSectionName = (value: string): string =>
  value.replace(/[\s：:]/gu, '').trim();

/** 从维度数组中恢复模型错位输出的优势、不足和建议。 */
export const readInterviewerSessionNestedSections = (
  source: Record<string, unknown>
): InterviewerSessionNestedSections => {
  const value = source.dimensionSummary;
  if (!Array.isArray(value)) {
    return EMPTY_INTERVIEWER_SESSION_NESTED_SECTIONS;
  }
  const sections: InterviewerSessionNestedSections = {
    strengths: [],
    weaknesses: [],
    nextRoundAdvice: [],
  };
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const name = normalizeSectionName(readOptionalString(item, 'name'));
    if (name.includes('优势') || name.includes('强项') || name.includes('弱点')) {
      sections.strengths.push(
        ...readOptionalFlexibleStringArray(item, 'strengths')
      );
      sections.weaknesses.push(
        ...readOptionalFlexibleStringArray(item, 'weaknesses')
      );
    }
    if (name.includes('不足') || name.includes('弱点') || name.includes('风险')) {
      sections.weaknesses.push(
        ...readOptionalFlexibleStringArray(item, 'weaknesses')
      );
    }
    if (name.includes('招聘建议') || name.includes('录用建议')) {
      const recommendation = readOptionalString(item, 'hiringRecommendation');
      if (recommendation.trim()) {
        sections.hiringRecommendation = recommendation;
      }
    }
    if (name.includes('下一步建议') || name.includes('后续建议')) {
      sections.nextRoundAdvice.push(
        ...readOptionalFlexibleStringArray(item, 'nextRoundAdvice')
      );
    }
  }
  return {
    strengths: mergeInterviewerReviewTextItems(sections.strengths),
    weaknesses: mergeInterviewerReviewTextItems(sections.weaknesses),
    ...(sections.hiringRecommendation
      ? { hiringRecommendation: sections.hiringRecommendation }
      : {}),
    nextRoundAdvice: mergeInterviewerReviewTextItems(sections.nextRoundAdvice),
  };
};
