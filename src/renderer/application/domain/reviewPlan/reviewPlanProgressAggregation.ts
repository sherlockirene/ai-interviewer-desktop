// 将真实练习事实聚合为总览指标，保持与具体 UI 展示模型解耦。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { evaluateReviewPlanStages } from 'renderer/application/domain/reviewPlan/ReviewPlanStageEvaluator';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanVersionBundle,
  StagePolicyGateEvaluation,
  StageRuleEvaluation,
  StageSuccessRule,
} from 'shared/review-plan/types';
import {
  type ReviewPlanMasterySnapshot,
  aggregateReviewPlanMastery,
} from './ReviewPlanMasteryAggregator';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';
import { deriveReviewPlanScheduleFacts } from './reviewPlanScheduleFacts';

/** 复习计划进度聚合所需的真实输入。 */
export interface ReviewPlanProgressInput {
  /** 当前选中的持久化计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 调度器生成并持久化的当日队列。 */
  queue?: DailyQueueSnapshot;
  /** 当前计划卡片已经持久化的真实练习记录。 */
  attempts?: PracticeAttempt[];
  /** 按练习记录标识索引的真实 AI 单卡复盘产物。 */
  reviewsByAttemptId?: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前计划卡片由 FSRS 调度器持久化的记忆状态。 */
  memoryStates?: CardMemoryState[];
  /** 每次完成练习产生的不可变 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 聚合“今日”口径使用的当前时间；测试可注入固定值。 */
  now?: number;
}

/** 总览映射器直接消费的确定性聚合结果。 */
export interface ReviewPlanProgressAggregation {
  /** 当前计划全部完成态练习，按完成时间升序排列。 */
  completedAttempts: PracticeAttempt[];
  /** 至少产生过一次完成态练习的计划卡片。 */
  practicedCardIds: Set<string>;
  /** 本地今日完成过正式/阶段练习的计划卡片；巩固练习只进入历史矩阵。 */
  completedTodayCardIds: Set<string>;
  /** 本地今日完成过正式 FSRS 排期练习的计划卡片；用于过滤正式队列。 */
  completedTodayScheduledCardIds: Set<string>;
  /** 本地今日全部有效完成态练习，供历史矩阵展示。 */
  completedTodayAttempts: PracticeAttempt[];
  /** 当前计划版本创建后的全部有效完成态练习，供练习记录展示。 */
  practiceHistoryAttempts: PracticeAttempt[];
  /** 由今日练习证据支撑且已经满足的阶段条件数。 */
  progressedTodayCriteriaCount: number;
  /** 已被今日正式练习推进到更高记忆版本的旧队列项。 */
  completedTodayQueueItemIds: Set<string>;
  /** 按已练卡片去重计算的计划进度。 */
  planProgress: number;
  /** 按阶段成功条件计算的目标达成进度。 */
  stageTargetProgress: number;
  /** 今日正式安排及已练卡片的去重总数。 */
  todayScheduleCount: number;
  /** 今日已完成卡片数。 */
  completedTodayCount: number;
  /** 今日正式安排卡片完成比例。 */
  todayScheduleCompletion: number;
  /** 已有可用 AI 复盘的完成态练习数。 */
  readyReviewCount: number;
  /** 完成态练习的 AI 复盘覆盖比例。 */
  aiCoverage: number;
  /** 只包含真实 AI 总分的成长点。 */
  growthPoints: Array<{ id: string; label: string; score: number }>;
  /** 当前计划卡片的 FSRS 状态分布。 */
  memoryCounts: Record<CardMemoryState['state'], number>;
  /** 当前计划全部卡片的覆盖、掌握、弱卡和间隔回忆聚合。 */
  masterySnapshot: ReviewPlanMasterySnapshot;
  /** 各阶段按已练卡片计算的进度。 */
  stageProgress: Array<{
    stage: ReviewPlanVersionBundle['stages'][number];
    practicedCount: number;
    cardCount: number;
    satisfiedRuleCount: number;
    totalRuleCount: number;
    criteriaLabels: string[];
    /** 阶段原始规则与其确定性评估，供展示层直接格式化真实当前值。 */
    attemptCount?: number;
    ruleEvaluations: Array<{
      /** 计划版本中定义的阶段退出规则。 */
      rule: StageSuccessRule;
      /** 使用真实练习事实算出的规则结果。 */
      evaluation: StageRuleEvaluation;
    }>;
    /** 新阶段策略的固定门控评估，供总览解释阶段为何未达标。 */
    policyEvaluations: StagePolicyGateEvaluation[];
    progressPercent: number;
    status: 'completed' | 'active' | 'pending';
  }>;
  /** 首个未完成阶段的下标；全部完成时为 -1。 */
  activeStageIndex: number;
}

