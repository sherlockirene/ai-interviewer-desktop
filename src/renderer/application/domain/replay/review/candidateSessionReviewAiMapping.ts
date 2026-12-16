// 面试者整轮复盘 v2 的 AI 传输映射、短引用校验与结果恢复。

import type {
  ReplaySessionReviewedCard,
  ReplaySessionReviewTaskInput,
} from 'lib/ai/taskSpecs/replayReviewTaskSpecs';
import type { ReplaySessionReviewV2Result } from 'lib/ai/resultInterpreters/interpretReplayReviewResult';
import {
  REVIEW_DIMENSION_DEFINITIONS,
  type ReviewDimensionId,
} from '../scoring';
import {
  sanitizeReviewText,
  sanitizeReviewTextArray,
} from './reviewTextSanitizer';
import { buildCandidateSessionReviewV2 } from './candidateSessionReviewAggregation';
import type {
  CandidateSessionCardSnapshot,
  CandidateSessionNarrative,
  CandidateSessionQualityWarning,
  CandidateSessionReviewReadyContract,
  CandidateSessionStudyPlan,
} from './candidateSessionReviewV2';
import type { CardReviewMetadata, ReviewSafeError } from './types';

const DIMENSION_IDS = REVIEW_DIMENSION_DEFINITIONS.map(item => item.id);

/** 清洗允许缺失的弱模型文本字段。 */
const sanitizeOptionalText = (/** 可选文本。 */ value?: string): string =>
  sanitizeReviewText(value ?? '');

/** 整轮 AI 映射所需的单卡复盘来源。 */
export interface CandidateSessionReviewAiSource {
  /** 客户端真实卡片 ID。 */
  cardId: string;
  /** 当前 ready 单卡复盘。 */
  review?: CardReviewMetadata;
}

/** AI 请求前冻结的确定性报告和短引用映射。 */
export interface PreparedCandidateSessionReview {
  /** 不含会话 ID 的 AI 正文输入。 */
  aiPayload: Omit<ReplaySessionReviewTaskInput, 'sessionId'>;
  /** 尚未添加 AI 解释的确定性报告。 */
  deterministicReport: CandidateSessionReviewReadyContract;
  /** 短证据编号到真实卡片 ID 的映射。 */
  evidenceToCardId: ReadonlyMap<string, string>;
}

const sanitizeDimension = (
  /** 单卡某一维的部分输出。 */ dimension: NonNullable<
    CardReviewMetadata['dimensions']
  >[ReviewDimensionId]
): Record<string, unknown> | undefined => {
  if (!dimension) return undefined;
  const detail = dimension.detail;
  const compactDetail = detail
    ? Object.fromEntries(
        [
          ['strength', sanitizeOptionalText(detail.strength)],
          ['gap', sanitizeOptionalText(detail.gap)],
          ['improvementAction', sanitizeOptionalText(detail.improvementAction)],
        ].filter((entry): entry is [string, string] => Boolean(entry[1]))
      )
    : {};
  return {
    score: dimension.score,
    ...(sanitizeOptionalText(dimension.evidence)
      ? { evidence: sanitizeOptionalText(dimension.evidence) }
      : {}),
    ...(Object.keys(compactDetail).length > 0 ? { detail: compactDetail } : {}),
  };
};

const buildReviewedCard = (
  /** 当前单卡聚合快照。 */ card: CandidateSessionCardSnapshot,
  /** 对应的持久化单卡复盘。 */ review: CardReviewMetadata,
  /** 本次请求内短证据编号。 */ evidenceId: string
): ReplaySessionReviewedCard => ({
  evidenceId,
  order: card.order,
  questionTitle: sanitizeReviewText(card.questionTitle).slice(0, 180),
  totalScore: card.totalScore ?? 0,
  dimensions: Object.fromEntries(
    DIMENSION_IDS.flatMap(dimensionId => {
      const dimension = sanitizeDimension(review.dimensions?.[dimensionId]);
      return dimension ? [[dimensionId, dimension]] : [];
    })
  ),
  summary: sanitizeReviewText(card.summary),
  reviewFocus: sanitizeReviewText(card.reviewFocus),
  priority: card.priority,
});

