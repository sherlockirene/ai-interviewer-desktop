// 总览调整路由的智能分支：审批、拒绝和恢复动作共用持久化调整状态。
import type * as React from 'react';
import type { ReviewPlanPendingPatchRecord } from 'shared/review-plan/types';
import { ReviewPlanAdjustmentRoute } from './ReviewPlanAdjustmentRoute';
import type { useReviewPlanAdjustmentController } from './hooks/useReviewPlanAdjustmentController';
import type { PlanAdjustmentDisplayModel } from './model/reviewPlanDisplayModels';

type AdjustmentController = Pick<
  ReturnType<typeof useReviewPlanAdjustmentController>,
  'approve' | 'reject'
>;

/** 调整失败时可继续使用的恢复动作。 */
export interface ReviewPlanAdjustmentRecoveryActions {
  onRestore?: () => Promise<unknown>;
  onRetry?: () => Promise<unknown>;
}

/** 总览调整路由所需的控制器和计划状态端口。 */
export interface ReviewPlanOverviewAdjustmentBranchProps {
  /** 是否正在生成调整候选。 */
  adjusting: boolean;
  /** 当前调整展示模型。 */
  model: PlanAdjustmentDisplayModel;
  /** 当前待审批补丁；恢复态没有该记录。 */
  existingAdjustment?: ReviewPlanPendingPatchRecord;
  /** 调整持久化控制器。 */
  adjustmentController: AdjustmentController;
  /** 当前计划标识。 */
  selectedPlanId: string;
  /** 将审批/拒绝后的记录写回总览快照。 */
  setAdjustments: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanPendingPatchRecord>>
  >;
  /** 审批后刷新真实计划。 */
  loadSafely: () => Promise<unknown>;
  /** 返回计划总览。 */
  onBackToPlan: () => void;
  /** 失败态恢复或重试。 */
  recoveryActions?: ReviewPlanAdjustmentRecoveryActions;
  /** 统一处理恢复动作的 loading/error 游标。 */
  runRecoveryAction: (action?: () => Promise<unknown>) => Promise<void>;
}

/**
 * 只承载调整路由的业务动作，不让总览主容器同时管理审批和正常复习入口。
 */
export const ReviewPlanOverviewAdjustmentBranch = ({
  adjusting,
  model,
  existingAdjustment,
  adjustmentController,
  selectedPlanId,
  setAdjustments,
  loadSafely,
  onBackToPlan,
  recoveryActions,
  runRecoveryAction,
}: ReviewPlanOverviewAdjustmentBranchProps) => (
  <ReviewPlanAdjustmentRoute
    adjusting={adjusting}
    model={model}
    onApprove={async () => {
      if (!existingAdjustment) return;
      const next = await adjustmentController.approve(existingAdjustment);
      setAdjustments(current => new Map(current).set(selectedPlanId, next));
      await loadSafely();
    }}
    onBackToPlan={onBackToPlan}
    onReject={async () => {
      if (!existingAdjustment) return;
      const next = await adjustmentController.reject(existingAdjustment);
      setAdjustments(current => new Map(current).set(selectedPlanId, next));
    }}
    onRestore={() => {
      void runRecoveryAction(recoveryActions?.onRestore);
    }}
    onRetry={() => {
      void runRecoveryAction(recoveryActions?.onRetry);
    }}
  />
);
