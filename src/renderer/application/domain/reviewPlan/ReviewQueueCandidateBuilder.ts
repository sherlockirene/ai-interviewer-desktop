import type {
  CardMemoryState,
  DailyQueueReasonCode,
  ReviewPlanCard,
} from 'shared/review-plan/types';
import { calculateReviewPlanPacing } from './ReviewPlanPacingService';
import {
  type ReviewPlanRecommendationCard,
  calculateReviewPlanRecommendationSchedule,
  getReviewPlanRecommendationCardsForDay,
} from './ReviewPlanRecommendationSchedule';
import { evaluateReviewPlanTrainingPath } from './ReviewPlanTrainingPath';
import type { GenerateDailyReviewQueueInput } from './ReviewQueueService';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';
import { deriveReviewPlanScheduleFacts } from './reviewPlanScheduleFacts';

const DAY_MS = 86_400_000;
const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 } as const;
const localDayStart = (timestamp: number): number => {
  const date = new Date(timestamp);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
};

export interface QueueCandidate {
  /** 被去重的真实卡片。 */
  cardId: string;
  /** 促使卡片入队的激活计划。 */
  planIds: Set<string>;
  /** 卡片在相关计划版本中所属的阶段。 */
  stageIds: Set<string>;
  /** 合并后的稳定入队原因。 */
  reasonCodes: Set<DailyQueueReasonCode>;
  /** 跨计划取最高优先级。 */
  priorityWeight: number;
  /** 已有记忆状态版本；新卡为 0。 */
  memoryVersion: number;
  /** 用于同原因卡片稳定排序的到期时间。 */
  dueAt: number;
}

const reasonForMemory = (
  /** 卡片记忆状态。 */ memory: CardMemoryState,
  /** 本地当天开始时间。 */ dayStartsAt: number,
  /** 本地当天结束时间。 */ dayEndsAt: number,
  /** 当前队列生成时间。 */ generatedAt: number
): DailyQueueReasonCode => {
  if (memory.dueAt < dayStartsAt) return 'overdue';
  if (memory.dueAt <= generatedAt) return 'due';
  if (memory.dueAt <= dayEndsAt) return 'near_due';
  // 超出当天的正式时间仍保留在后续排期，避免丢失精确到期时间。
  return 'scheduled';
};

const addCandidate = (
  /** 正在构建的去重候选集合。 */ candidates: Map<string, QueueCandidate>,
  /** 当前计划标识。 */ planId: string,
  /** 当前计划卡片关系。 */ card: ReviewPlanCard,
  /** 当前入队原因。 */ reason: DailyQueueReasonCode,
  /** 卡片现有记忆状态。 */ memory?: CardMemoryState
) => {
  const existing = candidates.get(card.cardId);
  if (existing) {
    existing.planIds.add(planId);
    existing.stageIds.add(card.stageId);
    existing.reasonCodes.add(reason);
    existing.priorityWeight = Math.min(
      existing.priorityWeight,
      PRIORITY_WEIGHT[card.priority]
    );
    return;
  }
  candidates.set(card.cardId, {
    cardId: card.cardId,
    planIds: new Set([planId]),
    stageIds: new Set([card.stageId]),
    reasonCodes: new Set([reason]),
    priorityWeight: PRIORITY_WEIGHT[card.priority],
    memoryVersion: memory?.version ?? 0,
    dueAt: memory?.dueAt ?? Number.MAX_SAFE_INTEGER,
  });
};

export interface ReviewQueueCandidateCollection {
  candidates: Map<string, QueueCandidate>;
  baselineReleaseAllCardIds: Set<string>;
  baselineRecommendationByCardId: Map<string, ReviewPlanRecommendationCard>;
  focusRecommendationByCardId: Map<string, ReviewPlanRecommendationCard>;
  sameDayAgainStageCardIds: Set<string>;
}

