import type {
  DailyQueueItem,
  DailyQueueReasonCode,
} from 'shared/review-plan/types';
import type { ReviewPlanRecommendationCard } from './ReviewPlanRecommendationSchedule';
import type { ReviewQueueCandidateCollection } from './ReviewQueueCandidateBuilder';
import type { GenerateDailyReviewQueueInput } from './ReviewQueueService';

const RULE_VERSION = 'review-queue-v1';
const REASON_WEIGHT: Record<DailyQueueReasonCode, number> = {
  overdue: 0,
  due: 1,
  new_card: 2,
  exam_failed: 3,
  stage_priority: 4,
  near_due: 5,
  scheduled: 6,
};
const DUE_REASONS = new Set<DailyQueueReasonCode>([
  'overdue',
  'due',
  'near_due',
]);

/** 将队列来源收敛为进入专注会话时的练习模式。 */
export const resolveDailyQueuePracticeMode = (
  /** 已合并、去重后的稳定原因码。 */
  reasonCodes: readonly DailyQueueReasonCode[]
): 'scheduled' | 'reinforcement' => {
  // 正式到期（逾期或此刻到期）优先走 scheduled；首次进入队列的新卡
  // 也必须走 scheduled，先建立 FSRS 记忆。纯阶段补强卡（包括已有 FSRS
  // 时间的未来卡）才走 reinforcement，并保留原有排期。
  if (reasonCodes.some(reason => reason === 'overdue' || reason === 'due')) {
    return 'scheduled';
  }
  if (reasonCodes.includes('new_card')) return 'scheduled';
  return reasonCodes.includes('stage_priority') ? 'reinforcement' : 'scheduled';
};

export interface ReviewQueueItemProjection {
  items: DailyQueueItem[];
  candidateCount: number;
  deferredCount: number;
  ruleVersion: string;
}

export const projectReviewQueueItems = (
  input: GenerateDailyReviewQueueInput,
  collection: ReviewQueueCandidateCollection
): ReviewQueueItemProjection => {
  const {
    candidates,
    baselineReleaseAllCardIds,
    baselineRecommendationByCardId,
    focusRecommendationByCardId,
    sameDayAgainStageCardIds,
  } = collection;
  const plannedNewCardCapacity = Math.max(
    1,
    Math.floor(
      input.bundles
        .filter(bundle => bundle.plan.status === 'active')
        .reduce((total, bundle) => total + bundle.version.dailyMinutes, 0) / 4
    )
  );
  const maximumNewCards =
    input.maximumNewCards ?? Math.min(plannedNewCardCapacity, 20);
  // 默认不截断候选集合：建议负载只标记“今日/可提前”，不应丢失后续排期。
  // 调用方显式传入 maximumCards 时仍可为专用会话设置上限。
  const maximumCards = input.maximumCards ?? Math.max(20, candidates.size);
  const dueCandidateCount = [...candidates.values()].filter(candidate =>
    [...candidate.reasonCodes].some(
      reason =>
        reason === 'overdue' ||
        reason === 'due' ||
        (reason === 'near_due' && candidate.dueAt <= input.dayEndsAt)
    )
  ).length;
  const availableNewCardSlots = Math.max(
    0,
    Math.min(maximumNewCards, plannedNewCardCapacity - dueCandidateCount)
  );
  let acceptedNewCards = 0;
  const eligibleCandidates = [...candidates.values()].sort((left, right) => {
    const leftRecommendation =
      (baselineReleaseAllCardIds.has(left.cardId)
        ? baselineRecommendationByCardId.get(left.cardId)
        : undefined) ?? focusRecommendationByCardId.get(left.cardId);
    const rightRecommendation =
      (baselineReleaseAllCardIds.has(right.cardId)
        ? baselineRecommendationByCardId.get(right.cardId)
        : undefined) ?? focusRecommendationByCardId.get(right.cardId);
    const recommendationWeight = (
      recommendation?: ReviewPlanRecommendationCard
    ) =>
      recommendation?.kind === 'today'
        ? 0
        : recommendation?.kind === 'ahead'
          ? 1
          : 2;
    const leftReason = Math.min(
      ...[...left.reasonCodes].map(reason => REASON_WEIGHT[reason])
    );
    const rightReason = Math.min(
      ...[...right.reasonCodes].map(reason => REASON_WEIGHT[reason])
    );
    return (
      leftReason - rightReason ||
      recommendationWeight(leftRecommendation) -
        recommendationWeight(rightRecommendation) ||
      left.dueAt - right.dueAt ||
      left.priorityWeight - right.priorityWeight ||
      left.cardId.localeCompare(right.cardId)
    );
  });
  const sorted = eligibleCandidates
    .filter(candidate => {
      if (
        input.maximumNewCards === undefined &&
        baselineReleaseAllCardIds.has(candidate.cardId)
      )
        return true;
      if ([...candidate.reasonCodes].some(reason => DUE_REASONS.has(reason)))
        return true;
      if (
        candidate.reasonCodes.has('stage_priority') &&
        !candidate.reasonCodes.has('new_card')
      )
        return true;
      if (
        !candidate.reasonCodes.has('new_card') &&
        !candidate.reasonCodes.has('stage_priority')
      )
        return true;
      acceptedNewCards += 1;
      return acceptedNewCards <= availableNewCardSlots;
    })
    .slice(0, maximumCards);

  const items: DailyQueueItem[] = sorted.map((candidate, index) => ({
    id: `${input.queueDate}:${candidate.cardId}`,
    queueDate: input.queueDate,
    cardId: candidate.cardId,
    planIds: [...candidate.planIds].sort(),
    stageIds: [...candidate.stageIds].sort(),
    reasonCodes: [...candidate.reasonCodes].sort(
      (left, right) => REASON_WEIGHT[left] - REASON_WEIGHT[right]
    ),
    // 普通未来 FSRS 卡不会因刷新绕过正式时间；基线未首答卡、当前重点卡或
    // 同日“重来”补强明确需要立即执行时，才保留在现在复习。
    availability:
      candidate.dueAt > input.generatedAt &&
      (candidate.reasonCodes.has('near_due') ||
        candidate.reasonCodes.has('scheduled')) &&
      !candidate.reasonCodes.has('exam_failed') &&
      !baselineReleaseAllCardIds.has(candidate.cardId) &&
      !(
        candidate.reasonCodes.has('stage_priority') &&
        (sameDayAgainStageCardIds.has(candidate.cardId) ||
          focusRecommendationByCardId.has(candidate.cardId))
      )
        ? 'later'
        : 'ready',
    availableAt:
      candidate.dueAt === Number.MAX_SAFE_INTEGER ? undefined : candidate.dueAt,
    rank: index + 1,
    estimatedMinutes: 4,
    ...(() => {
      const recommendation =
        (baselineReleaseAllCardIds.has(candidate.cardId)
          ? baselineRecommendationByCardId.get(candidate.cardId)
          : undefined) ?? focusRecommendationByCardId.get(candidate.cardId);
      return recommendation ? { recommendation } : {};
    })(),
    practiceMode: resolveDailyQueuePracticeMode(
      [...candidate.reasonCodes].sort(
        (left, right) => REASON_WEIGHT[left] - REASON_WEIGHT[right]
      )
    ),
    memoryVersion: candidate.memoryVersion,
    ruleVersion: RULE_VERSION,
  }));

  return {
    items,
    candidateCount: eligibleCandidates.length,
    deferredCount: eligibleCandidates.length - items.length,
    ruleVersion: RULE_VERSION,
  };
};
