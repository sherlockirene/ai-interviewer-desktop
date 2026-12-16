// 将计划卡片的练习、AI 复盘、自评与 FSRS 日志聚合为阶段可消费的掌握快照。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

/** 掌握度聚合任务的输入事实。 */
export interface ReviewPlanMasteryAggregationInput {
  /** 当前不可变计划版本及其卡片引用。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前计划内可能包含的全部练习事实。 */
  attempts: PracticeAttempt[];
  /** 按练习标识索引的单卡 AI 复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前计划卡片的不可变 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 可选的阶段卡片范围；省略时聚合整个计划。 */
  cardIds?: readonly string[];
  /** 本次确定性聚合时间。 */
  evaluatedAt: number;
}

/** 一张卡在当前计划中的最新掌握事实。 */
export interface ReviewPlanCardMastery {
  /** 原子卡片标识。 */
  cardId: string;
  /** 最新有效分数；没有 AI 或自评时为空。 */
  score?: number;
  /** 当前分数由哪些事实共同支持。 */
  source: 'ai_and_self' | 'ai' | 'self' | 'none';
  /** 只有单一来源或没有来源时标记为低置信度。 */
  lowConfidence: boolean;
  /** 最新一次用户自评。 */
  latestRating?: PracticeAttempt['selfRating'];
  /** 是否存在有效完成态回答证据。 */
  practiced: boolean;
  /** 最新一次回答是否发生在既有到期点之后。 */
  spacedRecall: boolean;
  /** 当前卡是否需要优先补强。 */
  risk: boolean;
  /** 当前卡最近一次有效练习标识。 */
  latestAttemptId?: string;
}

/** 计划或阶段范围的确定性掌握度快照。 */
export interface ReviewPlanMasterySnapshot {
  /** 参与本次聚合的卡片总数。 */
  cardCount: number;
  /** 至少完成过一次有效回答的卡片数量。 */
  practicedCardCount: number;
  /** 有效回答覆盖率，范围 0 到 1。 */
  coverage: number;
  /** 已有有效分数卡片的最新分数平均值。 */
  mastery: number;
  /** 最新有效分数低于 60 的卡片数量。 */
  weakCardCount: number;
  /** 低掌握卡片占当前范围全部卡片的比例。 */
  weakCardRate: number;
  /** 已发生间隔回忆的卡片数量。 */
  spacedRecallCardCount: number;
  /** 间隔回忆覆盖率，范围 0 到 1。 */
  spacedRecallCoverage: number;
  /** 需要优先处理的卡片标识，按计划卡片顺序稳定输出。 */
  riskCardIds: string[];
  /** 本次快照计算时间。 */
  evaluatedAt: number;
  /** 每张卡的最新掌握事实。 */
  cards: ReviewPlanCardMastery[];
}

const SELF_RATING_SCORE: Record<
  NonNullable<PracticeAttempt['selfRating']>,
  number
> = {
  again: 20,
  hard: 50,
  good: 75,
  easy: 90,
};

/** 将 AI 和自评合并为一个不偏向任一来源的最新分数。 */
const resolveScore = (
  /** 最新 AI 分数。 */ aiScore: number | undefined,
  /** 最新用户自评分。 */ selfScore: number | undefined
): Pick<ReviewPlanCardMastery, 'score' | 'source' | 'lowConfidence'> => {
  if (typeof aiScore === 'number' && typeof selfScore === 'number') {
    return {
      score: Math.round(aiScore * 0.6 + selfScore * 0.4),
      source: 'ai_and_self',
      lowConfidence: false,
    };
  }
  if (typeof aiScore === 'number') {
    return { score: aiScore, source: 'ai', lowConfidence: true };
  }
  if (typeof selfScore === 'number') {
    return { score: selfScore, source: 'self', lowConfidence: true };
  }
  return { source: 'none', lowConfidence: true };
};

/** 判断一次完成态练习是否构成间隔回忆证据。 */
const isSpacedRecall = (
  /** 当前卡在本计划版本内的全部有效练习。 */ attempts: PracticeAttempt[],
  /** 与该练习对应的 FSRS 状态迁移日志。 */ logs: CardReviewLog[]
): boolean => {
  const attemptIds = new Set(attempts.map(attempt => attempt.id));
  return logs.some(
    log =>
      attemptIds.has(log.attemptId) &&
      typeof log.stateBefore.lastReviewedAt === 'number' &&
      log.reviewedAt >= log.stateBefore.dueAt
  );
};

