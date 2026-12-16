// 面试官整轮评分 v2 的确定性聚合与引用校验。
import { getReviewScoreBand, REVIEW_DIMENSION_DEFINITIONS } from '../scoring';
import type {
  InterviewerSessionCardExclusionReason,
  InterviewerSessionCardAggregationInput,
  InterviewerSessionCardSnapshot,
  InterviewerSessionDimensionScores,
  InterviewerSessionNarrative,
  InterviewerSessionReviewReadyContract,
} from './interviewerSessionReviewV2';
import type { InterviewerAssessmentMetadata } from './types';
import type { InterviewerReviewSafeError } from './types';

const DIMENSION_IDS = REVIEW_DIMENSION_DEFINITIONS.map(item => item.id);

/** 从持久化单卡评分构造整轮聚合所需的最小输入。 */
export interface InterviewerSessionCardSourceInput {
  /** 稳定卡片 ID。 */
  cardId: string;
  /** 面试中的稳定题目顺序。 */
  order: number;
  /** 当前题目文本。 */
  questionText: string;
  /** 当前卡片输入是否仍与评分指纹一致。 */
  assessmentInputMatches: boolean;
  /** 已读取的单卡评分元数据。 */
  assessment?: InterviewerAssessmentMetadata;
}

/** 判定单卡无法进入 v2 聚合时的首要原因。 */
const getExclusionReason = (
  /** 当前单卡聚合输入。 */ input: InterviewerSessionCardSourceInput
): InterviewerSessionCardExclusionReason | undefined => {
  if (!input.assessmentInputMatches) return 'stale';
  if (!input.assessment) return 'unassessed';
  if (input.assessment.version !== 2) return 'legacy';
  if (input.assessment.status === 'error') return 'assessment_error';
  if (input.assessment.status === 'stale') return 'stale';
  if (
    input.assessment.status !== 'ready' ||
    !input.assessment.result ||
    !input.assessment.scoreProfile
  ) {
    return 'incomplete';
  }
  return undefined;
};

/** 把真实单卡 metadata 规范化为不会用缺失值补零的整轮快照。 */
export const buildInterviewerSessionCardSources = (
  /** 按面试顺序读取的单卡及评分状态。 */ inputs: InterviewerSessionCardSourceInput[]
): InterviewerSessionCardAggregationInput[] =>
  inputs.map(input => {
    const exclusionReason = getExclusionReason(input);
    const assessment = input.assessment;
    const result = assessment?.result;
    const common = {
      cardId: input.cardId,
      order: input.order,
      questionTitle: input.questionText.trim(),
      summary: result?.summary?.trim() ?? '',
      decision: result?.suggestedDecision ?? ('change_topic' as const),
      competencySignals: result?.competencySignals ?? [],
      riskFlags: result?.riskFlags ?? [],
      ...(assessment?.insightCompleteness
        ? { sourceInsightCompleteness: assessment.insightCompleteness }
        : {}),
    };
    if (exclusionReason) {
      return { ...common, included: false as const, exclusionReason };
    }
    const scoreProfile = assessment?.scoreProfile;
    if (!scoreProfile) {
      throw new Error('interviewer_session_source_score_profile_missing');
    }
    return {
      ...common,
      included: true as const,
      dimensions: Object.fromEntries(
        DIMENSION_IDS.map(id => [id, scoreProfile.dimensions[id].score])
      ) as InterviewerSessionDimensionScores,
      totalScore: scoreProfile.totalScore,
    };
  });

/** 计算非空有限数值集合的算术平均值。 */
const calculateAverage = (/** 有限分值。 */ values: number[]): number =>
  Math.round(values.reduce((total, value) => total + value, 0) / values.length);

/** 计算总体标准差并取整，表达本轮跨题波动。 */
const calculateVolatility = (/** 有限分值。 */ values: number[]): number => {
  const mean =
    values.reduce((total, value) => total + value, 0) / values.length;
  return Math.round(
    Math.sqrt(
      values.reduce((total, value) => total + (value - mean) ** 2, 0) /
        values.length
    )
  );
};

