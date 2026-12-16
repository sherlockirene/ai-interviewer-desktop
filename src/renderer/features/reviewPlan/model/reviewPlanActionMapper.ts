import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import type { ReviewPlanOverviewDisplayModel } from './reviewPlanDisplayModels';
import { reviewPlanModelText } from './reviewPlanModelText';
import { formatScheduleTime } from './reviewPlanQueueMapper';

const TEXT = createI18nTextProxy('reviewPlan', 'model.legacy.action', {
  archivedTitle: '计划已归档',
  archivedDetail: '恢复后会回到归档前状态，并根据最新记忆状态重新生成排期。',
  restore: '恢复计划',
  pausedTitle: '计划已暂停',
  pausedDetail: '恢复计划后，系统会根据最新记忆状态重新生成排期。',
  examTitle: '开始模拟考试',
  examAction: '开始模拟考试',
  aheadTitle: '提前开始后续复习',
  todayTitle: '继续今日复习',
  aheadAction: '开始后续复习',
  continueAction: '继续下一张',
  completedTitle: '模拟考试已通过',
  completedDetail: '训练路径已完成；可以开始一轮巩固练习，FSRS 排期保持不变。',
  consolidation: '开始巩固练习',
  waitingTitle: '当前阶段暂无立即任务',
  waitingStageTitle: '等待当前阶段复习',
  noSuggestedTitle: '当前没有建议卡',
  noDueTitle: '当前没有到期卡',
});

export const mapNextAction = (input: {
  /** 当前持久化计划状态。 */
  planStatus: ReviewPlanVersionBundle['plan']['status'];
  /** 当前可以立即练习且尚未完成的卡片。 */
  readyQueue: ReviewPlanOverviewDisplayModel['queue'];
  /** 今天稍后才可练习的卡片。 */
  laterQueue: ReviewPlanOverviewDisplayModel['queue'];
  /** 下一张卡的精确可练时间。 */
  nextLaterAt?: number;
  /** 用于区分今天与未来日期的当前时间。 */
  now: number;
  /** 训练路径当前动作。 */
  trainingAction?: 'practice' | 'exam' | 'completed';
  /** 当前考试动作锁定的卡片数量。 */
  examCardCount: number;
}): ReviewPlanOverviewDisplayModel['nextAction'] => {
  if (input.planStatus === 'archived') {
    return {
      state: 'archived',
      title: TEXT.archivedTitle,
      detail: TEXT.archivedDetail,
      actionLabel: TEXT.restore,
      remainingCount: 0,
    };
  }
  if (input.planStatus === 'paused') {
    return {
      state: 'paused',
      title: TEXT.pausedTitle,
      detail: TEXT.pausedDetail,
      actionLabel: TEXT.restore,
      remainingCount: 0,
    };
  }
  if (input.trainingAction === 'exam') {
    return {
      state: 'ready',
      title: TEXT.examTitle,
      detail: reviewPlanModelText(
        'legacy.action.examDetail',
        '本次将乱序作答 {{count}} 张计划卡并统一结算。',
        { count: input.examCardCount }
      ),
      actionLabel: TEXT.examAction,
      action: 'exam',
      remainingCount: input.examCardCount,
    };
  }
  if (input.readyQueue.length > 0) {
    const hasTodayReady = input.readyQueue.some(
      item => item.recommendation?.kind !== 'ahead'
    );
    const onlyAheadReady = !hasTodayReady;
    const startableQueue = onlyAheadReady
      ? input.readyQueue
      : input.readyQueue.filter(item => item.recommendation?.kind !== 'ahead');
    const minutes = startableQueue.reduce(
      (total, item) => total + item.estimatedMinutes,
      0
    );
    return {
      state: 'ready',
      title: onlyAheadReady ? TEXT.aheadTitle : TEXT.todayTitle,
      detail: onlyAheadReady
        ? reviewPlanModelText(
            'legacy.action.aheadDetail',
            '有 {{count}} 张卡可提前复习，预计 {{minutes}} 分钟。',
            { count: startableQueue.length, minutes }
          )
        : reviewPlanModelText(
            'legacy.action.todayDetail',
            '还有 {{count}} 张可立即练习，预计 {{minutes}} 分钟。',
            { count: startableQueue.length, minutes }
          ),
      actionLabel: onlyAheadReady ? TEXT.aheadAction : TEXT.continueAction,
      action: 'practice',
      remainingCount: startableQueue.length,
    };
  }
  if (input.trainingAction === 'completed') {
    return {
      state: 'completed',
      title: TEXT.completedTitle,
      detail: TEXT.completedDetail,
      actionLabel: TEXT.consolidation,
      action: 'completed',
      remainingCount: 0,
    };
  }
  if (input.laterQueue.length > 0) {
    if (input.trainingAction !== undefined) {
      if (input.trainingAction === 'practice') {
        return {
          state: 'waiting',
          title: TEXT.waitingTitle,
          detail: reviewPlanModelText(
            'legacy.action.waitingWithNext',
            '当前阶段没有可立即复习的卡片；可以开始一轮巩固练习，不会改变当前阶段或 FSRS 排期。下一张将在 {{time}} 可练。',
            { time: formatScheduleTime(input.nextLaterAt, input.now) }
          ),
          actionLabel: TEXT.consolidation,
          action: 'consolidation',
          remainingCount: 0,
          availableAt: input.nextLaterAt,
        };
      }
      return {
        state: 'waiting',
        title: TEXT.waitingStageTitle,
        detail: reviewPlanModelText(
          'legacy.action.waitingStageWithNext',
          '当前阶段暂无可立即复习的卡片，下一张将在 {{time}} 可练。',
          { time: formatScheduleTime(input.nextLaterAt, input.now) }
        ),
        remainingCount: 0,
        availableAt: input.nextLaterAt,
      };
    }
    return {
      state: 'waiting',
      title: TEXT.noSuggestedTitle,
      detail: reviewPlanModelText(
        'legacy.action.noSuggestedDetail',
        '下一张将在 {{time}} 到期；现在也可以先做一轮巩固练习。',
        { time: formatScheduleTime(input.nextLaterAt, input.now) }
      ),
      actionLabel: TEXT.consolidation,
      remainingCount: 0,
      availableAt: input.nextLaterAt,
      action: 'consolidation',
    };
  }
  if (input.trainingAction !== undefined) {
    if (input.trainingAction === 'practice') {
      return {
        state: 'waiting',
        title: TEXT.waitingTitle,
        detail: reviewPlanModelText(
          'legacy.action.waitingDetail',
          '当前阶段没有可立即复习的卡片；可以开始一轮巩固练习，不会改变当前阶段或 FSRS 排期。'
        ),
        actionLabel: TEXT.consolidation,
        action: 'consolidation',
        remainingCount: 0,
      };
    }
    return {
      state: 'waiting',
      title: TEXT.waitingStageTitle,
      detail: reviewPlanModelText(
        'legacy.action.waitingStageDetail',
        '当前阶段没有可立即复习的卡片，新的阶段任务出现后会进入现在复习。'
      ),
      remainingCount: 0,
    };
  }
  return {
    state: 'waiting',
    title: TEXT.noDueTitle,
    detail: reviewPlanModelText(
      'legacy.action.noDueDetail',
      '当前没有可立即复习的卡片；可以开始一轮巩固练习，新的 FSRS 排期出现后会自动进入后续排期。'
    ),
    actionLabel: TEXT.consolidation,
    remainingCount: 0,
    action: 'consolidation',
  };
};