/** 聚合当前计划或阶段范围的最新卡片掌握事实。 */
export const aggregateReviewPlanMastery = (
  /** 计划结构与真实练习事实。 */ input: ReviewPlanMasteryAggregationInput
): ReviewPlanMasterySnapshot => {
  const allCards = input.bundle.cards.filter(
    (card, index, cards) =>
      cards.findIndex(candidate => candidate.cardId === card.cardId) === index
  );
  const scopedCardIds = input.cardIds
    ? new Set(input.cardIds)
    : new Set(allCards.map(card => card.cardId));
  const cards = allCards.filter(card => scopedCardIds.has(card.cardId));
  const compatibleAttempts = selectReviewPlanCompatibleAttempts({
    bundle: input.bundle,
    attempts: input.attempts,
  });
  // 模拟考试与巩固练习都不改变阶段练习的掌握和重来判定。
  const trainingAttempts = compatibleAttempts.filter(
    attempt =>
      attempt.practiceMode !== 'exam' &&
      attempt.practiceMode !== 'consolidation'
  );
  const attemptsByCardId = new Map<string, PracticeAttempt[]>();
  for (const attempt of trainingAttempts) {
    if (!scopedCardIds.has(attempt.cardId)) continue;
    const current = attemptsByCardId.get(attempt.cardId) ?? [];
    current.push(attempt);
    attemptsByCardId.set(attempt.cardId, current);
  }

  const cardMastery = cards.map(card => {
    const latestAttempt = [...(attemptsByCardId.get(card.cardId) ?? [])].sort(
      (left, right) =>
        (right.completedAt ?? right.startedAt) -
        (left.completedAt ?? left.startedAt)
    )[0];
    const review = latestAttempt
      ? input.reviewsByAttemptId[latestAttempt.id]
      : undefined;
    const aiScore =
      review?.status === 'ready' &&
      typeof review.scoreProfile?.totalScore === 'number'
        ? review.scoreProfile.totalScore
        : undefined;
    const selfScore = latestAttempt?.selfRating
      ? SELF_RATING_SCORE[latestAttempt.selfRating]
      : undefined;
    const resolved = resolveScore(aiScore, selfScore);
    const recentAttempts = (attemptsByCardId.get(card.cardId) ?? [])
      .slice()
      .sort(
        (left, right) =>
          (right.completedAt ?? right.startedAt) -
            (left.completedAt ?? left.startedAt) ||
          right.id.localeCompare(left.id)
      )
      .slice(0, 2);
    const risk =
      resolved.score === undefined ||
      resolved.score < 60 ||
      recentAttempts.some(attempt => attempt.selfRating === 'again');
    return {
      cardId: card.cardId,
      ...resolved,
      latestRating: latestAttempt?.selfRating,
      practiced: Boolean(latestAttempt),
      spacedRecall: isSpacedRecall(
        attemptsByCardId.get(card.cardId) ?? [],
        (input.reviewLogs ?? []).filter(log => log.cardId === card.cardId)
      ),
      risk,
      latestAttemptId: latestAttempt?.id,
    } satisfies ReviewPlanCardMastery;
  });
  const scoredCards = cardMastery.filter(
    card => typeof card.score === 'number'
  );
  const weakCards = scoredCards.filter(card => (card.score ?? 0) < 60);
  const spacedCards = cardMastery.filter(card => card.spacedRecall);
  const riskCards = cardMastery.filter(card => card.risk);
  return {
    cardCount: cardMastery.length,
    practicedCardCount: cardMastery.filter(card => card.practiced).length,
    coverage:
      cardMastery.length > 0
        ? cardMastery.filter(card => card.practiced).length / cardMastery.length
        : 0,
    mastery:
      scoredCards.length > 0
        ? Math.round(
            scoredCards.reduce((total, card) => total + (card.score ?? 0), 0) /
              scoredCards.length
          )
        : 0,
    weakCardCount: weakCards.length,
    weakCardRate:
      cardMastery.length > 0 ? weakCards.length / cardMastery.length : 0,
    spacedRecallCardCount: spacedCards.length,
    spacedRecallCoverage:
      cardMastery.length > 0 ? spacedCards.length / cardMastery.length : 0,
    riskCardIds: riskCards.map(card => card.cardId),
    evaluatedAt: input.evaluatedAt,
    cards: cardMastery,
  };
};
