import type {
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanStage,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

/** 训练路径没有额外配置时使用的模拟考试最低通过率。 */
export const DEFAULT_MINIMUM_OVERALL_PASS_RATE = 0.8;

export const normalizeRate = (value: number): number =>
  Math.min(1, Math.max(0, value));

export const unique = (values: readonly string[]): string[] => [
  ...new Set(values),
];

const sortedMainStages = (bundle: ReviewPlanVersionBundle): ReviewPlanStage[] =>
  bundle.stages
    .filter(stage => stage.kind === 'main')
    .sort((left, right) => left.order - right.order);

const findStageByTemplate = (
  stages: readonly ReviewPlanStage[],
  template: 'baseline' | 'stabilize' | 'transfer'
): ReviewPlanStage | undefined =>
  stages.find(stage => stage.policy?.template === template);

/** 兼容有策略和旧规则计划，确定三类路径阶段的稳定映射。 */
export const resolvePathStages = (bundle: ReviewPlanVersionBundle) => {
  const stages = sortedMainStages(bundle);
  const baselineStage = findStageByTemplate(stages, 'baseline') ?? stages[0];
  const focusStage = findStageByTemplate(stages, 'stabilize') ?? stages[1];
  const examStage =
    findStageByTemplate(stages, 'transfer') ??
    (stages.length >= 3 ? stages[2] : undefined);
  return { baselineStage, focusStage, examStage };
};

export const stageCards = (
  bundle: ReviewPlanVersionBundle,
  stage: ReviewPlanStage | undefined
): string[] => {
  if (!stage) return [];
  const scope = stage.policy?.scope === 'all_cards';
  return unique(
    bundle.cards
      .filter(card => scope || card.stageId === stage.id)
      .map(card => card.cardId)
  );
};

export const latestAttemptsByCard = (
  attempts: readonly PracticeAttempt[]
): Map<string, PracticeAttempt> => {
  const latest = new Map<string, PracticeAttempt>();
  for (const attempt of attempts) {
    const previous = latest.get(attempt.cardId);
    if (
      !previous ||
      (attempt.completedAt ?? attempt.startedAt) >=
        (previous.completedAt ?? previous.startedAt)
    ) {
      latest.set(attempt.cardId, attempt);
    }
  }
  return latest;
};

/** 按卡片保留时间倒序的训练练习；模拟考试不参与阶段门控。 */
export const attemptsByCard = (
  attempts: readonly PracticeAttempt[]
): Map<string, PracticeAttempt[]> => {
  const grouped = new Map<string, PracticeAttempt[]>();
  for (const attempt of attempts) {
    const current = grouped.get(attempt.cardId) ?? [];
    current.push(attempt);
    grouped.set(attempt.cardId, current);
  }
  for (const values of grouped.values()) {
    values.sort(
      (left, right) =>
        (right.completedAt ?? right.startedAt) -
          (left.completedAt ?? left.startedAt) ||
        right.id.localeCompare(left.id)
    );
  }
  return grouped;
};

/** 取得每张卡首次有效作答，用于划分基线与重点强化的时间边界。 */
export const firstAttemptsByCard = (
  attempts: readonly PracticeAttempt[]
): Map<string, PracticeAttempt> => {
  const first = new Map<string, PracticeAttempt>();
  for (const attempt of attempts) {
    const previous = first.get(attempt.cardId);
    if (
      !previous ||
      (attempt.completedAt ?? attempt.startedAt) <
        (previous.completedAt ?? previous.startedAt)
    ) {
      first.set(attempt.cardId, attempt);
    }
  }
  return first;
};

/** 只让当前计划版本消费自己的考试历史；无版本的旧内存事实保留兼容。 */
export const selectReviewPlanVersionExamResults = (
  results: readonly ReviewPlanExamResult[],
  currentVersionId: string
): ReviewPlanExamResult[] =>
  results.filter(
    result =>
      result.planVersionId === undefined ||
      result.planVersionId === currentVersionId
  );

/** 过滤已删除卡片并按考试完成时间恢复历史顺序。 */
export const normalizeExamResults = (
  results: readonly ReviewPlanExamResult[] | undefined,
  cardIds: ReadonlySet<string>,
  currentVersionId: string
): ReviewPlanExamResult[] =>
  selectReviewPlanVersionExamResults(results ?? [], currentVersionId)
    .map(result => ({
      ...result,
      attemptedCardIds: unique(
        result.attemptedCardIds.filter(cardId => cardIds.has(cardId))
      ),
      passedCardIds: unique(
        result.passedCardIds.filter(cardId => cardIds.has(cardId))
      ),
      failedCardIds: unique(
        result.failedCardIds.filter(cardId => cardIds.has(cardId))
      ),
    }))
    .sort(
      (left, right) =>
        left.completedAt - right.completedAt || left.id.localeCompare(right.id)
    );
