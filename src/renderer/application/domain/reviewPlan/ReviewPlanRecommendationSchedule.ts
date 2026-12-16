import type { ReviewPlanStageTemplate } from 'shared/review-plan/types';

/** 统一的单卡时间估算，单位为分钟。 */
export const REVIEW_PLAN_ESTIMATED_MINUTES_PER_CARD = 4;

const DAY_MS = 86_400_000;

/** 按卡片规模给出创建计划时的默认建议周期。 */
export const recommendReviewPlanDurationDays = (
  cardCount: number
): number => {
  const normalizedCount = Math.max(0, Math.floor(cardCount));
  if (normalizedCount <= 15) return 3;
  if (normalizedCount <= 40) return 7;
  if (normalizedCount <= 80) return 10;
  if (normalizedCount <= 120) return 14;
  return 21;
};

/** 一个阶段在计划中的建议日期窗口。 */
export interface ReviewPlanRecommendationStageWindow {
  /** 稳定阶段模板。 */
  template: ReviewPlanStageTemplate;
  /** 从计划首日开始计数的起始天。 */
  startDay: number;
  /** 从计划首日开始计数的结束天。 */
  endDay: number;
  /** 窗口包含的自然日数。 */
  dayCount: number;
  /** 本阶段建议练习的卡片。 */
  cardIds: string[];
  /** 本阶段去重卡片数。 */
  cardCount: number;
  /** 每个建议日的卡片数。 */
  dailyCardCounts: number[];
  /** 每个建议日的估算分钟数。 */
  dailyMinutes: number[];
  /** 每个建议日的本地自然日零点。 */
  startsAt: number;
  /** 窗口结束日的本地自然日零点。 */
  endsAt: number;
}

/** 创建计划时使用的确定性建议日程。 */
export interface ReviewPlanRecommendationSchedule {
  /** 用户确认的计划周期。 */
  durationDays: number;
  /** 三个阶段的建议窗口。 */
  stageWindows: ReviewPlanRecommendationStageWindow[];
  /** 计划普通日的建议每日投入，取基线窗口内的最高日负载。 */
  dailyMinutes: number;
  /** 固定单卡时间估算。 */
  estimatedMinutesPerCard: number;
}

/** 某个自然日对应的基线建议卡及其建议日序号。 */
export interface ReviewPlanRecommendationCard {
  /** 建议卡片当前是否已经到达建议日。 */
  kind: 'today' | 'ahead';
  /** 从计划首日开始计数的一基建议日序号。 */
  dayIndex: number;
}

