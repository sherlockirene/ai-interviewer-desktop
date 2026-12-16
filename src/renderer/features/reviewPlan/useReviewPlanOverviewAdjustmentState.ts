import * as React from 'react';
import type { SetURLSearchParams } from 'react-router-dom';
import type { ProposeReviewPlanAdjustmentInput } from 'renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService';
import type {
  ReviewPlanEvaluation,
  ReviewPlanGraphCheckpoint,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanDiagnosisArtifactView } from './hooks/useReviewPlanDiagnosisController';
import {
  buildReviewPlanAdjustmentInput,
  createReviewPlanAdjustmentRecoveryActions,
} from './reviewPlanAdjustmentRecoveryActions';

/** 总览调整恢复动作依赖的最小控制器端口。 */
interface ReviewPlanOverviewAdjustmentController {
  /** 重新生成一份调整候选。 */
  retry: (
    input: ProposeReviewPlanAdjustmentInput
  ) => Promise<ReviewPlanPendingPatchRecord>;
  /** 恢复已有 pending checkpoint。 */
  resumePending: (
    input: ProposeReviewPlanAdjustmentInput
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  /** 读取当前输入对应的轻量 checkpoint。 */
  loadCheckpoint: (
    input: ProposeReviewPlanAdjustmentInput
  ) => Promise<ReviewPlanGraphCheckpoint | null>;
}

interface UseReviewPlanOverviewAdjustmentStateInput {
  adjustmentController: ReviewPlanOverviewAdjustmentController;
  selected?: ReviewPlanVersionBundle;
  selectedEvaluation?: ReviewPlanEvaluation;
  selectedDiagnosisArtifact?: ReviewPlanDiagnosisArtifactView;
  setAdjustments: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanPendingPatchRecord>>
  >;
  setAdjustmentCheckpoints: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanGraphCheckpoint>>
  >;
  loadSafely: () => Promise<unknown>;
  setParams: SetURLSearchParams;
}

/** 集中管理总览中调整输入、恢复/重试及失败游标状态。 */
export const useReviewPlanOverviewAdjustmentState = ({
  adjustmentController,
  selected,
  selectedEvaluation,
  selectedDiagnosisArtifact,
  setAdjustments,
  setAdjustmentCheckpoints,
  loadSafely,
  setParams,
}: UseReviewPlanOverviewAdjustmentStateInput) => {
  const [adjusting, setAdjusting] = React.useState(false);
  const adjustmentInput =
    selected && selectedEvaluation
      ? buildReviewPlanAdjustmentInput({
          bundle: selected,
          evaluation: selectedEvaluation,
          artifact: selectedDiagnosisArtifact,
        })
      : null;
  const recoveryActions = adjustmentInput
    ? createReviewPlanAdjustmentRecoveryActions({
        controller: adjustmentController,
        input: adjustmentInput,
        onResolved: async next => {
          if (!selected) return;
          setAdjustments(current =>
            new Map(current).set(selected.plan.id, next)
          );
          setAdjustmentCheckpoints(current => {
            const nextCheckpoints = new Map(current);
            nextCheckpoints.delete(selected.plan.id);
            return nextCheckpoints;
          });
          await loadSafely();
          setParams({ planId: selected.plan.id, mode: 'adjustment' });
        },
      })
    : undefined;
  const runRecoveryAction = async (action?: () => Promise<unknown>) => {
    if (!action) return;
    setAdjusting(true);
    try {
      await action();
    } catch (error) {
      if (selected && adjustmentInput) {
        const checkpoint = await adjustmentController
          .loadCheckpoint(adjustmentInput)
          .catch(() => null);
        const fallbackCheckpoint: ReviewPlanGraphCheckpoint = checkpoint ?? {
          threadId: `review-plan:adjust:${selected.plan.id}:${adjustmentInput.inputFingerprint}`,
          graphSchemaVersion: 1,
          state: {
            planId: selected.plan.id,
            baseVersionId: selected.version.id,
            operation: 'adjust',
            inputFingerprint: adjustmentInput.inputFingerprint,
            retryCount: 0,
            validationStatus: 'blocked',
            errorCode:
              error instanceof Error
                ? error.message
                : 'review_plan_adjustment_failed',
            graphSchemaVersion: 1,
          },
          updatedAt: Date.now(),
        };
        setAdjustmentCheckpoints(current =>
          new Map(current).set(selected.plan.id, fallbackCheckpoint)
        );
        setParams({ planId: selected.plan.id, mode: 'adjustment' });
      }
    } finally {
      setAdjusting(false);
    }
  };

  return {
    adjusting,
    adjustmentInput,
    recoveryActions,
    runRecoveryAction,
  };
};
