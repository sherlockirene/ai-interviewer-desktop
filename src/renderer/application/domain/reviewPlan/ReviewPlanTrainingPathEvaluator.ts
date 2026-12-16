import type { ReviewPlanStage } from 'shared/review-plan/types';
import { aggregateReviewPlanMastery } from './ReviewPlanMasteryAggregator';
import { evaluateReviewPlanStages } from './ReviewPlanStageEvaluator';
import type {
  EvaluateReviewPlanTrainingPathInput,
  ReviewPlanFocusGates,
  ReviewPlanTrainingAction,
  ReviewPlanTrainingPath,
  ReviewPlanTrainingStage,
} from './ReviewPlanTrainingPath';
import {
  DEFAULT_MINIMUM_OVERALL_PASS_RATE,
  attemptsByCard,
  firstAttemptsByCard,
  latestAttemptsByCard,
  normalizeExamResults,
  normalizeRate,
  resolvePathStages,
  stageCards,
  unique,
} from './ReviewPlanTrainingPathFacts';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

export { selectReviewPlanVersionExamResults } from './ReviewPlanTrainingPathFacts';

/** 评估当前训练阶段，不修改计划、记忆或考试记录。 */
export const evaluateReviewPlanTrainingPath = (
  input: EvaluateReviewPlanTrainingPathInput
): ReviewPlanTrainingPath => {
  const cardIds = unique(input.bundle.cards.map(card => card.cardId));
  const cardIdSet = new Set(cardIds);
  const completedAttempts = selectReviewPlanCompatibleAttempts({
    bundle: input.bundle,
    attempts: input.attempts,
  });
  const trainingAttempts = completedAttempts.filter(
    attempt =>
      attempt.practiceMode !== 'exam' &&
      attempt.practiceMode !== 'consolidation'
  );
  const latestByCard = latestAttemptsByCard(trainingAttempts);
  const attemptsGroupedByCard = attemptsByCard(trainingAttempts);
  const firstByCard = firstAttemptsByCard(trainingAttempts);
  const mastery = aggregateReviewPlanMastery({
    bundle: input.bundle,
    attempts: trainingAttempts,
    reviewsByAttemptId: input.reviewsByAttemptId,
    reviewLogs: input.reviewLogs ? [...input.reviewLogs] : undefined,
    cardIds,
    evaluatedAt: input.evaluatedAt,
  });
  const stageEvaluation = evaluateReviewPlanStages({
    bundle: input.bundle,
    attempts: trainingAttempts,
    reviewsByAttemptId: input.reviewsByAttemptId,
    reviewLogs: input.reviewLogs ? [...input.reviewLogs] : undefined,
    dueCardIds: [...(input.dueCardIds ?? [])],
    completedDueCardIds: [...(input.completedDueCardIds ?? [])],
    evaluatedAt: input.evaluatedAt,
  });
  const { baselineStage, focusStage, examStage } = resolvePathStages(
    input.bundle
  );
  const baselineComplete =
    cardIds.length > 0 && cardIds.every(cardId => latestByCard.has(cardId));
  const minimumOverallPassRate = normalizeRate(
    input.minimumOverallPassRate ?? DEFAULT_MINIMUM_OVERALL_PASS_RATE
  );
  const passedCards = mastery.cards.filter(
    card => card.practiced && !card.risk
  );
  const highPriorityCardIds = unique(
    input.bundle.cards
      .filter(card => card.priority === 'high')
      .map(card => card.cardId)
  );
  const examResults = normalizeExamResults(
    input.examResults,
    cardIdSet,
    input.bundle.version.id
  );
  const latestExamResult = examResults.at(-1);
  const recoveredFailedCardIds = latestExamResult
    ? latestExamResult.failedCardIds.filter(cardId => {
        const latestAttempt = latestByCard.get(cardId);
        const masteryCard = mastery.cards.find(item => item.cardId === cardId);
        return Boolean(
          latestAttempt &&
            (latestAttempt.completedAt ?? latestAttempt.startedAt) >
              latestExamResult.completedAt &&
            masteryCard?.practiced &&
            !masteryCard.risk
        );
      })
    : [];
  const unresolvedFailedCardIds = latestExamResult
    ? latestExamResult.failedCardIds.filter(
        cardId => !recoveredFailedCardIds.includes(cardId)
      )
    : [];
  const failedExamActive = Boolean(
    latestExamResult && !latestExamResult.passed
  );
  const highPriorityPassed =
    highPriorityCardIds.length === 0 ||
    (failedExamActive
      ? highPriorityCardIds.every(
          cardId => !unresolvedFailedCardIds.includes(cardId)
        )
      : highPriorityCardIds.every(cardId => {
          const card = mastery.cards.find(item => item.cardId === cardId);
          return Boolean(card?.practiced && !card.risk);
        }));
  // 一次“重来”补强可能紧跟在正式复习后出现；只看最近两次，避免一次好评立即掩盖短期失败。
  const recentAgainRemainingCount = cardIds.filter(cardId =>
    (attemptsGroupedByCard.get(cardId) ?? [])
      .slice(0, 2)
      .some(attempt => attempt.selfRating === 'again')
  ).length;
  // 考试失败回退后，未通过卡即使没有自评“重来”也必须继续补强；门槛与当前队列保持一致。
  const againRemainingCount = failedExamActive
    ? unresolvedFailedCardIds.length
    : recentAgainRemainingCount;
  const againHistoryCardIds = new Set(
    trainingAttempts
      .filter(attempt => attempt.selfRating === 'again')
      .map(attempt => attempt.cardId)
  );
  const againCardCount = Math.max(
    againHistoryCardIds.size,
    againRemainingCount
  );
  const againClearedCardCount = Math.max(
    0,
    againCardCount - againRemainingCount
  );
  const againClear = cardIds.length > 0 && againRemainingCount === 0;
  const highPriorityPassedCount = failedExamActive
    ? highPriorityCardIds.filter(
        cardId => !unresolvedFailedCardIds.includes(cardId)
      ).length
    : highPriorityCardIds.filter(cardId => {
        const card = mastery.cards.find(item => item.cardId === cardId);
        return Boolean(card?.practiced && !card.risk);
      }).length;
  const effectivePassedCardCount = failedExamActive
    ? cardIds.length - unresolvedFailedCardIds.length
    : passedCards.length;
  const effectiveOverallPassRate =
    cardIds.length > 0 ? effectivePassedCardCount / cardIds.length : 0;
  const riskCardIds = unique(mastery.riskCardIds);
  const highPriorityNeeds = highPriorityCardIds.filter(cardId => {
    const card = mastery.cards.find(item => item.cardId === cardId);
    return !card?.practiced || card.risk;
  });
  const defaultFocusCardIds = unique([...riskCardIds, ...highPriorityNeeds]);
  const requiredFocusCardIds =
    defaultFocusCardIds.length > 0 ? defaultFocusCardIds : cardIds;
  const baselineCompletedAt = Math.max(
    ...[...firstByCard.values()].map(
      attempt => attempt.completedAt ?? attempt.startedAt
    ),
    0
  );
  const focusRoundCardIds = new Set(
    trainingAttempts
      .filter(attempt => {
        // 本轮队尾补强再次选择“重来”只保留为失败证据，不能冒充重点强化进度。
        if (
          attempt.practiceMode === 'reinforcement' &&
          attempt.selfRating === 'again'
        ) {
          return false;
        }
        return (attempt.completedAt ?? attempt.startedAt) > baselineCompletedAt;
      })
      .map(attempt => attempt.cardId)
  );
  const focusRoundComplete =
    baselineComplete &&
    requiredFocusCardIds.every(cardId => focusRoundCardIds.has(cardId));
  const effectiveFocusRoundComplete = failedExamActive
    ? unresolvedFailedCardIds.length === 0 && focusRoundComplete
    : focusRoundComplete;
  const focusGates: ReviewPlanFocusGates = {
    againClear,
    againRemainingCount,
    againCardCount,
    againClearedCardCount,
    highPriorityPassed,
    highPriorityPassedCount,
    highPriorityCardCount: highPriorityCardIds.length,
    overallPassRate: effectiveOverallPassRate,
    passedCardCount: effectivePassedCardCount,
    cardCount: cardIds.length,
    minimumOverallPassRate,
    focusRoundComplete: effectiveFocusRoundComplete,
    allSatisfied:
      againClear &&
      highPriorityPassed &&
      effectiveOverallPassRate >= minimumOverallPassRate,
  };
  const baselinePendingCardIds = cardIds.filter(
    cardId => !latestByCard.has(cardId)
  );
  const focusCardIds =
    latestExamResult && !latestExamResult.passed
      ? latestExamResult.failedCardIds
      : defaultFocusCardIds.length > 0
        ? defaultFocusCardIds
        : cardIds;

  let stage: ReviewPlanTrainingStage;
  let action: ReviewPlanTrainingAction;
  let activeStage: ReviewPlanStage | undefined;
  let stageCardIds: string[];
  let currentFocusCardIds: string[] = [];
  let examCardIds: string[] = [];

  if (latestExamResult?.passed) {
    stage = 'completed';
    // 通关后不再重考；用户需要练习时进入独立的一轮巩固。
    action = 'completed';
    stageCardIds = [];
    examCardIds = [];
  } else if (
    latestExamResult &&
    !latestExamResult.passed &&
    examStage &&
    latestExamResult.failedCardIds.length > 0 &&
    unresolvedFailedCardIds.length === 0
  ) {
    stage = 'exam';
    action = 'exam';
    activeStage = examStage;
    stageCardIds = stageCards(input.bundle, examStage);
    // 失败回退后重新进入考试时，重新锁定全部计划卡；失败卡只决定回退期间的补强对象。
    examCardIds = cardIds;
  } else if (latestExamResult && !latestExamResult.passed) {
    stage = 'focus';
    action = 'practice';
    activeStage = focusStage;
    stageCardIds = stageCards(input.bundle, focusStage);
    currentFocusCardIds = unresolvedFailedCardIds;
  } else if (!baselineComplete) {
    stage = 'baseline';
    action = 'practice';
    activeStage = baselineStage;
    stageCardIds = stageCards(input.bundle, baselineStage);
    currentFocusCardIds = baselinePendingCardIds;
  } else if (!focusGates.allSatisfied || !examStage) {
    stage = 'focus';
    action = 'practice';
    activeStage = focusStage;
    stageCardIds = stageCards(input.bundle, focusStage);
    currentFocusCardIds = [...focusCardIds];
  } else {
    stage = 'exam';
    action = 'exam';
    activeStage = examStage;
    stageCardIds = stageCards(input.bundle, examStage);
    examCardIds = cardIds;
  }

  return {
    stage,
    activeStageId: activeStage?.id,
    action,
    stageCardIds,
    focusCardIds: currentFocusCardIds,
    examCardIds,
    baselineComplete,
    baselineCompletedCardCount: latestByCard.size,
    cardCount: cardIds.length,
    focusGates,
    latestExamResult,
    examResults,
    stageEvaluation,
  };
};