export const collectReviewQueueCandidates = (
  input: GenerateDailyReviewQueueInput
): ReviewQueueCandidateCollection => {
  const memoryByCardId = new Map(
    input.memoryStates.map(memory => [memory.cardId, memory])
  );
  const candidates = new Map<string, QueueCandidate>();
  const baselineReleaseAllCardIds = new Set<string>();
  const baselineRecommendationByCardId = new Map<
    string,
    ReviewPlanRecommendationCard
  >();
  const focusRecommendationByCardId = new Map<
    string,
    ReviewPlanRecommendationCard
  >();
  const sameDayAgainStageCardIds = new Set<string>();

  for (const bundle of input.bundles.filter(
    item => item.plan.status === 'active'
  )) {
    const compatibleAttempts = selectReviewPlanCompatibleAttempts({
      bundle,
      attempts: input.attempts ?? [],
    });
    const completedTodayCardIds = new Set(
      compatibleAttempts
        .filter(attempt => {
          // 只有正式复习会推进 FSRS；强化与考试不能遮蔽同日正式到期入口。
          if ((attempt.practiceMode ?? 'scheduled') !== 'scheduled')
            return false;
          const completedAt = attempt.completedAt ?? attempt.startedAt;
          return (
            completedAt >= input.dayStartsAt && completedAt <= input.dayEndsAt
          );
        })
        .map(attempt => attempt.cardId)
    );
    for (const attempt of compatibleAttempts) {
      const completedAt = attempt.completedAt ?? attempt.startedAt;
      if (
        attempt.selfRating === 'again' &&
        completedAt >= input.dayStartsAt &&
        completedAt <= input.dayEndsAt &&
        attempt.practiceMode !== 'exam' &&
        attempt.practiceMode !== 'consolidation'
      ) {
        sameDayAgainStageCardIds.add(attempt.cardId);
      }
    }
    const scheduleFacts = deriveReviewPlanScheduleFacts({
      bundle,
      memoryStates: input.memoryStates,
      attempts: compatibleAttempts,
      reviewLogs: input.reviewLogs,
      now: input.generatedAt,
    });
    const trainingPath = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: input.attempts ?? [],
      reviewsByAttemptId: input.reviewsByAttemptId ?? {},
      reviewLogs: input.reviewLogs,
      examResults: input.examResultsByPlanId?.[bundle.plan.id],
      evaluatedAt: input.generatedAt,
      dueCardIds: scheduleFacts.dueCardIds,
      completedDueCardIds: scheduleFacts.completedDueCardIds,
    });
    const recommendationSchedule = calculateReviewPlanRecommendationSchedule({
      startAt: bundle.version.createdAt,
      durationDays: bundle.version.durationDays,
      cardIds: bundle.cards.map(card => card.cardId),
    });
    for (const [
      cardId,
      recommendation,
    ] of getReviewPlanRecommendationCardsForDay(
      recommendationSchedule,
      input.dayStartsAt
    )) {
      const previous = baselineRecommendationByCardId.get(cardId);
      if (
        !previous ||
        (previous.kind === 'ahead' && recommendation.kind === 'today') ||
        recommendation.dayIndex < previous.dayIndex
      ) {
        baselineRecommendationByCardId.set(cardId, recommendation);
      }
    }
    // 模拟考试仍是独立动作，但 FSRS 后续排期必须继续展示；完成训练路径也不删除未来记忆。
    const currentStage =
      bundle.stages.find(stage => stage.id === trainingPath.activeStageId) ??
      bundle.stages.find(
        stage => stage.id === trainingPath.stageEvaluation.currentStageId
      ) ??
      [...bundle.stages].sort((left, right) => left.order - right.order)[0];
    const activeStageCardIds = new Set(
      currentStage?.policy?.scope === 'all_cards'
        ? bundle.cards.map(card => card.cardId)
        : bundle.cards
            .filter(card => card.stageId === currentStage?.id)
            .map(card => card.cardId)
    );
    if (
      trainingPath.stage === 'focus' &&
      trainingPath.focusCardIds.length > 0
    ) {
      const planStart = localDayStart(bundle.version.createdAt);
      const currentDay = localDayStart(input.dayStartsAt);
      const planEnd =
        planStart + Math.max(0, bundle.version.durationDays - 1) * DAY_MS;
      const recommendationStart = Math.max(currentDay, planStart);
      const remainingDays = Math.max(
        1,
        Math.floor((planEnd - recommendationStart) / DAY_MS) + 1
      );
      const priorityByCardId = new Map(
        bundle.cards.map(card => [card.cardId, PRIORITY_WEIGHT[card.priority]])
      );
      const focusCardIds = [...new Set(trainingPath.focusCardIds)].sort(
        (left, right) =>
          (priorityByCardId.get(left) ?? PRIORITY_WEIGHT.medium) -
            (priorityByCardId.get(right) ?? PRIORITY_WEIGHT.medium) ||
          left.localeCompare(right)
      );
      const dailyCount = Math.ceil(focusCardIds.length / remainingDays);
      focusCardIds.forEach((cardId, index) => {
        const dayIndex = Math.min(
          remainingDays,
          Math.floor(index / Math.max(1, dailyCount)) + 1
        );
        focusRecommendationByCardId.set(cardId, {
          kind: index < dailyCount ? 'today' : 'ahead',
          dayIndex,
        });
      });
    }
    const constrainedStageNeeds = trainingPath.focusCardIds.filter(cardId =>
      activeStageCardIds.has(cardId)
    );
    const hasUnpracticedStageNeeds = trainingPath.focusCardIds.some(
      cardId => !memoryByCardId.has(cardId)
    );
    const stageNeedsFallback =
      trainingPath.stage === 'baseline' &&
      constrainedStageNeeds.length === 0 &&
      hasUnpracticedStageNeeds;
    // 基线摸底一次释放全部尚未首次作答的卡片；后续阶段使用训练路径给出的补强集合。
    const stageNeededCardIds = new Set(trainingPath.focusCardIds);
    const examFailedFocusCardIds = new Set(
      trainingPath.stage === 'focus' &&
        trainingPath.latestExamResult &&
        !trainingPath.latestExamResult.passed
        ? trainingPath.focusCardIds
        : []
    );
    const addStageCandidate = (
      card: ReviewPlanCard,
      memory?: CardMemoryState
    ) => {
      addCandidate(candidates, bundle.plan.id, card, 'stage_priority', memory);
      if (examFailedFocusCardIds.has(card.cardId)) {
        addCandidate(candidates, bundle.plan.id, card, 'exam_failed', memory);
      }
    };
    const usesAllCardPolicy = bundle.stages.some(
      stage => stage.policy?.scope === 'all_cards'
    );
    const practicedCardIds = new Set(
      compatibleAttempts
        .filter(
          attempt =>
            attempt.practiceMode !== 'exam' &&
            attempt.practiceMode !== 'consolidation'
        )
        .map(attempt => attempt.cardId)
    );
    const currentStageCards = bundle.cards
      .filter(card => usesAllCardPolicy || card.stageId === currentStage?.id)
      .sort(
        (left, right) =>
          PRIORITY_WEIGHT[left.priority] - PRIORITY_WEIGHT[right.priority] ||
          left.cardId.localeCompare(right.cardId)
      );
    const pacing = calculateReviewPlanPacing({
      startAt: bundle.version.createdAt,
      durationDays: bundle.version.durationDays,
      dailyMinutes: bundle.version.dailyMinutes,
      cardIds: currentStageCards
        .filter(card => !memoryByCardId.has(card.cardId))
        .filter(card => !practicedCardIds.has(card.cardId))
        .map(card => card.cardId),
    });
    const plannedCardIds = new Set(
      pacing.days
        .filter(day => day.startsAt <= input.dayStartsAt)
        .flatMap(day => day.cardIds)
    );
    for (const card of bundle.cards) {
      const memory = memoryByCardId.get(card.cardId);
      const dueReason = memory
        ? reasonForMemory(
            memory,
            input.dayStartsAt,
            input.dayEndsAt,
            input.generatedAt
          )
        : undefined;
      // “今天做过”只阻止同一正式入口重复出现；阶段补强仍必须保留可执行任务。
      const needsStage = stageNeededCardIds.has(card.cardId);
      const baselineUnattempted =
        trainingPath.stage === 'baseline' &&
        needsStage &&
        !practicedCardIds.has(card.cardId);
      if (baselineUnattempted) {
        // 基线要求本计划内全部卡完成首次作答，即使全局 FSRS 尚未到期。
        baselineReleaseAllCardIds.add(card.cardId);
      }
      const completedTodayDue =
        completedTodayCardIds.has(card.cardId) &&
        (dueReason === 'overdue' || dueReason === 'due');
      if (completedTodayDue && !needsStage) {
        // 同一自然日已经完成过的卡不再次进入当前执行队列；未来排期仍保留。
        continue;
      }
      // “今天做过”只是事件历史；若结果仍未通过，下一轮仍要继续阶段补强。
      if (dueReason) {
        // 当前重点卡或同日“重来”补强可以提前执行；普通未来 FSRS 卡仍保留
        // 正式排期，避免仅因刷新就从后续排期跳入现在复习。
        if (!completedTodayDue) {
          addCandidate(candidates, bundle.plan.id, card, dueReason, memory);
        }
        if (needsStage) {
          addStageCandidate(card, memory);
        }
      } else if (
        needsStage &&
        trainingPath.stage === 'baseline' &&
        !practicedCardIds.has(card.cardId)
      ) {
        // 基线摸底一次锁定全部未首答卡；持续天数只影响非基线阶段排期。
        addStageCandidate(card);
        addCandidate(candidates, bundle.plan.id, card, 'new_card');
        baselineReleaseAllCardIds.add(card.cardId);
      } else if (needsStage) {
        if (memory) {
          addStageCandidate(card, memory);
        } else if (trainingPath.stage === 'focus') {
          // 考试失败卡可能尚无新的 FSRS 状态；重点强化仍必须给出可执行任务。
          addStageCandidate(card);
        } else if (
          (stageNeedsFallback ||
            usesAllCardPolicy ||
            card.stageId === currentStage?.id) &&
          !practicedCardIds.has(card.cardId) &&
          (plannedCardIds.has(card.cardId) || stageNeedsFallback)
        ) {
          addStageCandidate(card);
          addCandidate(candidates, bundle.plan.id, card, 'new_card');
        }
      } else if (
        !memory &&
        trainingPath.stage !== 'exam' &&
        trainingPath.stage !== 'completed' &&
        (usesAllCardPolicy || card.stageId === currentStage?.id) &&
        !practicedCardIds.has(card.cardId) &&
        plannedCardIds.has(card.cardId)
      ) {
        addCandidate(candidates, bundle.plan.id, card, 'new_card');
        if (card.priority === 'high') {
          addCandidate(candidates, bundle.plan.id, card, 'stage_priority');
        }
      }
    }
  }

  return {
    candidates,
    baselineReleaseAllCardIds,
    baselineRecommendationByCardId,
    focusRecommendationByCardId,
    sameDayAgainStageCardIds,
  };
};
