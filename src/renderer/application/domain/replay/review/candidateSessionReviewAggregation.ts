// 面试者整轮复盘 v2 的确定性聚合、来源筛选与引用校验。

import {
  calculateImprovementOpportunities,
  REVIEW_DIMENSION_DEFINITIONS,
} from '../scoring';
import type {
  CandidateSessionCardExclusionReason,
  CandidateSessionCardSnapshot,
  CandidateSessionDimensionScores,
  CandidateSessionNarrative,
  CandidateSessionQualityWarning,
  CandidateSessionReviewReadyContract,
  CandidateSessionStudyPlan,
} from './candidateSessionReviewV2';
import type { CardReviewMetadata } from './types';
import { buildCandidateSessionStatistics } from './candidateSessionReviewStatistics';

const DIMENSION_IDS = REVIEW_DIMENSION_DEFINITIONS.map(item => item.id);

/** 构造单卡整轮快照所需的最小生产输入。 */
export interface CandidateSessionCardSourceInput {
  /** 真实卡片 ID。 */
  cardId: string;
  /** 面试中的稳定题序。 */
  order: number;
  /** 原始题目文本。 */
  questionText: string;
  /** 单卡输入是否仍与 ready 复盘指纹一致。 */
  reviewInputMatches: boolean;
  /** 当前题卡是否仍包含实际回答；未指定时兼容历史调用方。 */
  hasCandidateAnswer?: boolean;
  /** 已读取的单卡复盘 metadata。 */
  review?: CardReviewMetadata;
}

/** 返回单卡不能进入候选人表现聚合的首要原因。 */
const getExclusionReason = (
  /** 当前单卡来源。 */ input: CandidateSessionCardSourceInput
): CandidateSessionCardExclusionReason | undefined => {
  if (input.hasCandidateAnswer === false) return 'no_candidate_answer';
  if (!input.reviewInputMatches) return 'stale';
  if (!input.review) return 'unreviewed';
  if (input.review.version !== 2) return 'legacy';
  if (input.review.status === 'error') return 'review_error';
  if (input.review.status === 'stale') return 'stale';
  if (input.review.inputCompleteness !== 'with_candidate_answer') {
    return 'no_candidate_answer';
  }
  if (input.review.scoreProfile?.rubricVersion !== 1) return 'rubric_mismatch';
  if (input.review.status !== 'ready' || !input.review.scoreProfile) {
    return 'incomplete';
  }
  return undefined;
};

/** 从单卡五维详情中按稳定规则选择主要优势和缺口。 */
const selectCardInsights = (
  /** 当前单卡复盘。 */ review: CardReviewMetadata
): { strength: string; gap: string } => {
  const dimensions = review.dimensions ?? {};
  const strongest = [...REVIEW_DIMENSION_DEFINITIONS].sort(
    (left, right) =>
      (dimensions[right.id]?.score ?? -1) - (dimensions[left.id]?.score ?? -1)
  );
  const opportunities = calculateImprovementOpportunities(dimensions);
  const strength = strongest
    .map(item => dimensions[item.id]?.detail?.strength?.trim())
    .find(Boolean);
  const gap = opportunities
    .map(item => dimensions[item.dimensionId]?.detail?.gap?.trim())
    .find(Boolean);
  return {
    strength: strength ?? review.globalDetail?.strength?.trim() ?? '',
    gap: gap ?? review.globalDetail?.gap?.trim() ?? '',
  };
};

