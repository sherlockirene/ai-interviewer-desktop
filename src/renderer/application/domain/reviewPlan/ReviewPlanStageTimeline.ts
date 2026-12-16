// 复习计划三关的建议日期窗口；窗口用于展示，不参与关卡状态判断。
import { calculateReviewPlanRecommendationSchedule } from './ReviewPlanRecommendationSchedule';
import type { ReviewPlanStageTemplate } from 'shared/review-plan/types';

/** 计算阶段日期窗口所需的计划事实。 */
export interface CalculateReviewPlanStageTimelineInput {
  /** 当前计划版本创建时间。 */
  createdAt: number;
  /** 用户设置的计划持续天数。 */
  durationDays: number;
  /** 用户设置的每日投入分钟数。 */
  dailyMinutes: number;
  /** 当前版本的去重卡片数。 */
  cardCount: number;
}

/** 一关在计划周期内的建议日期范围。 */
export interface ReviewPlanStageTimelineItem {
  /** 对应程序阶段模板。 */
  template: ReviewPlanStageTemplate;
  /** 从计划首日开始计数的起始天。 */
  startDay: number;
  /** 从计划首日开始计数的结束天。 */
  endDay: number;
  /** 本地起始日零点时间。 */
  startsAt: number;
  /** 本地结束日零点时间。 */
  endsAt: number;
}

/** 分配三关建议窗口；短计划可以重叠，但天数永远不阻止实际推进。 */
export const calculateReviewPlanStageTimeline = (
  input: CalculateReviewPlanStageTimelineInput
): ReviewPlanStageTimelineItem[] => {
  return calculateReviewPlanRecommendationSchedule({
    startAt: input.createdAt,
    durationDays: input.durationDays,
    cardIds: [],
  }).stageWindows.map(window => ({
    template: window.template,
    startDay: window.startDay,
    endDay: window.endDay,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
  }));
};