/** 构造不泄露真实卡片 ID、但保留全部高价值聚合事实的 AI 输入。 */
export const prepareCandidateSessionReview = (input: {
  /** 按真实题序排列的全部单卡快照。 */
  cards: CandidateSessionCardSnapshot[];
  /** 单卡 ID 与 ready 复盘来源。 */
  sources: CandidateSessionReviewAiSource[];
}): PreparedCandidateSessionReview => {
  const deterministicReport = buildCandidateSessionReviewV2({
    cards: input.cards,
    narrative: {
      overallSummary: '',
      trendExplanation: '',
      stableStrengths: [],
      recurringGaps: [],
      dimensionInsights: {},
    },
    studyPlan: { priorityCards: [], phases: [] },
  });
  const sourceByCardId = new Map(
    input.sources.map(source => [source.cardId, source.review])
  );
  const evidenceToCardId = new Map<string, string>();
  const cardIdToEvidence = new Map<string, string>();
  deterministicReport.report.cards.forEach((card, index) => {
    const evidenceId = `Q${index + 1}`;
    evidenceToCardId.set(evidenceId, card.cardId);
    cardIdToEvidence.set(card.cardId, evidenceId);
  });
  const reviewedCards = deterministicReport.report.cards.flatMap(card => {
    if (!card.included) return [];
    const review = sourceByCardId.get(card.cardId);
    const evidenceId = cardIdToEvidence.get(card.cardId);
    if (!review || !evidenceId) return [];
    return [buildReviewedCard(card, review, evidenceId)];
  });
  const statistics = deterministicReport.report.statistics;
  const aggregate = deterministicReport.report.aggregate;
  return {
    deterministicReport,
    evidenceToCardId,
    aiPayload: {
      aggregate: {
        rubricVersion: aggregate.rubricVersion,
        totalCardCount: aggregate.totalCardCount,
        validCardCount: aggregate.validCardCount,
        coverageRatio: aggregate.coverageRatio,
        dimensionAverages: aggregate.dimensionAverages,
        overallScore: aggregate.overallScore,
        scoreBand: aggregate.scoreBand,
        scoreTrend: statistics.scoreTrend.map(point => ({
          evidenceId: cardIdToEvidence.get(point.cardId),
          order: point.order,
          value: point.value,
        })),
        improvementLeverage: statistics.improvementLeverage.map(item => ({
          dimensionId: item.dimensionId,
          score: item.score,
          opportunity: item.opportunity,
        })),
        scoreChange: statistics.scoreChange,
        scoreVolatility: statistics.scoreVolatility,
      },
      reviewedCards,
      excludedCards: deterministicReport.report.cards.flatMap(card => {
        if (card.included) return [];
        const evidenceId = cardIdToEvidence.get(card.cardId);
        return evidenceId && card.exclusionReason
          ? [{ evidenceId, reason: card.exclusionReason }]
          : [];
      }),
    },
  };
};

const addWarning = (
  /** 待追加的告警集合。 */ warnings: CandidateSessionQualityWarning[],
  /** 新发现的引用告警。 */ warning: CandidateSessionQualityWarning
): void => {
  const key = JSON.stringify(warning);
  if (!warnings.some(item => JSON.stringify(item) === key))
    warnings.push(warning);
};

/** 从发送给模型的冻结单卡输入中读取对应维度的可信证据正文。 */
const readTrustedDimensionEvidence = (
  /** 请求前冻结的整轮输入。 */ prepared: PreparedCandidateSessionReview,
  /** AI 选择的本次请求短证据编号。 */ evidenceId: string,
  /** 当前正在恢复的固定维度。 */ dimensionId: ReviewDimensionId
): string => {
  const card = prepared.aiPayload.reviewedCards.find(
    item => item.evidenceId === evidenceId
  );
  const dimension = card?.dimensions[dimensionId];
  if (!dimension || typeof dimension !== 'object') return '';
  const evidence = (dimension as Record<string, unknown>).evidence;
  return typeof evidence === 'string' ? sanitizeReviewText(evidence) : '';
};

