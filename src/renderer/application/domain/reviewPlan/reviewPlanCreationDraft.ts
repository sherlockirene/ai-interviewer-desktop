// 从整轮复盘确定性建立并更新计划创建草稿。

import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import type {
  ReviewPlanCreationDirection,
  ReviewPlanCreationDraft,
  ReviewPlanCreationDraftValidation,
  ReviewPriority,
} from 'shared/review-plan/types';

const PRIORITY_RANK: Record<ReviewPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const DIMENSION_LABELS = {
  relevance: '切题度',
  reliability: '可靠性',
  coverage: '完整度',
  substantiation: '说服力',
  clarity: '清晰度',
} as const;

const readTotalScore = (
  /** 已被整轮报告判定为有效的卡片。 */
  card: CandidateSessionReviewReadyContract['report']['cards'][number]
): number | undefined => {
  if (
    typeof card.totalScore === 'number' &&
    Number.isFinite(card.totalScore)
  ) {
    return card.totalScore;
  }
  if (
    !card.dimensions ||
    REVIEW_DIMENSION_DEFINITIONS.some(
      definition => typeof card.dimensions?.[definition.id] !== 'number'
    )
  ) {
    return undefined;
  }
  return Math.round(
    REVIEW_DIMENSION_DEFINITIONS.reduce(
      (total, definition) =>
        total + (card.dimensions?.[definition.id] ?? 0) * definition.weight,
      0
    )
  );
};

/** 已通过客户端校验的 AI 方向输入。 */
export interface SessionReviewDirectionDraftInput {
  /** 已持久化方向提案标识。 */
  proposalId: string;
  /** 方向标题。 */
  title: string;
  /** 方向推荐原因。 */
  reason: string;
  /** 完成方向后的预期改善。 */
  expectedOutcome: string;
  /** 用户可理解的重点能力维度。 */
  focusDimensions: string[];
  /** 当前方向优先级。 */
  priority: ReviewPriority;
  /** 方向引用并通过短编号校验的真实卡片。 */
  relatedCardIds: string[];
}

/** 建立整轮复盘计划草稿所需的冻结输入。 */
export interface CreateSessionReviewPlanDraftInput {
  /** 当前面试会话标识。 */
  sessionId: string;
  /** 当前整轮复盘输入的稳定指纹。 */
  reviewFingerprint: string;
  /** 已完成客户端确定性聚合的整轮复盘。 */
  review: CandidateSessionReviewReadyContract;
  /** 用户选择的可选 AI 方向；缺失表示自行创建。 */
  direction?: SessionReviewDirectionDraftInput;
}

const createDeterministicDirection = (
  /** 不依赖 AI 方向的整轮复盘。 */
  review: CandidateSessionReviewReadyContract
): ReviewPlanCreationDirection => {
  const focusDimensions = Object.entries(
    review.report.aggregate.dimensionAverages
  )
    .sort((left, right) => left[1] - right[1])
    .slice(0, 2)
    .map(([dimensionId]) => {
      return DIMENSION_LABELS[dimensionId as keyof typeof DIMENSION_LABELS];
    });
  return {
    title: '本轮重点复习',
    reason:
      review.report.narrative.recurringGaps.filter(Boolean).join('；') ||
      '根据本轮有效单卡复盘整理需要优先巩固的内容。',
    expectedOutcome: '逐题补齐复习重点，并形成更完整稳定的回答。',
    focusDimensions,
    priority: 'high',
    provenance: 'deterministic',
  };
};

/** 从整轮复盘建立 AI 方向或手动入口共用的创建草稿。 */
export const createSessionReviewPlanDraft = (
  /** 当前整轮复盘和可选方向。 */ input: CreateSessionReviewPlanDraftInput
): ReviewPlanCreationDraft => {
  const candidateCards = input.review.report.cards
    .flatMap(card => {
      if (!card.included) return [];
      const totalScore = readTotalScore(card);
      return totalScore === undefined ? [] : [{ card, totalScore }];
    })
    .sort((left, right) => left.card.order - right.card.order)
    .map(({ card, totalScore }) => ({
      cardId: card.cardId,
      order: card.order,
      questionTitle: card.questionTitle,
      reviewFocus: card.reviewFocus,
      priority: card.priority,
      totalScore,
    }));
  const candidateIds = new Set(candidateCards.map(card => card.cardId));
  const selectedCardIds = input.direction
    ? [...new Set(input.direction.relatedCardIds)].filter(cardId =>
        candidateIds.has(cardId)
      )
    : input.review.studyPlan.priorityCards
        .map(card => card.cardId)
        .filter(cardId => candidateIds.has(cardId));
  if (selectedCardIds.length === 0) {
    selectedCardIds.push(
      ...[...candidateCards]
        .sort(
          (left, right) =>
            PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority] ||
            left.totalScore - right.totalScore ||
            left.order - right.order
        )
        .slice(0, 3)
        .map(card => card.cardId)
    );
  }
  const direction = input.direction
    ? {
        title: input.direction.title,
        reason: input.direction.reason,
        expectedOutcome: input.direction.expectedOutcome,
        focusDimensions: input.direction.focusDimensions,
        priority: input.direction.priority,
        provenance: 'ai' as const,
      }
    : createDeterministicDirection(input.review);
  return {
    source: input.direction
      ? {
          kind: 'ai_direction',
          proposalId: input.direction.proposalId,
          sessionId: input.sessionId,
          reviewFingerprint: input.reviewFingerprint,
        }
      : {
          kind: 'manual_session',
          sessionId: input.sessionId,
          reviewFingerprint: input.reviewFingerprint,
        },
    direction,
    candidateCards,
    selectedCardIds,
    destination: { kind: 'new_plan' },
    userOverrides: {},
  };
};

/** 设置候选卡片是否进入当前草稿，并保持真实题序与去重。 */
export const setReviewPlanDraftCardSelected = (
  /** 当前不可变草稿。 */ draft: ReviewPlanCreationDraft,
  /** 待更新的真实卡片标识。 */ cardId: string,
  /** 是否选择当前卡片。 */ selected: boolean
): ReviewPlanCreationDraft => {
  const candidateIds = new Set(
    draft.candidateCards.map(candidate => candidate.cardId)
  );
  if (!candidateIds.has(cardId)) return draft;
  const selectedSet = new Set(draft.selectedCardIds);
  if (selected) selectedSet.add(cardId);
  else selectedSet.delete(cardId);
  return {
    ...draft,
    selectedCardIds: draft.candidateCards
      .map(candidate => candidate.cardId)
      .filter(candidateId => selectedSet.has(candidateId)),
  };
};

/** 校验当前草稿能否进入持久化计划生成任务。 */
export const validateReviewPlanCreationDraft = (
  /** 待确认的计划创建草稿。 */ draft: ReviewPlanCreationDraft
): ReviewPlanCreationDraftValidation => {
  if (draft.candidateCards.length === 0) {
    return { canSubmit: false, reason: 'no_candidate_cards' };
  }
  if (draft.selectedCardIds.length === 0) {
    return { canSubmit: false, reason: 'no_selected_cards' };
  }
  return { canSubmit: true };
};
