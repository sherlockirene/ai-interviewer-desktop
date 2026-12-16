// 将总览业务模型转换成无状态页面直接消费的 UI 状态。
import type {
  ReviewPlanOptionDisplayModel,
  ReviewPlanOverviewDisplayModel,
} from './reviewPlanDisplayModels';

/** 总览哑页面需要的可执行性、恢复状态和计划选项。 */
export interface ReviewPlanOverviewViewState {
  /** 当前行动是否有可执行入口。 */
  canStartReview: boolean;
  /** 当前是否可以恢复已有复习。 */
  canResumeReview: boolean;
  /** 是否存在未完成正式复习草稿。 */
  hasResumableAttempt: boolean;
  /** 是否存在可恢复的活动会话。 */
  hasResumableSession: boolean;
  /** 活动会话是否已进入提前复习批次。 */
  hasResumableAheadSession: boolean;
  /** 未归档计划选项。 */
  activePlanOptions: ReviewPlanOptionDisplayModel[];
  /** 已归档计划选项。 */
  archivedPlanOptions: ReviewPlanOptionDisplayModel[];
}

/** 构造无状态总览页面的 UI 状态，不触碰 Facade 或 React 状态。 */
export const buildReviewPlanOverviewViewState = ({
  model,
  hasResumableAttempt = false,
  hasResumableSession = false,
  hasResumableAheadSession = false,
}: {
  model: ReviewPlanOverviewDisplayModel;
  hasResumableAttempt?: boolean;
  hasResumableSession?: boolean;
  hasResumableAheadSession?: boolean;
}): ReviewPlanOverviewViewState => {
  const planIsExecutable =
    model.completeness.status === 'available' &&
    model.completeness.level !== 'blocked';
  const queueIsExecutable =
    model.nextAction.action === 'consolidation' ||
    ((model.queueState === 'ready' || model.queueState === 'overdue') &&
      (model.nextAction.action === 'exam' ||
        model.queue.some(
          item => item.status === 'pending' && item.availability === 'ready'
        )));
  const activePlanOptions = model.availablePlans.filter(
    plan => plan.status !== 'archived'
  );
  const archivedPlanOptions = model.availablePlans.filter(
    plan => plan.status === 'archived'
  );

  return {
    activePlanOptions,
    archivedPlanOptions,
    canResumeReview:
      planIsExecutable &&
      (hasResumableAttempt ||
        hasResumableSession ||
        (queueIsExecutable && model.nextAction.action !== 'exam')),
    canStartReview: planIsExecutable && queueIsExecutable,
    hasResumableAheadSession,
    hasResumableAttempt,
    hasResumableSession,
  };
};
