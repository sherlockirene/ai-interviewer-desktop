// 使用 FSRS 到期事实和当前阶段预算生成可解释的未来七天负载。
import type {
  CardMemoryState,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { calculateReviewPlanPacing } from './ReviewPlanPacingService';

const ESTIMATED_MINUTES_PER_CARD = 4;
const FORECAST_DAY_COUNT = 7;
const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 } as const;

/** 未来一天的确定任务与预算推演结果。 */
export interface ReviewPlanFutureLoadDay {
  /** 本地自然日开始时间。 */
  startsAt: number;
  /** 已有 FSRS dueAt 支撑的确定到期卡片。 */
  confirmedCardIds: string[];
  /** 只在当前阶段内按优先级和预算推演的待引入卡片。 */
  predictedIntroductionCardIds: string[];
  /** 按每张卡四分钟估算的当日投入。 */
  estimatedMinutes: number;
  /** 当日确定任务是否已经超过计划时间预算。 */
  isOverBudget: boolean;
  /** 超出计划时间预算的分钟数；未超载时为零。 */
  overBudgetMinutes: number;
}

/** 尚未获得确定日期的后续阶段。 */
export interface ReviewPlanLockedStageForecast {
  /** 后续阶段标识。 */
  stageId: string;
  /** 后续阶段标题。 */
  stageTitle: string;
  /** 当前阶段完成前不参与日期预测的卡片。 */
  cardIds: string[];
}

/** 总览消费的确定性未来负载事实。 */
export interface ReviewPlanFutureLoadForecast {
  /** 从明天开始的连续七个本地自然日。 */
  days: ReviewPlanFutureLoadDay[];
  /** 当前允许推演新卡引入的阶段。 */
  currentStageId?: string;
  /** 当前阶段仍没有记忆状态的待引入卡片。 */
  activeStagePendingCardIds: string[];
  /** 后续锁定阶段及其真实卡片，不编造具体日期。 */
  lockedStages: ReviewPlanLockedStageForecast[];
  /** 计划版本设定的每日时间预算。 */
  dailyBudgetMinutes: number;
}

/** 未来负载计算所需的调度事实。 */
export interface CalculateReviewPlanFutureLoadInput {
  /** 当前选中的不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 计划卡片当前持久化的 FSRS 记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 阶段评估器选出的当前阶段；全部完成时为空。 */
  currentStageId?: string;
  /** 今日队列已接纳的卡片，避免再次预测为未来首次引入。 */
  todayQueueCardIds?: string[];
  /** 预测起点时间；测试可注入固定值。 */
  now: number;
}

const getTomorrowStartsAt = (/** 当前时间。 */ now: number): number => {
  const date = new Date(now);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1
  ).getTime();
};

const getPlanEndsAt = (
  /** 当前计划版本创建时间。 */ createdAt: number,
  /** 计划约定的持续自然日数。 */ durationDays: number
): number => {
  const createdDate = new Date(createdAt);
  return new Date(
    createdDate.getFullYear(),
    createdDate.getMonth(),
    createdDate.getDate() + durationDays
  ).getTime();
};

const getCalendarDayDifference = (
  /** 未来排期起始日。 */
  startAt: number,
  /** 计划结束日。 */
  endAt: number
): number => {
  const start = new Date(startAt);
  const end = new Date(endAt);
  let days = 0;
  while (
    new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() <
    new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
  ) {
    start.setDate(start.getDate() + 1);
    days += 1;
  }
  return days;
};

