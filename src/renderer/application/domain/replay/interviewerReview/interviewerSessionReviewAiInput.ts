// 面试官整轮评分的 AI 专用输入裁剪与短证据引用映射。
import { sanitizeReviewText, sanitizeReviewTextArray } from '../review/reviewTextSanitizer';
import { REVIEW_DIMENSION_DEFINITIONS } from '../scoring';
import type { InterviewerSessionAggregate } from './interviewerSessionReviewV2';
import type { InterviewerAssessmentResult } from './types';

/** 整轮 AI 输入中的一张已评分卡片证据。 */
export interface InterviewerAssessedCardSummary {
  /** 本次 AI 请求内的短证据编号，例如 Q1。 */
  evidenceId: string;
  /** 当前题在本轮中的稳定顺序。 */
  order: number;
  /** 当前题目文本。 */
  questionText: string;
  /** 客户端固定权重生成的单题总分。 */
  totalScore: number;
  /** 五维分数、证据和诊断详情。 */
  dimensions: Record<string, unknown>;
  /** 单题表现摘要。 */
  summary: string;
  /** 当前题提供的能力定性信号。 */
  competencySignals: Array<Record<string, unknown>>;
  /** 当前题识别出的风险标签。 */
  riskFlags: string[];
  /** 当前题之后的建议动作。 */
  suggestedDecision: string;
  /** 建议动作的证据化理由。 */
  decisionRationale?: string;
}

/** 发送给 AI 的确定性聚合；真实存储卡片 ID 只保留在客户端。 */
export type InterviewerSessionAiAggregate = Omit<
  InterviewerSessionAggregate,
  'includedCardIds' | 'excludedCardIds'
>;

/** 只保留跨题归纳所需的单卡证据，并清洗提示注入式文本。 */
export const buildInterviewerAssessedCardSummary = (
  /** 当前已规范化的有效卡片。 */ card: {
    /** 本次请求内的短证据编号。 */ evidenceId: string;
    /** 当前题在本轮中的稳定顺序。 */ order: number;
    /** 当前题目文本。 */ questionText: string;
    /** 客户端确定性单题总分。 */ totalScore: number;
  },
  /** 与当前输入指纹一致的单卡评分。 */ assessment: InterviewerAssessmentResult
): InterviewerAssessedCardSummary => ({
  evidenceId: card.evidenceId,
  order: card.order,
  questionText: sanitizeReviewText(card.questionText),
  totalScore: card.totalScore,
  dimensions: Object.fromEntries(
    REVIEW_DIMENSION_DEFINITIONS.map(definition => {
      const dimension = assessment.dimensions?.[definition.id];
      const detail = dimension?.detail;
      return [
        definition.id,
        {
          score: dimension?.score,
          evidence: sanitizeReviewText(dimension?.evidence ?? ''),
          ...(detail
            ? {
                detail: Object.fromEntries(
                  Object.entries(detail).map(([key, value]) => [
                    key,
                    sanitizeReviewText(typeof value === 'string' ? value : ''),
                  ])
                ),
              }
            : {}),
        },
      ];
    })
  ),
  summary: sanitizeReviewText(assessment.summary),
  competencySignals: (assessment.competencySignals ?? []).map(signal => ({
    competency: sanitizeReviewText(signal.competency),
    signal: signal.signal,
    evidence: sanitizeReviewText(signal.evidence),
  })),
  riskFlags: sanitizeReviewTextArray(assessment.riskFlags),
  suggestedDecision: assessment.suggestedDecision,
  ...(assessment.decisionRationale
    ? { decisionRationale: sanitizeReviewText(assessment.decisionRationale) }
    : {}),
});

/** 从生产聚合中挑选 AI 解释所需字段，避免发送真实卡片 ID。 */
export const buildInterviewerSessionAiAggregate = (
  /** 客户端完整确定性聚合。 */ aggregate: InterviewerSessionAggregate
): InterviewerSessionAiAggregate => ({
  rubricVersion: aggregate.rubricVersion,
  totalCardCount: aggregate.totalCardCount,
  validCardCount: aggregate.validCardCount,
  coverageRatio: aggregate.coverageRatio,
  scoringCoverage: aggregate.scoringCoverage,
  dimensionAverages: aggregate.dimensionAverages,
  contributions: aggregate.contributions,
  overallScore: aggregate.overallScore,
  scoreBand: aggregate.scoreBand,
  decisionCounts: aggregate.decisionCounts,
});

/** 把 AI 返回的短证据编号映射回真实卡片 ID，未知值留给聚合层告警。 */
export const resolveInterviewerSessionEvidenceReferences = (
  /** 短证据编号到真实卡片 ID 的映射。 */ cardIdByEvidenceId: ReadonlyMap<string, string>,
  /** AI 返回的证据编号列表。 */ references: string[]
): string[] =>
  references.map(reference => cardIdByEvidenceId.get(reference) ?? reference);
