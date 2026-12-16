// 将确定性未来负载事实格式化为总览图表模型。
import type { ReviewPlanFutureLoadForecast } from 'renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService';
import type { ReviewPlanFutureLoadDisplayModel } from './display/reviewPlanOverviewDisplayModel';
import { reviewPlanModelText } from './reviewPlanModelText';
import { formatReviewPlanWeekday } from './reviewPlanModelText';

/** 未来负载展示映射所需输入。 */
export interface MapReviewPlanFutureLoadToDisplayInput {
  /** 领域层计算出的确定到期、预测引入与锁定阶段。 */
  forecast: ReviewPlanFutureLoadForecast;
  /** 按真实卡片标识索引的问题标题。 */
  cardTitles?: Readonly<Record<string, string>>;
  /** 用于格式化“明天”的当前时间。 */
  now: number;
}

const formatDayLabel = (
  /** 预测日期的本地日开始时间。 */ startsAt: number,
  /** 当前时间。 */ now: number
): string => {
  const tomorrow = new Date(now);
  tomorrow.setHours(0, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (startsAt === tomorrow.getTime())
    return reviewPlanModelText('futureLoad.tomorrow', '明天');
  return (
    formatReviewPlanWeekday(new Date(startsAt)) ||
    reviewPlanModelText('futureLoad.futureDate', '未来日期')
  );
};

/** 仅格式化领域事实，不在展示层重新推算排期。 */
export const mapReviewPlanFutureLoadToDisplay = (
  /** 未来负载、卡片标题和当前时间。 */ input: MapReviewPlanFutureLoadToDisplayInput
): ReviewPlanFutureLoadDisplayModel => {
  const confirmedDueCount = input.forecast.days.reduce(
    (total, day) => total + day.confirmedCardIds.length,
    0
  );
  const firstConfirmedDay = input.forecast.days.find(
    day => day.confirmedCardIds.length > 0
  );
  const lockedCardCount = input.forecast.lockedStages.reduce(
    (total, stage) => total + stage.cardIds.length,
    0
  );
  const lockedStageNames = input.forecast.lockedStages
    .map(stage => stage.stageTitle)
    .join('、');
  return {
    status: 'ready',
    title: reviewPlanModelText('futureLoad.title', '未来 7 天负载'),
    explanation: reviewPlanModelText(
      'futureLoad.explanation',
      '实色任务来自已保存的 FSRS 到期时间；预测引入只按当前阶段、卡片优先级和每日预算推演。'
    ),
    nextReviewLabel: firstConfirmedDay
      ? reviewPlanModelText('futureLoad.nextReview', '预计{{day}}', {
          day: formatDayLabel(firstConfirmedDay.startsAt, input.now),
        })
      : reviewPlanModelText(
          'futureLoad.noNextReview',
          '暂无已确定的未来到期任务'
        ),
    refreshExplanation: reviewPlanModelText(
      'futureLoad.refreshExplanation',
      '完成正式复习、恢复计划或到达新的排期时间后，系统会根据最新记忆状态重新计算。'
    ),
    forecastBasis: [
      {
        id: 'daily-budget',
        label: reviewPlanModelText('futureLoad.dailyBudget', '每日预算'),
        value: reviewPlanModelText(
          'futureLoad.dailyBudgetValue',
          '{{minutes}} 分钟',
          { minutes: input.forecast.dailyBudgetMinutes }
        ),
        explanation: reviewPlanModelText(
          'futureLoad.dailyBudgetExplanation',
          '限制每天确定任务与预测引入卡片的总投入。'
        ),
      },
      {
        id: 'confirmed-due',
        label: reviewPlanModelText('futureLoad.confirmedDue', '7 天确定到期'),
        value: reviewPlanModelText(
          'futureLoad.confirmedDueValue',
          '{{count}} 卡次',
          { count: confirmedDueCount }
        ),
        explanation: reviewPlanModelText(
          'futureLoad.confirmedDueExplanation',
          '只统计已经存在 FSRS 到期时间的任务。'
        ),
      },
      {
        id: 'active-stage',
        label: reviewPlanModelText('futureLoad.activeStage', '当前阶段待引入'),
        value: reviewPlanModelText(
          'futureLoad.activeStageValue',
          '{{count}} 张',
          { count: input.forecast.activeStagePendingCardIds.length }
        ),
        explanation: reviewPlanModelText(
          'futureLoad.activeStageExplanation',
          '按阶段内优先级与剩余时间预算推演首次练习。'
        ),
      },
    ],
    lockedStage:
      lockedCardCount > 0
        ? {
            stageLabel: reviewPlanModelText(
              'futureLoad.lockedStage',
              '后续锁定阶段 · {{stages}}',
              { stages: lockedStageNames }
            ),
            cardCountLabel: reviewPlanModelText(
              'futureLoad.lockedCards',
              '{{count}} 张卡',
              { count: lockedCardCount }
            ),
            explanation: reviewPlanModelText(
              'futureLoad.lockedExplanation',
              '不会为尚未解锁的 {{count}} 张卡编造日期；前序阶段全部条件达成后再参与预测。',
              { count: lockedCardCount }
            ),
          }
        : undefined,
    days: input.forecast.days.map((day, index) => {
      const cardIds = [
        ...day.confirmedCardIds,
        ...day.predictedIntroductionCardIds,
      ];
      return {
        id: `future-day-${index + 1}`,
        label: formatDayLabel(day.startsAt, input.now),
        scheduledCount: day.confirmedCardIds.length,
        newCount: day.predictedIntroductionCardIds.length,
        confirmedDueCount: day.confirmedCardIds.length,
        predictedIntroductionCount: day.predictedIntroductionCardIds.length,
        estimatedMinutes: day.estimatedMinutes,
        isOverBudget: day.isOverBudget,
        overBudgetLabel: day.isOverBudget
          ? reviewPlanModelText(
              'futureLoad.overBudget',
              '超出预算 {{minutes}} 分钟',
              { minutes: day.overBudgetMinutes }
            )
          : undefined,
        cardTitles: cardIds.map(
          cardId =>
            input.cardTitles?.[cardId] ??
            reviewPlanModelText(
              'futureLoad.missingCardTitle',
              '题目内容暂不可用'
            )
        ),
      };
    }),
  };
};