/** 把持久化单卡复盘转换为整轮聚合快照。 */
export const buildCandidateSessionCardSources = (
  /** 按真实面试顺序排列的单卡来源。 */ inputs: CandidateSessionCardSourceInput[]
): CandidateSessionCardSnapshot[] =>
  inputs.map(input => {
    const exclusionReason = getExclusionReason(input);
    const review = input.review;
    const insights = review
      ? selectCardInsights(review)
      : { strength: '', gap: '' };
    const common = {
      cardId: input.cardId,
      order: input.order,
      questionTitle: input.questionText.trim(),
      summary: review?.overall?.summary?.trim() ?? '',
      strength: insights.strength,
      gap: insights.gap,
      reviewFocus: review?.reviewFocus?.trim() ?? '',
      priority: review?.priority ?? ('medium' as const),
      ...(review?.insightCompleteness
        ? { sourceInsightCompleteness: review.insightCompleteness }
        : {}),
    };
    if (exclusionReason) {
      return { ...common, included: false, exclusionReason };
    }
    const profile = review?.scoreProfile;
    if (!profile) throw new Error('candidate_session_score_profile_missing');
    return {
      ...common,
      included: true,
      dimensions: Object.fromEntries(
        DIMENSION_IDS.map(id => [id, profile.dimensions[id].score])
      ) as CandidateSessionDimensionScores,
      totalScore: profile.totalScore,
    };
  });

/** 判断值是否包含可展示文本。 */
const hasText = (/** 可能缺失的 AI 字段。 */ value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0;

/** 构造数值、引用和解释互相一致的候选人整轮 v2 结果。 */
export const buildCandidateSessionReviewV2 = (input: {
  /** 会话全部单卡快照。 */
  cards: CandidateSessionCardSnapshot[];
  /** 已解析的 AI 跨题解释。 */
  narrative: CandidateSessionNarrative;
  /** 已解析的轻量复习计划。 */
  studyPlan: CandidateSessionStudyPlan;
  /** AI 短引用校验产生的质量告警。 */
  warnings?: CandidateSessionQualityWarning[];
  /** AI 解读失败时的安全错误；存在时不影响确定性报告生成。 */
  narrativeError?: import('./types').ReviewSafeError;
}): CandidateSessionReviewReadyContract => {
  const cards = [...input.cards].sort(
    (left, right) => left.order - right.order
  );
  const { aggregate, statistics } = buildCandidateSessionStatistics(cards);
  const includedCards = cards.filter(card => card.included);
  const sourceCompleteness = includedCards.reduce(
    (total, card) => ({
      completed:
        total.completed + (card.sourceInsightCompleteness?.completed ?? 0),
      expected:
        total.expected + (card.sourceInsightCompleteness?.expected ?? 0),
    }),
    { completed: 0, expected: 0 }
  );
  const narrativeSections = [
    hasText(input.narrative.overallSummary),
    hasText(input.narrative.trendExplanation),
    input.narrative.stableStrengths.length > 0,
    input.narrative.recurringGaps.length > 0 ||
      input.narrative.recurringGapStatus === 'none',
    ...DIMENSION_IDS.flatMap(id => {
      const insight = input.narrative.dimensionInsights[id];
      return [
        hasText(insight?.summary),
        Boolean(
          insight?.representativeEvidence.some(item => hasText(item.evidence))
        ),
        hasText(insight?.recurringGap),
        hasText(insight?.nextAction),
      ];
    }),
    input.studyPlan.phases.length > 0,
  ];
  const narrativeCompleted = narrativeSections.filter(Boolean).length;
  const narrativeExpected = narrativeSections.length;
  return {
    contractVersion: 2,
    report: {
      aggregate,
      cards,
      statistics,
      narrative: input.narrative,
      quality: {
        narrativeStatus: input.narrativeError
          ? 'error'
          : narrativeCompleted === narrativeExpected
            ? 'ready'
            : 'partial',
        ...(input.narrativeError
          ? { narrativeError: input.narrativeError }
          : {}),
        sourceInsightCompleteness: {
          ...sourceCompleteness,
          ratio:
            sourceCompleteness.expected > 0
              ? sourceCompleteness.completed / sourceCompleteness.expected
              : 0,
        },
        narrativeCompleteness: {
          completed: narrativeCompleted,
          expected: narrativeExpected,
          ratio: narrativeCompleted / narrativeExpected,
        },
        warnings: [
          ...(includedCards.length < 4
            ? ([{ code: 'insufficient_distribution_sample' }] as const)
            : []),
          ...(input.warnings ?? []),
        ],
      },
    },
    studyPlan: input.studyPlan,
  };
};
