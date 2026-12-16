import type {
  PracticeAttempt,
  ReviewPlanExamCardResult,
  ReviewPlanExamResult,
  SettleReviewPlanExamInput,
} from 'shared/review-plan/types';

const DEFAULT_MINIMUM_OVERALL_PASS_RATE = 0.8;
const normalizeRate = (value: number): number =>
  Math.min(1, Math.max(0, value));
const unique = (values: readonly string[]): string[] => [...new Set(values)];

export const settleReviewPlanExam = (
  input: SettleReviewPlanExamInput
): ReviewPlanExamResult => {
  const attemptedCardIds = unique(input.examCardIds);
  const planCardIds = unique(input.planCardIds ?? attemptedCardIds);
  const planCardIdSet = new Set(planCardIds);
  const attemptedCardIdSet = new Set(attemptedCardIds);
  const resultByCardId = new Map<string, boolean>();
  for (const result of input.results) {
    if (attemptedCardIdSet.has(result.cardId)) {
      resultByCardId.set(result.cardId, result.passed);
    }
  }
  // 再次考试只作答上次失败卡；本次结果覆盖同卡旧结论，其余通过成绩继续保留。
  const cumulativePassedCardIds = new Set(
    unique(input.retainedPassedCardIds ?? []).filter(cardId =>
      planCardIdSet.has(cardId)
    )
  );
  for (const cardId of attemptedCardIds) {
    if (resultByCardId.get(cardId) === true) {
      cumulativePassedCardIds.add(cardId);
    } else {
      cumulativePassedCardIds.delete(cardId);
    }
  }
  const passedCardIds = planCardIds.filter(cardId =>
    cumulativePassedCardIds.has(cardId)
  );
  const failedCardIds = planCardIds.filter(
    cardId => !cumulativePassedCardIds.has(cardId)
  );
  const passRate =
    planCardIds.length > 0 ? passedCardIds.length / planCardIds.length : 0;
  const minimumPassRate = normalizeRate(
    input.minimumPassRate ?? DEFAULT_MINIMUM_OVERALL_PASS_RATE
  );
  const passedCardIdSet = new Set(passedCardIds);
  const highPriorityPassed = unique(input.highPriorityCardIds).every(cardId =>
    passedCardIdSet.has(cardId)
  );
  return {
    id: input.examId,
    attemptedCardIds,
    passedCardIds,
    failedCardIds,
    passRate,
    minimumPassRate,
    passed: passRate >= minimumPassRate && highPriorityPassed,
    completedAt: input.completedAt,
  };
};

/** 当前考试允许消费的练习记录范围。 */
export interface ReviewPlanExamAttemptScope {
  /** 当前长期复习计划。 */
  planId: string;
  /** 当前不可变计划版本。 */
  planVersionId: string;
  /** 本次考试会话开始时间；更早的考试记录必须排除。 */
  sessionStartedAt: number;
}

/** 统一从考试会话练习事实结算考试，避免不同入口各自筛选记录。 */
export interface SettleReviewPlanExamFromAttemptsInput
  extends Omit<SettleReviewPlanExamInput, 'results'> {
  /** 当前计划下已经读取的练习记录。 */
  attempts: readonly PracticeAttempt[];
  /** 本次考试会话的计划、版本和开始时间边界。 */
  scope: ReviewPlanExamAttemptScope;
}

/** 将考试练习页保存的最终自评编排为统一结算所需的逐卡事实。 */
export const toReviewPlanExamCardResults = (
  attempts: readonly PracticeAttempt[],
  examCardIds: readonly string[],
  scope?: ReviewPlanExamAttemptScope
): ReviewPlanExamCardResult[] => {
  const latestByCardId = new Map<string, PracticeAttempt>();
  for (const attempt of attempts) {
    // 统一考试结算只能消费考试会话的完成记录；正式/阶段练习的自评不能冒充考试结果。
    if (attempt.status !== 'completed' || attempt.practiceMode !== 'exam')
      continue;
    if (
      scope &&
      (attempt.planId !== scope.planId ||
        attempt.planVersionId !== scope.planVersionId ||
        (attempt.completedAt ?? attempt.startedAt) < scope.sessionStartedAt)
    )
      continue;
    const previous = latestByCardId.get(attempt.cardId);
    if (
      !previous ||
      (attempt.completedAt ?? attempt.startedAt) >=
        (previous.completedAt ?? previous.startedAt)
    ) {
      latestByCardId.set(attempt.cardId, attempt);
    }
  }
  return unique(examCardIds).map(cardId => ({
    cardId,
    passed:
      latestByCardId.get(cardId)?.selfRating === 'good' ||
      latestByCardId.get(cardId)?.selfRating === 'easy',
  }));
};

/** 从当前考试会话的完成记录结算，旧考试记录不会污染本次结果。 */
export const settleReviewPlanExamFromAttempts = (
  input: SettleReviewPlanExamFromAttemptsInput
): ReviewPlanExamResult => {
  const { attempts, scope, ...examInput } = input;
  return settleReviewPlanExam({
    ...examInput,
    results: toReviewPlanExamCardResults(attempts, input.examCardIds, scope),
  });
};
