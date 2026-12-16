// 计划删除后的切换、关闭和错误反馈动作。
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { reviewPlanModelText } from './model/reviewPlanModelText';

type DeleteFacade = Pick<ReviewPlanFacade, 'deletePlan'>;
type SetPlanParams = (params: Record<string, string>) => void;

/** 删除计划动作输入。 */
export interface DeleteReviewPlanInput {
  /** 当前已加载的计划目录，用于删除后选择下一个计划。 */
  bundles: readonly ReviewPlanVersionBundle[];
  /** 计划持久化真相源。 */
  facade: DeleteFacade;
  /** 待删除计划标识。 */
  planId: string;
  /** 成功后关闭删除对话框。 */
  close: () => void;
  /** 成功后刷新页面快照。 */
  onReload: () => Promise<unknown>;
  /** 有下一个计划时交给工作区切换。 */
  onSelectPlan?: (planId: string) => void;
  /** 没有下一个计划时清理 URL 计划标识。 */
  setParams: SetPlanParams;
  /** 将稳定错误文案展示在删除对话框。 */
  setError?: (message: string) => void;
}

/** 执行删除并维护计划切换、刷新和稳定错误语义。 */
export const deleteReviewPlan = async ({
  bundles,
  close,
  facade,
  onReload,
  onSelectPlan,
  planId,
  setError,
  setParams,
}: DeleteReviewPlanInput): Promise<void> => {
  try {
    await facade.deletePlan(planId);
    const nextPlan =
      bundles.find(
        bundle => bundle.plan.id !== planId && bundle.plan.status !== 'archived'
      ) ?? bundles.find(bundle => bundle.plan.id !== planId);
    close();
    if (nextPlan && onSelectPlan) onSelectPlan(nextPlan.plan.id);
    else setParams(nextPlan ? { planId: nextPlan.plan.id } : {});
    await onReload();
  } catch (error) {
    setError?.(
      error instanceof Error &&
        error.message.includes('review_plan_delete_in_progress')
        ? reviewPlanModelText(
            'delete.workflowError',
            '计划仍有生成或调整工作流正在执行，请等待完成或先取消工作流后再删除。'
          )
        : reviewPlanModelText(
            'delete.genericError',
            '计划删除失败，已有卡片与成长记录未受影响，请稍后重试。'
          )
    );
  }
};
