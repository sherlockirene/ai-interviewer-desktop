// 根据计划契约确定性分配首次练习，不调用 AI，也不修改 FSRS 记忆状态。

const ESTIMATED_MINUTES_PER_CARD = 4;

/** 计划中的一天及其首次练习卡片。 */
export interface ReviewPlanPacingDay {
  /** 从计划起始日开始的零基天数。 */
  dayIndex: number;
  /** 当地自然日开始时间。 */
  startsAt: number;
  /** 当天按预算分配的卡片标识。 */
  cardIds: string[];
  /** 按每张卡固定估算得到的投入分钟数。 */
  estimatedMinutes: number;
  /** 当天是否超过每日时间预算。 */
  isOverBudget: boolean;
}

/** 计划首次练习排期的完整确定性结果。 */
export interface ReviewPlanPacingResult {
  /** 从计划起始日开始的全部计划日。 */
  days: ReviewPlanPacingDay[];
  /** 在计划天数和每日预算内无法安排的卡片。 */
  unscheduledCardIds: string[];
  /** 每日预算按固定卡片时长换算出的最大卡数。 */
  dailyCapacity: number;
  /** 当前排期采用的单卡时间估算。 */
  estimatedMinutesPerCard: number;
}

/** 计算计划首次练习排期所需的输入。 */
export interface CalculateReviewPlanPacingInput {
  /** 计划版本创建时间，作为排期稳定起点。 */
  startAt: number;
  /** 计划持续的自然日数。 */
  durationDays: number;
  /** 用户设置的每日练习时间预算，单位分钟。 */
  dailyMinutes: number;
  /** 按计划优先级排序后的候选卡片标识。 */
  cardIds: string[];
  /** 已有 FSRS 记忆或已经进入今日队列的卡片，不再安排首次练习。 */
  excludedCardIds?: string[];
}

const normalizeLocalDay = (
  /** 任意时间戳。 */
  timestamp: number
): Date => {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

/** 按计划天数均匀分配卡片，并在容量不足时保留未排期事实。 */
export const calculateReviewPlanPacing = (
  /** 计划天数、每日预算和候选卡片。 */
  input: CalculateReviewPlanPacingInput
): ReviewPlanPacingResult => {
  const durationDays = Math.max(1, Math.floor(input.durationDays));
  const dailyCapacity = Math.max(
    1,
    Math.floor(input.dailyMinutes / ESTIMATED_MINUTES_PER_CARD)
  );
  const excludedCardIds = new Set(input.excludedCardIds ?? []);
  const cardIds = [...new Set(input.cardIds)].filter(
    cardId => !excludedCardIds.has(cardId)
  );
  const startDay = normalizeLocalDay(input.startAt);
  const days: ReviewPlanPacingDay[] = [];
  let nextCardIndex = 0;

  for (let dayIndex = 0; dayIndex < durationDays; dayIndex += 1) {
    const remainingCardCount = cardIds.length - nextCardIndex;
    const remainingDayCount = durationDays - dayIndex;
    const balancedCount =
      remainingCardCount > 0
        ? Math.ceil(remainingCardCount / remainingDayCount)
        : 0;
    const count = Math.min(dailyCapacity, balancedCount);
    const dayCards = cardIds.slice(nextCardIndex, nextCardIndex + count);
    nextCardIndex += dayCards.length;
    const estimatedMinutes = dayCards.length * ESTIMATED_MINUTES_PER_CARD;
    const day = new Date(startDay);
    day.setDate(day.getDate() + dayIndex);
    days.push({
      dayIndex,
      startsAt: day.getTime(),
      cardIds: dayCards,
      estimatedMinutes,
      isOverBudget: estimatedMinutes > input.dailyMinutes,
    });
  }

  return {
    days,
    unscheduledCardIds: cardIds.slice(nextCardIndex),
    dailyCapacity,
    estimatedMinutesPerCard: ESTIMATED_MINUTES_PER_CARD,
  };
};