/** 计算本地自然日零点，避免时分秒影响窗口比较。 */
const localDayStart = (timestamp: number): number => {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

/**
 * 按 5:4:1 分配阶段天数。
 *
 * 每个阶段至少占一天；不能整除时，剩余天数按阶段顺序分配，保证基线
 * 和强化不会因为取整被压缩为零天。两天以内的计划允许窗口重叠。
 */
export const allocateReviewPlanStageDayCounts = (
  durationDays: number
): [number, number, number] => {
  const normalizedDays = Math.max(1, Math.floor(durationDays));
  if (normalizedDays < 3) return [1, 1, 1];

  const weights = [5, 4, 1] as const;
  const counts = weights.map(weight =>
    Math.max(1, Math.floor((normalizedDays * weight) / 10))
  ) as [number, number, number];
  let remaining = normalizedDays - counts.reduce((sum, count) => sum + count, 0);
  let index = 0;
  while (remaining > 0) {
    counts[index % counts.length] += 1;
    remaining -= 1;
    index += 1;
  }
  while (remaining < 0) {
    const candidate = counts.length - 1 - (index % counts.length);
    if (counts[candidate] > 1) {
      counts[candidate] -= 1;
      remaining += 1;
    }
    index += 1;
  }
  return counts;
};

/** 把一组有序卡片均匀放入指定自然日窗口。 */
const distributeCardIds = (
  cardIds: readonly string[],
  dayCount: number
): { cardIds: string[]; dailyCardCounts: number[]; dailyMinutes: number[] } => {
  const uniqueCardIds = [...new Set(cardIds)].filter(Boolean);
  const normalizedDayCount = Math.max(1, Math.floor(dayCount));
  const dailyCardCounts: number[] = [];
  const assignedCardIds: string[] = [];
  let nextCardIndex = 0;

  for (let dayIndex = 0; dayIndex < normalizedDayCount; dayIndex += 1) {
    const remainingCards = uniqueCardIds.length - nextCardIndex;
    const remainingDays = normalizedDayCount - dayIndex;
    const count =
      remainingCards > 0 ? Math.ceil(remainingCards / remainingDays) : 0;
    dailyCardCounts.push(count);
    assignedCardIds.push(
      ...uniqueCardIds.slice(nextCardIndex, nextCardIndex + count)
    );
    nextCardIndex += count;
  }

  return {
    cardIds: assignedCardIds,
    dailyCardCounts,
    dailyMinutes: dailyCardCounts.map(
      count => count * REVIEW_PLAN_ESTIMATED_MINUTES_PER_CARD
    ),
  };
};

/** 计算三个阶段窗口和基线首批卡片的建议日程。 */
export const calculateReviewPlanRecommendationSchedule = (input: {
  /** 计划创建时间。 */
  startAt: number;
  /** 用户确认的计划周期。 */
  durationDays: number;
  /** 按题序和优先级稳定排序的计划卡片。 */
  cardIds: readonly string[];
}): ReviewPlanRecommendationSchedule => {
  const durationDays = Math.max(1, Math.floor(input.durationDays));
  const startAt = localDayStart(input.startAt);
  const [baselineDays, focusDays, examDays] =
    allocateReviewPlanStageDayCounts(durationDays);
  const windows = [
    { template: 'baseline' as const, dayCount: baselineDays },
    { template: 'stabilize' as const, dayCount: focusDays },
    { template: 'transfer' as const, dayCount: examDays },
  ];
  let nextStartDay = 1;
  const stageWindows = windows.map(({ template, dayCount }) => {
    const startDay =
      durationDays < 3 && template !== 'baseline'
        ? Math.min(durationDays, nextStartDay + 1)
        : nextStartDay;
    const endDay = Math.min(durationDays, startDay + dayCount - 1);
    const distribution =
      template === 'baseline'
        ? distributeCardIds(input.cardIds, dayCount)
        : { cardIds: [], dailyCardCounts: Array(dayCount).fill(0), dailyMinutes: Array(dayCount).fill(0) };
    const startsAt = startAt + (startDay - 1) * DAY_MS;
    const endsAt = startAt + (endDay - 1) * DAY_MS;
    nextStartDay = endDay + 1;
    return {
      template,
      startDay,
      endDay,
      dayCount,
      cardIds: distribution.cardIds,
      cardCount: distribution.cardIds.length,
      dailyCardCounts: distribution.dailyCardCounts,
      dailyMinutes: distribution.dailyMinutes,
      startsAt,
      endsAt,
    };
  });

  return {
    durationDays,
    stageWindows,
    dailyMinutes: Math.max(...stageWindows[0].dailyMinutes, 0),
    estimatedMinutesPerCard: REVIEW_PLAN_ESTIMATED_MINUTES_PER_CARD,
  };
};

/** 根据创建时冻结的日程，为队列卡片标记建议日，不改变可执行性。 */
export const getReviewPlanRecommendationCardsForDay = (
  /** 创建时计算出的稳定建议日程。 */
  schedule: ReviewPlanRecommendationSchedule,
  /** 当前队列所在本地自然日。 */
  targetAt: number
): Map<string, ReviewPlanRecommendationCard> => {
  const baseline = schedule.stageWindows.find(
    window => window.template === 'baseline'
  );
  if (!baseline || baseline.cardIds.length === 0) return new Map();

  const targetDay = localDayStart(targetAt);
  const firstDay = localDayStart(baseline.startsAt);
  const elapsedDay = Math.floor((targetDay - firstDay) / DAY_MS);
  const reachedDays = Math.max(0, elapsedDay + 1);
  const result = new Map<string, ReviewPlanRecommendationCard>();
  let cardIndex = 0;

  baseline.dailyCardCounts.forEach((count, dayOffset) => {
    const dayIndex = baseline.startDay + dayOffset;
    for (const cardId of baseline.cardIds.slice(cardIndex, cardIndex + count)) {
      result.set(cardId, {
        kind: dayOffset < reachedDays ? 'today' : 'ahead',
        dayIndex,
      });
      cardIndex += 1;
    }
  });
  return result;
};
