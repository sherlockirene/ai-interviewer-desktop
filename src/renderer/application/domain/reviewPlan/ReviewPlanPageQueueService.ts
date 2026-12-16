import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
// 为全局复习页恢复、生成并持久化确定性的今日队列。
import type {
  DailyQueueItem,
  DailyQueueSnapshot,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanProgressFacts } from './ReviewPlanProgressLoader';
import {
  generateDailyReviewQueue,
  resolveDailyQueuePracticeMode,
} from './ReviewQueueService';

/** 页面消费的队列快照和真实卡片标题。 */
export interface ReviewPlanPageQueueResult {
  /** 已持久化或复用的今日队列。 */
  queue: DailyQueueSnapshot;
  /** 按全局卡片标识索引的问题标题。 */
  cardTitles: Readonly<Record<string, string>>;
}

/** 本地自然日队列的稳定时间边界。 */
interface LocalQueueDay {
  /** 本地日期，格式为 YYYY-MM-DD。 */
  queueDate: string;
  /** 本地当天开始时间。 */
  dayStartsAt: number;
  /** 本地当天结束时间。 */
  dayEndsAt: number;
}

/** 根据当前时间生成本地自然日边界，避免用 UTC 日期错排队列。 */
const getLocalQueueDay = (
  /** 用于确定队列日期的当前时间。 */ now: number
): LocalQueueDay => {
  const date = new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const dayStartsAt = new Date(year, date.getMonth(), date.getDate()).getTime();
  return {
    queueDate: `${year}-${month}-${day}`,
    dayStartsAt,
    dayEndsAt: dayStartsAt + 24 * 60 * 60 * 1000 - 1,
  };
};

/** 判断持久化快照是否仍与本次确定性队列一致。 */
const hasSameQueueItems = (
  /** 已经持久化的队列。 */ current: DailyQueueSnapshot | null,
  /** 本次按规则重新计算的队列。 */ next: DailyQueueSnapshot
) =>
  current?.ruleVersion === next.ruleVersion &&
  current.candidateCount === next.candidateCount &&
  current.deferredCount === next.deferredCount &&
  current.items.length === next.items.length &&
  current.items.every((item, index) => {
    const candidate = next.items[index];
    return (
      candidate?.cardId === item.cardId &&
      candidate.memoryVersion === item.memoryVersion &&
      candidate.planIds.join(',') === item.planIds.join(',') &&
      candidate.stageIds.join(',') === item.stageIds?.join(',') &&
      candidate.availability === item.availability &&
      candidate.availableAt === item.availableAt &&
      candidate.reasonCodes.join(',') === item.reasonCodes.join(',') &&
      candidate.recommendation?.kind === item.recommendation?.kind &&
      candidate.recommendation?.dayIndex === item.recommendation?.dayIndex &&
      (candidate.practiceMode ??
        resolveDailyQueuePracticeMode(candidate.reasonCodes)) ===
        (item.practiceMode ?? resolveDailyQueuePracticeMode(item.reasonCodes))
    );
  });

/**
 * 合并同一天的队列刷新结果。
 *
 * 已经向用户展示过的卡片保持原有相对顺序，但记忆版本、到期状态等
 * 采用最新计算结果；新进入今日排期的卡片只追加到末尾。
 */
