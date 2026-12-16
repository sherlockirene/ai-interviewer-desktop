// 使用真实练习事实评估计划阶段成功条件，供队列和总览共同消费。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import {
  type PracticeAttempt,
  type ReviewPlanProgressSnapshot,
  type ReviewPlanVersionBundle,
  type StagePolicyGateEvaluation,
  type StageRuleEvaluation,
  type StageSuccessRule,
  calculateReviewPlanProgress,
} from 'shared/review-plan/types';
import { evaluateReviewPlanStagePolicy } from './ReviewPlanStagePolicyEvaluator';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

/** 阶段条件评估所需的真实事实。 */
export interface EvaluateReviewPlanStagesInput {
  /** 当前不可变计划版本及其阶段、卡片。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前计划卡片已经持久化的全部练习。 */
  attempts: PracticeAttempt[];
  /** 按 Attempt 标识索引的真实 AI 单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前阶段中今天曾进入到期集合的卡片。 */
  dueCardIds?: string[];
  /** 当前阶段中今天已经完成的到期卡片。 */
  completedDueCardIds?: string[];
  /** 当前计划卡片的不可变 FSRS 状态迁移日志。 */
  reviewLogs?: import('shared/review-plan/types').CardReviewLog[];
  /** 本次确定性评估发生时间。 */
  evaluatedAt: number;
}

/** 阶段进度快照及支撑它的逐规则事实。 */
export interface ReviewPlanStageEvaluationResult
  extends ReviewPlanProgressSnapshot {
  /** 当前版本全部阶段规则的确定性评估。 */
  ruleEvaluations: StageRuleEvaluation[];
  /** 当前版本程序阶段策略的确定性门控评估。 */
  policyEvaluations: StagePolicyGateEvaluation[];
}

const RATING_WEIGHT = {
  again: 0,
  hard: 1,
  good: 2,
  easy: 3,
} as const;

/** 使用完成态 Attempt 计算一条阶段规则。 */
const evaluateRule = (
  /** 当前需要评估的成功条件。 */ rule: StageSuccessRule,
  /** 当前阶段按完成时间升序排列的完成态练习。 */ attempts: PracticeAttempt[],
  /** 当前阶段全部真实卡片标识。 */ stageCardIds: string[],
  /** 按 Attempt 标识索引的真实 AI 单卡复盘。 */ reviewsByAttemptId: Readonly<
    Record<string, CardReviewMetadata>
  >,
  /** 今天进入过到期集合的阶段卡片。 */ dueCardIds: Set<string>,
  /** 今天已经完成的到期阶段卡片。 */ completedDueCardIds: Set<string>
): Pick<
  StageRuleEvaluation,
  | 'satisfied'
  | 'currentValue'
  | 'targetValue'
  | 'explanation'
  | 'evidenceAttemptIds'
