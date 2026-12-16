// 真实链路报告的计划摘要：把创建时冻结的阶段窗口投影为可读负载。
import type { ReviewPlanRecommendationSchedule } from '../ReviewPlanRecommendationSchedule';
import type {
  ReviewPlanLifecycleTraceLoadDay,
  ReviewPlanLifecycleTracePlan,
} from './reviewPlanLifecycleTraceTypes';

const DAY_MS = 86_400_000;

const STAGE_LABEL: Record<string, string> = {
  baseline: '基线摸底',
  stabilize: '重点强化',
  transfer: '模拟考试',
};

const localDayStart = (timestamp: number): number => {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

const formatDateLabel = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
};

const cardIdsForWindowDay = (input: {
  cardIds: readonly string[];
  dailyCardCounts: readonly number[];
  dayOffset: number;
}): string[] => {
  const start = input.dailyCardCounts
    .slice(0, input.dayOffset)
    .reduce((sum, count) => sum + count, 0);
  const count = input.dailyCardCounts[input.dayOffset] ?? 0;
  return input.cardIds.slice(start, start + count).map(cardId =>
    `Q${cardId.replace(/^card-/, '')}`
  );
};

const createLoad = (input: {
  schedule: ReviewPlanRecommendationSchedule;
  createdAt: number;
}): ReviewPlanLifecycleTraceLoadDay[] => {
  const createdDay = localDayStart(input.createdAt);
  return Array.from({ length: 7 }, (_, index) => {
    const targetAt = createdDay + index * DAY_MS;
    const day = Math.floor((targetAt - createdDay) / DAY_MS) + 1;
    const stageWindow = input.schedule.stageWindows.find(
      window => day >= window.startDay && day <= window.endDay
    );
    const dayOffset = stageWindow ? day - stageWindow.startDay : -1;
    const cardIds =
      stageWindow && dayOffset >= 0
        ? cardIdsForWindowDay({
            cardIds: stageWindow.cardIds,
            dailyCardCounts: stageWindow.dailyCardCounts,
            dayOffset,
          })
        : [];
    return {
      day: index + 1,
      dateLabel: formatDateLabel(targetAt),
      stageLabel: stageWindow
        ? STAGE_LABEL[stageWindow.template] ?? '未知阶段'
        : '计划结束后',
      cardIds,
      suggestedCount: cardIds.length,
      suggestedMinutes:
        stageWindow && dayOffset >= 0
          ? stageWindow.dailyMinutes[dayOffset] ?? 0
          : 0,
    };
  });
};

export const createTracePlanSummary = (input: {
  bundle: {
    plan: { id: string };
    version: {
      title: string;
      durationDays: number;
      dailyMinutes: number;
      createdAt: number;
    };
    cards: readonly { cardId: string }[];
  };
  schedule: ReviewPlanRecommendationSchedule;
}): ReviewPlanLifecycleTracePlan => ({
  id: input.bundle.plan.id,
  title: input.bundle.version.title,
  cardCount: input.bundle.cards.length,
  durationDays: input.bundle.version.durationDays,
  dailyMinutes: input.bundle.version.dailyMinutes,
  baselineCardCount: input.schedule.stageWindows[0]?.cardCount ?? 0,
  stageDayCounts: input.schedule.stageWindows.map(window => window.dayCount),
  load: createLoad({
    schedule: input.schedule,
    createdAt: input.bundle.version.createdAt,
  }),
});
