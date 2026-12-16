// 客户端只判断下一题草稿的结构和明显信息量，不评价答案正确性。

import type { NextQuestionReferenceAnswer } from './types';

/** 草稿核心内容的透明质量问题。 */
export type NextQuestionDraftQualityIssue =
  | 'missing_question'
  | 'missing_summary'
  | 'missing_key_points'
  | 'missing_explanation'
  | 'summary_too_brief'
  | 'too_few_key_points'
  | 'explanation_too_brief'
  | 'explanation_repeats_summary';

/** 下一题草稿的结构与明显信息量状态，不代表内容正确性。 */
export interface NextQuestionDraftQuality {
  /** 完整、较简略或存在关键字段缺失。 */
  level: 'complete' | 'brief' | 'missing';
  /** UI 可透明解释的具体问题。 */
  issues: NextQuestionDraftQualityIssue[];
}

/** 草稿质量判定所需的四项核心建卡内容。 */
export interface NextQuestionDraftQualityInput {
  /** 确认后写入新卡的问题正文。 */
  questionText?: string;
  /** 确认后原样写入新卡的参考答案。 */
  referenceAnswer?: Partial<NextQuestionReferenceAnswer>;
}

const normalizeText = (value: string | undefined): string =>
  value?.replaceAll(/\s+/g, '').trim() ?? '';

/** 中文：拦截模型将固定出题指令原样作为问题返回，保留普通陈述式提问。 */
export function repeatsQuestionInstruction(/** 中文：候选问题正文。 */ question: string): boolean {
  const normalized = question.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
  return [
    '针对当前问题或真实回答深入核验一个具体考点',
    '追问针对当前问题或真实回答深入核验一个具体考点',
    '换题提出岗位相关但核心考点不同的独立问题不再追问上一题的实现错误或边界',
  ].includes(normalized);
}

/** 检测模型把候选人的回答直接当作下一题；不推测语义相似度。 */
export function repeatsCandidateAnswer(
  /** 生成的候选题目。 */ question: string,
  /** 已保存的候选人实际回答。 */ answer: string
): boolean {
  const normalize = (value: string) => value.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
  const normalizedQuestion = normalize(question);
  return Boolean(normalizedQuestion && normalizedQuestion === normalize(answer));
}

/**
 * 判断草稿结构和明显信息量；字符阈值只识别显著简略内容，不推断语义质量。
 * @param input 即将原样写入新卡的问题和参考答案。
 */
export const assessNextQuestionDraftQuality = (
  input: NextQuestionDraftQualityInput
): NextQuestionDraftQuality => {
  const questionText = normalizeText(input.questionText);
  const summary = normalizeText(input.referenceAnswer?.summary);
  const explanation = normalizeText(input.referenceAnswer?.explanation);
  const keyPoints = Array.from(
    new Set(
      (input.referenceAnswer?.keyPoints ?? [])
        .map(normalizeText)
        .filter(Boolean)
    )
  );
  const missingIssues: NextQuestionDraftQualityIssue[] = [];
  if (!questionText) missingIssues.push('missing_question');
  if (!summary) missingIssues.push('missing_summary');
  if (keyPoints.length === 0) missingIssues.push('missing_key_points');
  if (!explanation) missingIssues.push('missing_explanation');
  if (missingIssues.length > 0) {
    return { issues: missingIssues, level: 'missing' };
  }

  const briefIssues: NextQuestionDraftQualityIssue[] = [];
  if (summary.length < 18) briefIssues.push('summary_too_brief');
  if (keyPoints.length < 3) briefIssues.push('too_few_key_points');
  if (explanation.length < 40) briefIssues.push('explanation_too_brief');
  if (explanation === summary) {
    briefIssues.push('explanation_repeats_summary');
  }
  return briefIssues.length > 0
    ? { issues: briefIssues, level: 'brief' }
    : { issues: [], level: 'complete' };
};