> => {
  if (rule.type === 'minimum_attempts') {
    return {
      satisfied: attempts.length >= rule.count,
      currentValue: attempts.length,
      targetValue: rule.count,
      explanation: `已完成 ${attempts.length} / ${rule.count} 次有效练习`,
      evidenceAttemptIds: attempts.map(attempt => attempt.id),
    };
  }
  if (rule.type === 'rating_streak') {
    const threshold = RATING_WEIGHT[rule.rating];
    const latestFirst = [...attempts].reverse();
    let streak = 0;
    for (const attempt of latestFirst) {
      const rating = attempt.selfRating;
      if (!rating || RATING_WEIGHT[rating] < threshold) break;
      streak += 1;
    }
    return {
      satisfied: streak >= rule.count,
      currentValue: streak,
      targetValue: rule.count,
      explanation: `已连续 ${streak} / ${rule.count} 次达到“${rule.rating === 'easy' ? '熟练' : '掌握'}”`,
      evidenceAttemptIds: latestFirst
        .slice(0, streak)
        .map(attempt => attempt.id),
    };
  }
  if (rule.type === 'ai_score_threshold') {
    const scored = attempts.flatMap(attempt => {
      const review = reviewsByAttemptId[attempt.id];
      const score = review?.scoreProfile?.totalScore;
      return review?.status === 'ready' && typeof score === 'number'
        ? [{ attempt, score }]
        : [];
    });
    const averageScore =
      scored.length > 0
        ? Math.round(
            scored.reduce((total, item) => total + item.score, 0) /
              scored.length
          )
        : 0;
    const coverage = attempts.length > 0 ? scored.length / attempts.length : 0;
    return {
      satisfied: averageScore >= rule.score && coverage >= rule.minimumCoverage,
      currentValue: averageScore,
      targetValue: rule.score,
      explanation: `AI 平均分 ${averageScore} / ${rule.score}，复盘覆盖 ${Math.round(coverage * 100)}% / ${Math.round(rule.minimumCoverage * 100)}%`,
      evidenceAttemptIds: scored.map(item => item.attempt.id),
    };
  }
  if (rule.type === 'due_completion_rate') {
    const dueCount = stageCardIds.filter(cardId =>
      dueCardIds.has(cardId)
    ).length;
    const completedCount = stageCardIds.filter(
      cardId => dueCardIds.has(cardId) && completedDueCardIds.has(cardId)
    ).length;
    const rate = dueCount > 0 ? completedCount / dueCount : 0;
    return {
      satisfied: dueCount > 0 && rate >= rule.rate,
      currentValue: rate,
      targetValue: rule.rate,
      explanation: `到期卡已完成 ${completedCount} / ${dueCount} 张`,
      evidenceAttemptIds: attempts
        .filter(attempt => completedDueCardIds.has(attempt.cardId))
        .map(attempt => attempt.id),
    };
  }
  const practicedCardIds = new Set(attempts.map(attempt => attempt.cardId));
  const coverage =
    stageCardIds.length > 0
      ? stageCardIds.filter(cardId => practicedCardIds.has(cardId)).length /
        stageCardIds.length
      : 0;
  return {
    satisfied: stageCardIds.length > 0 && coverage >= rule.rate,
    currentValue: coverage,
    targetValue: rule.rate,
    explanation: `已覆盖 ${practicedCardIds.size} / ${stageCardIds.length} 张卡`,
    evidenceAttemptIds: attempts.map(attempt => attempt.id),
  };
};

/** 计算所有阶段规则，并选择首个未达标主阶段作为当前重点。 */
export const evaluateReviewPlanStages = (
  /** 计划结构与真实练习事实。 */ input: EvaluateReviewPlanStagesInput
): ReviewPlanStageEvaluationResult => {
  const dueCardIds = new Set(input.dueCardIds ?? []);
  const completedDueCardIds = new Set(input.completedDueCardIds ?? []);
  // 考试和巩固练习都不是阶段推进证据；只有正式/阶段补强练习可改变门槛。
  const completedAttempts = selectReviewPlanCompatibleAttempts({
    bundle: input.bundle,
    attempts: input.attempts,
  }).filter(
    attempt =>
      attempt.practiceMode !== 'exam' &&
      attempt.practiceMode !== 'consolidation'
  );
  const policyEvaluations = input.bundle.stages.flatMap(stage => {
    const stageCardIds = input.bundle.cards
      .filter(card => card.stageId === stage.id)
      .map(card => card.cardId);
    return evaluateReviewPlanStagePolicy(
      input.bundle,
      stage,
      stageCardIds,
      completedAttempts,
      input.reviewsByAttemptId,
      input.reviewLogs ?? [],
      input.evaluatedAt,
      [...dueCardIds],
      [...completedDueCardIds]
    );
  });
  const ruleEvaluations = input.bundle.stages.flatMap(stage => {
    if (stage.policy) return [];
    const stageCardIds = input.bundle.cards
      .filter(card => card.stageId === stage.id)
      .map(card => card.cardId);
    const stageCardIdSet = new Set(stageCardIds);
    const stageAttempts = completedAttempts.filter(attempt =>
      stageCardIdSet.has(attempt.cardId)
    );
    return stage.successCriteria.map((rule, ruleIndex) => ({
      stageId: stage.id,
      ruleIndex,
      evaluatedAt: input.evaluatedAt,
      ...evaluateRule(
        rule,
        stageAttempts,
        stageCardIds,
        input.reviewsByAttemptId,
        dueCardIds,
        completedDueCardIds
      ),
    }));
  });
  return {
    ...calculateReviewPlanProgress({
      planVersionId: input.bundle.version.id,
      stages: input.bundle.stages,
      ruleEvaluations,
      policyEvaluations,
      evaluatedAt: input.evaluatedAt,
    }),
    ruleEvaluations,
    policyEvaluations,
  };
};