/** 聚合复习计划总览所需事实，不生成任何缺失分数。 */
export const aggregateReviewPlanProgress = (
  /** 计划结构、练习、AI 产物与 FSRS 状态。 */ input: ReviewPlanProgressInput
): ReviewPlanProgressAggregation => {
  const now = input.now ?? Date.now();
  const planCardIds = new Set(input.bundle.cards.map(card => card.cardId));
  const completedAttempts = selectReviewPlanCompatibleAttempts({
    bundle: input.bundle,
    attempts: input.attempts ?? [],
  });
  // 模拟考试只产生考试结算事实，不把考试作答当作基线/强化练习覆盖。
  const trainingAttempts = completedAttempts.filter(
    attempt =>
      attempt.practiceMode !== 'exam' &&
      attempt.practiceMode !== 'consolidation'
  );
  const practicedCardIds = new Set(
    trainingAttempts.map(attempt => attempt.cardId)
  );
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);
  const completedTodayAttempts = completedAttempts.filter(attempt => {
    const completedAt = attempt.completedAt ?? attempt.startedAt;
    return (
      completedAt >= todayStart.getTime() && completedAt < todayEnd.getTime()
    );
  });
  const completedTodayCardIds = new Set(
    completedTodayAttempts
      .filter(attempt => attempt.practiceMode !== 'consolidation')
      .map(attempt => attempt.cardId)
  );
  const completedTodayScheduledCardIds = new Set(
    completedTodayAttempts
      .filter(attempt => (attempt.practiceMode ?? 'scheduled') === 'scheduled')
      .map(attempt => attempt.cardId)
  );
  const completedTodayAttemptIds = new Set(
    completedTodayAttempts.map(attempt => attempt.id)
  );
  const latestCompletedVersionByCardId = new Map<string, number>();
  for (const log of input.reviewLogs ?? []) {
    if (!completedTodayAttemptIds.has(log.attemptId)) continue;
    latestCompletedVersionByCardId.set(
      log.cardId,
      Math.max(
        latestCompletedVersionByCardId.get(log.cardId) ?? 0,
        log.stateAfter.version
      )
    );
  }
  const completedTodayQueueItemIds = new Set(
    (input.queue?.items ?? [])
      .filter(item => {
        const completedVersion = latestCompletedVersionByCardId.get(
          item.cardId
        );
        return (
          typeof completedVersion === 'number' &&
          completedVersion > item.memoryVersion
        );
      })
      .map(item => item.id)
  );
  const dueTodayCardIds = new Set(
    (input.queue?.items ?? [])
      .filter(item => item.planIds.includes(input.bundle.plan.id))
      .map(item => item.cardId)
  );
  const todayRelevantCardIds = new Set([
    ...dueTodayCardIds,
    ...completedTodayCardIds,
  ]);
  const readyReviewAttempts = completedAttempts.filter(
    attempt => input.reviewsByAttemptId?.[attempt.id]?.status === 'ready'
  );
  const growthPoints = readyReviewAttempts.flatMap(attempt => {
    const score =
      input.reviewsByAttemptId?.[attempt.id]?.scoreProfile?.totalScore;
    if (typeof score !== 'number') return [];
    return [
      {
        id: attempt.id,
        label: formatShortDate(attempt.completedAt ?? attempt.startedAt),
        score,
      },
    ];
  });
  const memoryStateByCardId = new Map(
    (input.memoryStates ?? []).map(state => [state.cardId, state])
  );
  const memoryCounts: ReviewPlanProgressAggregation['memoryCounts'] = {
    new: 0,
    learning: 0,
    review: 0,
    relearning: 0,
  };
  for (const cardId of planCardIds) {
    memoryCounts[memoryStateByCardId.get(cardId)?.state ?? 'new'] += 1;
  }
  const scheduleFacts = deriveReviewPlanScheduleFacts({
    bundle: input.bundle,
    memoryStates: input.memoryStates ?? [],
    attempts: completedAttempts,
    reviewLogs: input.reviewLogs,
    now,
  });
  const stageEvaluation = evaluateReviewPlanStages({
    bundle: input.bundle,
    attempts: trainingAttempts,
    reviewsByAttemptId: input.reviewsByAttemptId ?? {},
    dueCardIds: scheduleFacts.dueCardIds,
    completedDueCardIds: scheduleFacts.completedDueCardIds,
    reviewLogs: input.reviewLogs ?? [],
    evaluatedAt: now,
  });
  const masterySnapshot = aggregateReviewPlanMastery({
    bundle: input.bundle,
    attempts: trainingAttempts,
    reviewsByAttemptId: input.reviewsByAttemptId ?? {},
    reviewLogs: input.reviewLogs ?? [],
    cardIds: [...planCardIds],
    evaluatedAt: now,
  });
  const stageProgress = input.bundle.stages.map(stage => {
    const stageCards =
      stage.policy?.scope === 'all_cards'
        ? input.bundle.cards
        : input.bundle.cards.filter(card => card.stageId === stage.id);
    const practicedCount = stageCards.filter(card =>
      practicedCardIds.has(card.cardId)
    ).length;
    const scopedCardIds = new Set(stageCards.map(card => card.cardId));
    const evaluated = stageEvaluation.stages.find(
      item => item.stageId === stage.id
    );
    const ruleEvaluations = stageEvaluation.ruleEvaluations.filter(
      item => item.stageId === stage.id
    );
    const policyEvaluations = stageEvaluation.policyEvaluations.filter(
      item => item.stageId === stage.id
    );
    return {
      stage,
      practicedCount,
      cardCount: stageCards.length,
      attemptCount: trainingAttempts.filter(attempt =>
        scopedCardIds.has(attempt.cardId)
      ).length,
      satisfiedRuleCount: evaluated?.satisfiedRuleCount ?? 0,
      totalRuleCount: evaluated?.totalRuleCount ?? 0,
      criteriaLabels: (policyEvaluations.length > 0
        ? policyEvaluations
        : ruleEvaluations
      ).map(item => item.explanation),
      ruleEvaluations: ruleEvaluations.flatMap(evaluation => {
        const rule = stage.successCriteria[evaluation.ruleIndex];
        return rule ? [{ rule, evaluation }] : [];
      }),
      policyEvaluations,
      progressPercent: evaluated?.progressPercent ?? 0,
      status: evaluated?.status ?? 'pending',
    };
  });
  const progressedTodayCriteriaCount = input.bundle.stages.reduce(
    (total, stage) => {
      const policyEvaluations = stageEvaluation.policyEvaluations.filter(
        item => item.stageId === stage.id
      );
      const evaluations =
        policyEvaluations.length > 0
          ? policyEvaluations
          : stageEvaluation.ruleEvaluations.filter(
              item => item.stageId === stage.id
            );
      return (
        total +
        evaluations.filter(
          evaluation =>
            evaluation.satisfied &&
            evaluation.evidenceAttemptIds.some(attemptId =>
              completedTodayAttemptIds.has(attemptId)
            )
        ).length
      );
    },
    0
  );
  return {
    completedAttempts,
    practicedCardIds,
    completedTodayCardIds,
    completedTodayScheduledCardIds,
    completedTodayAttempts,
    practiceHistoryAttempts: completedAttempts,
    progressedTodayCriteriaCount,
    completedTodayQueueItemIds,
    planProgress: toPercentage(
      practicedCardIds.size,
      input.bundle.cards.length
    ),
    stageTargetProgress: stageEvaluation.progressPercent,
    todayScheduleCount: todayRelevantCardIds.size,
    completedTodayCount: completedTodayCardIds.size,
    todayScheduleCompletion: toPercentage(
      completedTodayCardIds.size,
      todayRelevantCardIds.size
    ),
    readyReviewCount: readyReviewAttempts.length,
    aiCoverage: toPercentage(
      readyReviewAttempts.length,
      completedAttempts.length
    ),
    growthPoints,
    memoryCounts,
    masterySnapshot,
    stageProgress,
    activeStageIndex: stageProgress.findIndex(item => item.status === 'active'),
  };
};

const toPercentage = (
  /** 已完成或已覆盖数量。 */ completed: number,
  /** 参与当前指标计算的总数量。 */ total: number
): number => (total > 0 ? Math.round((completed / total) * 100) : 0);

const formatShortDate = (/** 练习完成时间戳。 */ timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()}`;
};