/** 校验 AI 短引用并恢复真实卡片 ID，数值始终沿用客户端结果。 */
export const finalizeCandidateSessionReview = (input: {
  /** 请求前冻结的确定性报告和映射。 */
  prepared: PreparedCandidateSessionReview;
  /** 公共解析器恢复后的弱模型兼容结果。 */
  aiResult: ReplaySessionReviewV2Result;
  /** AI 解读失败时的安全错误；确定性报告仍照常输出。 */
  narrativeError?: ReviewSafeError;
  /** 供应商是否因上下文或输出长度截断结果。 */
  providerOutputTruncated?: boolean;
}): CandidateSessionReviewReadyContract => {
  const warnings: CandidateSessionQualityWarning[] = [];
  if (input.providerOutputTruncated) {
    addWarning(warnings, { code: 'provider_output_truncated' });
  }
  const mapEvidenceId = (
    /** 模型返回的短证据编号。 */ evidenceId: string,
    /** 当前引用所属的展示区域。 */ kind: 'evidence' | 'study'
  ): string | undefined => {
    const cardId = input.prepared.evidenceToCardId.get(evidenceId);
    const included =
      input.prepared.deterministicReport.report.aggregate.includedCardIds.includes(
        cardId ?? ''
      );
    if (cardId && included) return cardId;
    addWarning(warnings, {
      code:
        kind === 'study'
          ? 'invalid_study_reference'
          : 'invalid_evidence_reference',
      evidenceId,
    });
    return undefined;
  };
  const dimensionInsights = Object.fromEntries(
    DIMENSION_IDS.flatMap(dimensionId => {
      const insight = input.aiResult.dimensionInsights[dimensionId];
      if (!insight) return [];
      return [
        [
          dimensionId,
          {
            summary: sanitizeReviewText(insight.summary),
            representativeEvidence: insight.representativeEvidence.flatMap(
              evidence => {
                const cardId = mapEvidenceId(evidence.evidenceId, 'evidence');
                const trustedEvidence = readTrustedDimensionEvidence(
                  input.prepared,
                  evidence.evidenceId,
                  dimensionId
                );
                return cardId && trustedEvidence
                  ? [
                      {
                        cardId,
                        evidence: trustedEvidence,
                      },
                    ]
                  : [];
              }
            ),
            recurringGap: sanitizeReviewText(insight.recurringGap),
            nextAction: sanitizeReviewText(insight.nextAction),
          },
        ],
      ];
    })
  ) as CandidateSessionNarrative['dimensionInsights'];
  const explanationByCardId = new Map<string, string>();
  for (const item of input.aiResult.priorityCardExplanations) {
    const cardId = mapEvidenceId(item.evidenceId, 'evidence');
    if (cardId && !explanationByCardId.has(cardId)) {
      explanationByCardId.set(cardId, sanitizeReviewText(item.reason));
    }
  }
  const priorityRank = { high: 0, medium: 1, low: 2 } as const;
  const priorityCards = input.prepared.deterministicReport.report.cards
    .filter(card => card.included)
    .sort(
      (left, right) =>
        priorityRank[left.priority] - priorityRank[right.priority] ||
        (left.totalScore ?? 0) - (right.totalScore ?? 0) ||
        left.order - right.order
    )
    .slice(0, 3)
    .map(card => ({
      cardId: card.cardId,
      reason:
        explanationByCardId.get(card.cardId) ||
        sanitizeReviewText(card.gap || card.reviewFocus) ||
        '建议优先回看本题。',
      reviewFocus: sanitizeReviewText(card.reviewFocus),
      priority: card.priority,
    }));
  const phases = input.aiResult.studyPhases.map((phase, index) => ({
    order: Number.isFinite(phase.order) ? phase.order : index + 1,
    title: sanitizeReviewText(phase.title),
    objective: sanitizeReviewText(phase.objective),
    actions: sanitizeReviewTextArray(phase.actions),
    relatedCardIds: phase.relatedEvidenceIds.flatMap(evidenceId => {
      const cardId = mapEvidenceId(evidenceId, 'study');
      return cardId ? [cardId] : [];
    }),
    successCriteria: sanitizeReviewText(phase.successCriteria),
  }));
  const narrative: CandidateSessionNarrative = {
    overallSummary: sanitizeReviewText(input.aiResult.overallSummary),
    trendExplanation: sanitizeReviewText(input.aiResult.trendExplanation),
    stableStrengths: sanitizeReviewTextArray(input.aiResult.stableStrengths),
    ...(input.aiResult.recurringGapStatus
      ? { recurringGapStatus: input.aiResult.recurringGapStatus }
      : {}),
    recurringGaps: sanitizeReviewTextArray(input.aiResult.recurringGaps),
    dimensionInsights,
  };
  const studyPlan: CandidateSessionStudyPlan = { priorityCards, phases };
  return buildCandidateSessionReviewV2({
    cards: input.prepared.deterministicReport.report.cards,
    narrative,
    studyPlan,
    warnings,
    narrativeError: input.narrativeError,
  });
};
