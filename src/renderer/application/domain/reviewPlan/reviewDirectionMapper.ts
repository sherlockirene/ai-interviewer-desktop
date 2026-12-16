// 将已完成整轮复盘确定性映射为可持久化的轻量复习方向。
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type {
  ReviewPriority,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { ReviewDimensionId } from '../replay/scoring';

const DEFAULT_DIMENSION_LABELS: Record<ReviewDimensionId, string> = {
  relevance: '切题度',
  reliability: '可靠性',
  coverage: '完整度',
  substantiation: '说服力',
  clarity: '清晰度',
} as const;
const PRIORITY_RANK: Record<ReviewPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/** 把整轮复盘中的轻量阶段转换成用户可选择的方向提案。 */
export const mapSessionReviewToDirectionProposals = (input: {
  /** 方向来源面试会话。 */
  sessionId: string;
  /** 整轮复盘输入稳定指纹。 */
  reviewFingerprint: string;
  /** 已通过客户端短引用校验的整轮复盘。 */
  review: CandidateSessionReviewReadyContract;
  /** 方向创建时间。 */
  createdAt: number;
  /** 生成稳定方向标识的函数；参数从 1 开始。 */
  createId: (index: number) => string;
  /** 当前界面的维度译名；省略时保留既有简体中文默认值。 */
  dimensionLabels?: Record<ReviewDimensionId, string>;
}): StudyDirectionProposal[] => {
  const dimensionLabels = input.dimensionLabels ?? DEFAULT_DIMENSION_LABELS;
  const includedCardIds = new Set(
    input.review.report.aggregate.includedCardIds
  );
  const cardById = new Map(
    input.review.report.cards.map(card => [card.cardId, card])
  );
  return input.review.studyPlan.phases.flatMap((phase, phaseIndex) => {
    const relatedCardIds = [...new Set(phase.relatedCardIds)].filter(cardId =>
      includedCardIds.has(cardId)
    );
    if (!phase.title.trim() || relatedCardIds.length === 0) return [];
    const relatedCards = relatedCardIds.flatMap(cardId => {
      const card = cardById.get(cardId);
      return card ? [card] : [];
    });
    const dimensionScores = Object.keys(DEFAULT_DIMENSION_LABELS).map(dimensionId => {
      const scores = relatedCards.flatMap(card => {
        const value = card.dimensions?.[
          dimensionId as ReviewDimensionId
        ];
        return typeof value === 'number' ? [value] : [];
      });
      return {
        dimensionId: dimensionId as ReviewDimensionId,
        average:
          scores.length > 0
            ? scores.reduce((sum, value) => sum + value, 0) / scores.length
            : Number.POSITIVE_INFINITY,
      };
    });
    const focusDimensions = dimensionScores
      .sort((left, right) => left.average - right.average)
      .filter(item => Number.isFinite(item.average))
      .slice(0, 2)
      .map(item => dimensionLabels[item.dimensionId]);
    const priority = relatedCards
      .map(card => card.priority)
      .sort((left, right) => PRIORITY_RANK[left] - PRIORITY_RANK[right])[0] ??
      'medium';
    const evidenceIds = relatedCardIds.flatMap(cardId => {
      const order = cardById.get(cardId)?.order;
      return order ? [`Q${order}`] : [];
    });
    const id = input.createId(phaseIndex + 1);
    return [
      {
        id,
        source: {
          kind: 'session_review' as const,
          sessionId: input.sessionId,
          reviewFingerprint: input.reviewFingerprint,
        },
        suggestion: {
          id: `${id}:suggestion`,
          title: phase.title.trim(),
          reason:
            phase.actions.filter(Boolean).join('；') || phase.objective.trim(),
          expectedOutcome:
            phase.successCriteria.trim() || phase.objective.trim(),
          relatedEvidenceIds: evidenceIds,
          focusDimensions,
          priority,
        },
        relatedCardIds,
        inputFingerprint: input.reviewFingerprint,
        status: 'available' as const,
        createdAt: input.createdAt,
      },
    ];
  });
};