/** 计算未来七天确定到期与预测引入，绝不为锁定阶段伪造日期。 */
export const calculateReviewPlanFutureLoad = (
  /** 计划、FSRS 状态、当前阶段与时间。 */ input: CalculateReviewPlanFutureLoadInput
): ReviewPlanFutureLoadForecast => {
  const tomorrowStartsAt = getTomorrowStartsAt(input.now);
  const planEndsAt = getPlanEndsAt(
    input.bundle.version.createdAt,
    input.bundle.version.durationDays
  );
  const remainingPlanDays = getCalendarDayDifference(
    tomorrowStartsAt,
    planEndsAt
  );
  const todayQueueCardIds = new Set(input.todayQueueCardIds ?? []);
  const planCardIds = new Set(input.bundle.cards.map(card => card.cardId));
  const memoryByCardId = new Map(
    input.memoryStates
      .filter(state => planCardIds.has(state.cardId))
      .map(state => [state.cardId, state])
  );
  const usesAllCardPolicy = input.bundle.stages.some(
    stage => stage.policy?.scope === 'all_cards'
  );
  const days: ReviewPlanFutureLoadDay[] = Array.from(
    { length: FORECAST_DAY_COUNT },
    (_, index) => {
      const start = new Date(tomorrowStartsAt);
      start.setDate(start.getDate() + index);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      const confirmedCardIds = input.bundle.cards
        .map(card => card.cardId)
        .filter(cardId => {
          const dueAt = memoryByCardId.get(cardId)?.dueAt;
          return Boolean(
            typeof dueAt === 'number' &&
              dueAt >= start.getTime() &&
              dueAt < end.getTime()
          );
        });
      return {
        startsAt: start.getTime(),
        confirmedCardIds,
        predictedIntroductionCardIds: [],
        estimatedMinutes: confirmedCardIds.length * ESTIMATED_MINUTES_PER_CARD,
        isOverBudget:
          confirmedCardIds.length * ESTIMATED_MINUTES_PER_CARD >
          input.bundle.version.dailyMinutes,
        overBudgetMinutes: Math.max(
          0,
          confirmedCardIds.length * ESTIMATED_MINUTES_PER_CARD -
            input.bundle.version.dailyMinutes
        ),
      };
    }
  );
  const activeStagePendingCards = input.bundle.cards
    .filter(
      card =>
        (usesAllCardPolicy || card.stageId === input.currentStageId) &&
        !memoryByCardId.has(card.cardId) &&
        !todayQueueCardIds.has(card.cardId)
    )
    .sort(
      (left, right) =>
        PRIORITY_WEIGHT[left.priority] - PRIORITY_WEIGHT[right.priority] ||
        left.cardId.localeCompare(right.cardId)
    );
  const pacing = calculateReviewPlanPacing({
    startAt: tomorrowStartsAt,
    durationDays: Math.max(1, remainingPlanDays),
    dailyMinutes: input.bundle.version.dailyMinutes,
    cardIds: activeStagePendingCards.map(card => card.cardId),
  });
  const pendingIntroductionCardIds = [
    ...pacing.days.flatMap(day => day.cardIds),
    ...pacing.unscheduledCardIds,
  ];
  let pendingIndex = 0;
  for (const [dayIndex, day] of days.entries()) {
    if (day.startsAt >= planEndsAt || remainingPlanDays <= dayIndex) continue;
    const remainingDays = remainingPlanDays - dayIndex;
    const remainingCardCount = pendingIntroductionCardIds.length - pendingIndex;
    const balancedCount =
      remainingCardCount > 0
        ? Math.ceil(remainingCardCount / remainingDays)
        : 0;
    const remainingMinutes = Math.max(
      0,
      input.bundle.version.dailyMinutes - day.estimatedMinutes
    );
    const introductionCapacity = Math.floor(
      remainingMinutes / ESTIMATED_MINUTES_PER_CARD
    );
    day.predictedIntroductionCardIds = pendingIntroductionCardIds.slice(
      pendingIndex,
      pendingIndex + Math.min(balancedCount, introductionCapacity)
    );
    pendingIndex += day.predictedIntroductionCardIds.length;
    day.estimatedMinutes +=
      day.predictedIntroductionCardIds.length * ESTIMATED_MINUTES_PER_CARD;
    day.isOverBudget = day.estimatedMinutes > input.bundle.version.dailyMinutes;
    day.overBudgetMinutes = Math.max(
      0,
      day.estimatedMinutes - input.bundle.version.dailyMinutes
    );
  }
  const currentStageOrder = input.bundle.stages.find(
    stage => stage.id === input.currentStageId
  )?.order;
  const lockedStages = input.bundle.stages
    .filter(
      stage =>
        !usesAllCardPolicy &&
        typeof currentStageOrder === 'number' &&
        stage.order > currentStageOrder
    )
    .map(stage => ({
      stageId: stage.id,
      stageTitle: stage.title,
      cardIds: input.bundle.cards
        .filter(
          card => card.stageId === stage.id && !memoryByCardId.has(card.cardId)
        )
        .map(card => card.cardId),
    }))
    .filter(stage => stage.cardIds.length > 0);
  return {
    days,
    currentStageId: input.currentStageId,
    activeStagePendingCardIds: activeStagePendingCards.map(card => card.cardId),
    lockedStages,
    dailyBudgetMinutes: input.bundle.version.dailyMinutes,
  };
};
