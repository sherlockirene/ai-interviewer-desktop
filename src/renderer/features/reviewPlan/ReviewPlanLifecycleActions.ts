// 计划总览中暂停、归档、完成和恢复动作的确定性编排。
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type { ReviewPlan } from 'shared/review-plan/types';

type LifecycleFacade = Pick<
  ReviewPlanFacade,
  'updatePlanStatus' | 'archivePlan' | 'restorePlan'
>;

/** 生命周期动作创建所需的当前计划上下文。 */
export interface ReviewPlanLifecycleActionInput {
  /** 计划持久化真相源。 */
  facade: LifecycleFacade;
  /** 当前计划标识。 */
  planId: string;
  /** 当前计划生命周期状态。 */
  planStatus: ReviewPlan['status'];
  /** 当前训练路径是否已满足用户主动完成计划的条件。 */
  completionAvailable: boolean;
  /** 动作成功后重新加载页面快照。 */
  onReload: () => Promise<unknown>;
}

/** 供总览组件直接绑定的计划生命周期动作。 */
export interface ReviewPlanLifecycleActions {
  onPausePlan: () => Promise<void>;
  onArchivePlan?: () => Promise<void>;
  onCompletePlan?: () => Promise<void>;
  onResumePlan: () => Promise<void>;
  onRestorePlan?: () => Promise<void>;
}

/** 创建带刷新闭环的生命周期动作，不处理 UI 弹窗状态。 */
export const createReviewPlanLifecycleActions = ({
  completionAvailable,
  facade,
  onReload,
  planId,
  planStatus,
}: ReviewPlanLifecycleActionInput): ReviewPlanLifecycleActions => {
  const onPausePlan = async () => {
    await facade.updatePlanStatus(planId, 'paused', Date.now());
    await onReload();
  };
  const onResumePlan = async () => {
    await facade.updatePlanStatus(planId, 'active', Date.now());
    await onReload();
  };
  const onArchivePlan =
    planStatus !== 'archived'
      ? async () => {
          await facade.archivePlan(planId, Date.now());
          await onReload();
        }
      : undefined;
  const onCompletePlan = completionAvailable
    ? async () => {
        await facade.updatePlanStatus(planId, 'completed', Date.now());
        await onReload();
      }
    : undefined;
  const onRestorePlan =
    planStatus === 'archived'
      ? async () => {
          await facade.restorePlan(planId, Date.now());
          await onReload();
        }
      : undefined;

  return {
    onArchivePlan,
    onCompletePlan,
    onPausePlan,
    onRestorePlan,
    onResumePlan,
  };
};