export const mergeDailyQueueSnapshots = (
  /** 页面已经持久化并可能开始执行的当日快照。 */ current: DailyQueueSnapshot,
  /** 根据最新练习事实重新生成的当日快照。 */ generated: DailyQueueSnapshot
): DailyQueueSnapshot => {
  const generatedByCardId = new Map(
    generated.items.map(item => [item.cardId, item])
  );
  const retainedItems = current.items.flatMap(item => {
    const refreshed = generatedByCardId.get(item.cardId);
    if (!refreshed) return [];
    generatedByCardId.delete(item.cardId);
    const isActivatedStageTask =
      refreshed.availability === 'ready' &&
      refreshed.reasonCodes.includes('stage_priority') &&
      refreshed.recommendation !== undefined;
    const keepLaterUntilDue =
      item.availability === 'later' &&
      typeof item.availableAt === 'number' &&
      item.availableAt > generated.generatedAt &&
      refreshed.availability === 'ready' &&
      !isActivatedStageTask &&
      !refreshed.reasonCodes.includes('exam_failed');
    return [
      keepLaterUntilDue
        ? {
            ...refreshed,
            availability: 'later' as const,
            availableAt: item.availableAt,
          }
        : refreshed,
    ];
  });
  const appendedItems = generated.items.filter(item =>
    generatedByCardId.has(item.cardId)
  );
  return {
    ...generated,
    items: [...retainedItems, ...appendedItems].map((item, index) => ({
      ...item,
      rank: index + 1,
    })),
  };
};

/** 读取某计划按稳定 rank 排列且当前可立即练习的队列项。 */
export const getActionableQueueItems = (
  /** 已持久化或刚生成的当日队列。 */ queue: DailyQueueSnapshot | undefined,
  /** 当前用户选中的计划标识。 */ planId: string
): DailyQueueItem[] =>
  (queue?.items ?? [])
    .filter(
      item => item.planIds.includes(planId) && item.availability === 'ready'
    )
    .sort((left, right) => left.rank - right.rank);

/** 读取当前可立即执行的稳定卡片标识，兼容旧调用方。 */
export const getActionableQueueCardIds = (
  /** 已持久化或刚生成的当日队列。 */ queue: DailyQueueSnapshot | undefined,
  /** 当前用户选中的计划标识。 */ planId: string
): string[] => getActionableQueueItems(queue, planId).map(item => item.cardId);

/** 从计划真相源恢复今日队列，并只在规则结果变化时覆盖快照。 */
export const loadReviewPlanPageQueue = async (
  /** 复习计划持久化边界。 */ facade: ReviewPlanFacade,
  /** 所有计划的当前版本。 */ bundles: ReviewPlanVersionBundle[],
  /** 当前时间，用于确定本地自然日。 */ now: number,
  /** 已由页面统一读取的练习、AI 复盘和记忆事实。 */
  progressFacts?: ReviewPlanProgressFacts
): Promise<ReviewPlanPageQueueResult> => {
  const cardIds = [
    ...new Set(
      bundles.flatMap(bundle => bundle.cards.map(card => card.cardId))
    ),
  ];
  const localDay = getLocalQueueDay(now);
  const [memoryStates, currentQueue] = await Promise.all([
    progressFacts
      ? Promise.resolve(progressFacts.memoryStates)
      : facade.listCardMemoryStates(cardIds),
    facade.getDailyQueueSnapshot(localDay.queueDate),
  ]);
  const generatedQueue = generateDailyReviewQueue({
    ...localDay,
    generatedAt: now,
    bundles,
    memoryStates,
    attempts: progressFacts?.attempts,
    reviewsByAttemptId: progressFacts?.reviewsByAttemptId,
    reviewLogs: progressFacts?.reviewLogs,
    examResultsByPlanId: progressFacts?.examResultsByPlanId,
  });
  const nextQueue = currentQueue
    ? mergeDailyQueueSnapshots(currentQueue, generatedQueue)
    : generatedQueue;
  const queue =
    currentQueue && hasSameQueueItems(currentQueue, nextQueue)
      ? currentQueue
      : await facade.saveDailyQueueSnapshot(nextQueue);
  // 总览阶段结构需要展示锁定阶段卡片，不能只读取今日队列中的题目。
  const cards = await Promise.all(
    cardIds.map(cardId => facade.getPracticeCard(cardId))
  );
  return {
    queue,
    cardTitles: Object.fromEntries(
      cards.flatMap(card =>
        card ? [[card.cardId, card.questionText] as const] : []
      )
    ),
  };
};