/** 使用相邻秩线性插值计算指定百分位。 */
const calculatePercentile = (
  /** 待统计的有限分值。 */ values: number[],
  /** 0–1 的目标百分位。 */ percentile: number
): number => {
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * percentile;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lower = sorted[lowerIndex];
  const upper = sorted[upperIndex];
  if (lower === undefined || upper === undefined) {
    throw new Error('interviewer_session_aggregate_percentile_empty');
  }
  return Number((lower + (upper - lower) * (position - lowerIndex)).toFixed(2));
};

/** 根据有效样本数返回不夸大统计可信度的解释级别。 */
const getDistributionQuality = (
  /** 当前维度实际参与统计的样本数。 */ sampleCount: number
): 'insufficient' | 'limited' | 'usable' => {
  if (sampleCount <= 2) return 'insufficient';
  if (sampleCount <= 4) return 'limited';
  return 'usable';
};

/** 判断文本是否具有可展示内容。 */
const hasText = (/** 可能缺失的模型文本。 */ value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0;

/** 根据有效正反证据保守修正模型给出的能力结论极性。 */
const normalizeCompetencyVerdict = (
  /** 模型给出的原始能力结论。 */ verdict: InterviewerSessionNarrative['competencyThemes'][number]['verdict'],
  /** 已校验为本轮有效卡片的正向证据。 */ supportingCardIds: string[],
  /** 已校验为本轮有效卡片的风险证据。 */ concernCardIds: string[]
): InterviewerSessionNarrative['competencyThemes'][number]['verdict'] => {
  if (verdict === 'strength' && supportingCardIds.length === 0) {
    return concernCardIds.length > 0 ? 'mixed' : 'insufficient';
  }
  if (verdict === 'risk' && concernCardIds.length === 0) {
    return supportingCardIds.length > 0 ? 'mixed' : 'insufficient';
  }
  if (
    verdict === 'mixed' &&
    supportingCardIds.length === 0 &&
    concernCardIds.length === 0
  ) {
    return 'insufficient';
  }
  return verdict;
};

/** 判断下一轮计划是否是一条字段完整、可直接使用的单一问题。 */
const isCompleteNextRoundPlanItem = (
  /** AI 返回的一条下一轮考察计划。 */ item: InterviewerSessionReviewReadyContract['nextRoundPlan'][number]
): boolean => {
  const question = item.suggestedQuestion.trim();
  const questionMarkCount = question.match(/[?？]/gu)?.length ?? 0;
  return (
    hasText(item.objective) &&
    hasText(item.positiveSignal) &&
    hasText(item.riskSignal) &&
    hasText(question) &&
    questionMarkCount <= 1
  );
};

/** 读取有效卡片的完整五维，缺失时拒绝构造误导性结果。 */
const readCompleteDimensions = (
  /** 必须满足五维完整性的有效卡片。 */ card: InterviewerSessionCardAggregationInput
): InterviewerSessionDimensionScores => {
  if (
    !card.dimensions ||
    DIMENSION_IDS.some(id => typeof card.dimensions?.[id] !== 'number')
  ) {
    throw new Error(
      `interviewer_session_aggregate_dimensions_incomplete:${card.cardId}`
    );
  }
  return card.dimensions as InterviewerSessionDimensionScores;
};

/** 使用客户端固定权重计算单题总分。 */
const calculateTotalScore = (
  /** 单题完整五维分数。 */ dimensions: InterviewerSessionDimensionScores
): number =>
  Math.round(
    REVIEW_DIMENSION_DEFINITIONS.reduce(
      (total, definition) =>
        total + dimensions[definition.id] * definition.weight,
      0
    )
  );

/** 从单题快照和 AI 解释构造互相一致的整轮评分 v2 结果。 */
export const buildInterviewerSessionReviewV2 = (input: {
  /** 会话全部单题评分快照。 */
  cards: InterviewerSessionCardAggregationInput[];
  /** 已由解析器保留的 AI 证据化解释。 */
  narrative: InterviewerSessionNarrative;
  /** 已由解析器保留的下一轮考察计划。 */
  nextRoundPlan: InterviewerSessionReviewReadyContract['nextRoundPlan'];
  /** 当前请求是否实际携带非空岗位上下文。 */
  hasJobContext?: boolean;
  /** AI 解释失败时的安全错误；数值聚合仍可正常生成。 */
  narrativeError?: InterviewerReviewSafeError;
}): InterviewerSessionReviewReadyContract => {
  const cards = [...input.cards].sort(
    (left, right) => left.order - right.order
  );
  const includedCards = cards.filter(card => card.included);
  if (includedCards.length === 0) {
    throw new Error('interviewer_session_aggregate_requires_included_cards');
  }
  const dimensionsByCard = includedCards.map(readCompleteDimensions);
  const includedCardIds = new Set(includedCards.map(card => card.cardId));
  const invalidReferenceIds: string[] = [];
  const filterReferences = (/** AI 返回的卡片引用。 */ cardIds: string[]) =>
    cardIds.filter(cardId => {
      if (includedCardIds.has(cardId)) return true;
      if (!invalidReferenceIds.includes(cardId))
        invalidReferenceIds.push(cardId);
      return false;
    });
  const coverageRatio = includedCards.length / cards.length;
  const hasDecisionEvidence = includedCards.length >= 3 && coverageRatio >= 0.6;
  const narrative: InterviewerSessionNarrative = {
    ...input.narrative,
    competencyThemes: input.narrative.competencyThemes.map(theme => {
      const supportingCardIds = filterReferences(theme.supportingCardIds);
      const concernCardIds = filterReferences(theme.concernCardIds);
      return {
        ...theme,
        verdict: normalizeCompetencyVerdict(
          theme.verdict,
          supportingCardIds,
          concernCardIds
        ),
        supportingCardIds,
        concernCardIds,
      };
    }),
    riskThemes: input.narrative.riskThemes.map(theme => ({
      ...theme,
      evidenceCardIds: filterReferences(theme.evidenceCardIds),
    })),
    recommendation: {
      ...input.narrative.recommendation,
      decision: hasDecisionEvidence
        ? input.narrative.recommendation.decision
        : 'unknown',
      basis: input.hasJobContext ? 'job_context' : 'interview_evidence_only',
      supportingCardIds: filterReferences(
        input.narrative.recommendation.supportingCardIds
      ),
    },
  };
  const dimensionAverages = Object.fromEntries(
    DIMENSION_IDS.map(id => [
      id,
      calculateAverage(dimensionsByCard.map(dimensions => dimensions[id])),
    ])
  ) as InterviewerSessionDimensionScores;
  const contributions = Object.fromEntries(
    REVIEW_DIMENSION_DEFINITIONS.map(definition => [
      definition.id,
      Number((dimensionAverages[definition.id] * definition.weight).toFixed(1)),
    ])
  ) as InterviewerSessionDimensionScores;
  const overallScore = Math.round(
    Object.values(contributions).reduce((total, value) => total + value, 0)
  );
  const decisionCounts = { pass: 0, follow_up: 0, change_topic: 0, risk: 0 };
  for (const card of includedCards) decisionCounts[card.decision] += 1;
  const cardsWithTotals: InterviewerSessionCardSnapshot[] = cards.map(card =>
    card.included
      ? {
          ...card,
          totalScore: calculateTotalScore(readCompleteDimensions(card)),
        }
      : card
  );
  const dimensionDistributions = Object.fromEntries(
    DIMENSION_IDS.map(id => {
      const values = dimensionsByCard.map(dimensions => dimensions[id]);
      return [
        id,
        {
          sampleCount: values.length,
          distributionQuality: getDistributionQuality(values.length),
          average: dimensionAverages[id],
          lowerQuartile: calculatePercentile(values, 0.25),
          upperQuartile: calculatePercentile(values, 0.75),
          minimum: Math.min(...values),
          maximum: Math.max(...values),
          volatility: calculateVolatility(values),
        },
      ];
    })
  ) as InterviewerSessionReviewReadyContract['report']['dimensionDistributions'];
  const narrativeSections = [
    hasText(narrative.overallSummary),
    narrative.competencyThemes.length > 0 &&
      narrative.competencyThemes.every(
        theme =>
          hasText(theme.summary) &&
          hasText(theme.nextProbe) &&
          (theme.supportingCardIds.length > 0 ||
            theme.concernCardIds.length > 0)
      ),
    narrative.riskStatus === 'none' ||
      (narrative.riskThemes.length > 0 &&
        narrative.riskThemes.every(
          theme =>
            hasText(theme.summary) &&
            hasText(theme.verification) &&
            theme.evidenceCardIds.length > 0
        )),
    hasText(narrative.recommendation.rationale) &&
      (narrative.recommendation.decision === 'unknown'
        ? narrative.recommendation.reservations.length > 0
        : narrative.recommendation.supportingCardIds.length > 0 &&
          (!['mixed', 'no'].includes(narrative.recommendation.decision) ||
            narrative.recommendation.reservations.length > 0)),
    input.nextRoundPlan.length > 0 &&
      input.nextRoundPlan.every(isCompleteNextRoundPlanItem),
  ];
  const narrativeCompleted = narrativeSections.filter(Boolean).length;
  const sourceInsightCompleteness = includedCards.reduce(
    (total, card) => ({
      completed:
        total.completed + (card.sourceInsightCompleteness?.completed ?? 0),
      expected:
        total.expected + (card.sourceInsightCompleteness?.expected ?? 0),
    }),
    { completed: 0, expected: 0 }
  );
  const sourceInsightRatio =
    sourceInsightCompleteness.expected > 0
      ? sourceInsightCompleteness.completed / sourceInsightCompleteness.expected
      : 0;

  return {
    contractVersion: 2,
    report: {
      aggregate: {
        rubricVersion: 1,
        totalCardCount: cards.length,
        validCardCount: includedCards.length,
        coverageRatio,
        scoringCoverage: {
          completed: includedCards.length,
          expected: cards.length,
          ratio: includedCards.length / cards.length,
        },
        includedCardIds: [...includedCardIds],
        excludedCardIds: cards
          .filter(card => !card.included)
          .map(card => card.cardId),
        dimensionAverages,
        contributions,
        overallScore,
        scoreBand: getReviewScoreBand(overallScore),
        decisionCounts,
      },
      cards: cardsWithTotals,
      dimensionDistributions,
      narrative,
      quality: {
        narrativeStatus: input.narrativeError
          ? 'error'
          : narrativeCompleted === narrativeSections.length
            ? 'ready'
            : 'partial',
        ...(input.narrativeError
          ? { narrativeError: input.narrativeError }
          : {}),
        sourceInsightCompleteness: {
          ...sourceInsightCompleteness,
          ratio: sourceInsightRatio,
        },
        narrativeCompleteness: {
          completed: narrativeCompleted,
          expected: narrativeSections.length,
          ratio: narrativeCompleted / narrativeSections.length,
        },
        warnings: [
          ...invalidReferenceIds.map(cardId => ({
            code: 'invalid_evidence_reference' as const,
            cardId,
          })),
          ...(!hasDecisionEvidence
            ? [{ code: 'insufficient_decision_evidence' as const }]
            : []),
        ],
      },
    },
    nextRoundPlan: [...input.nextRoundPlan].sort(
      (left, right) => left.priority - right.priority
    ),
  };
};
