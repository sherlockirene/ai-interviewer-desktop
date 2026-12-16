import type { ReviewPlanProgressFacts } from 'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import { evaluateReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type {
  ReviewPlanEvaluation,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { selectReviewPlanGenerationJobs } from './ReviewPlanGenerationSelection';

export interface ReviewPlanOverviewSelectionStateInput {
  bundles: ReviewPlanVersionBundle[];
  jobs: ReviewPlanGenerationJob[];
  evaluations: ReadonlyMap<string, ReviewPlanEvaluation>;
  adjustments: ReadonlyMap<string, ReviewPlanPendingPatchRecord>;
  adjustmentCheckpoints: ReadonlyMap<string, ReviewPlanGraphCheckpoint>;
  progress: ReviewPlanProgressFacts;
  selectedPlanId?: string;
  selectedJobId?: string;
  now?: number;
}

/** 统一选择总览当前计划、训练路径、生成任务和调整记录。 */
export const selectReviewPlanOverviewSelectionState = ({
  bundles,
  jobs,
  evaluations,
  adjustments,
  adjustmentCheckpoints,
  progress,
  selectedPlanId,
  selectedJobId,
  now = Date.now(),
}: ReviewPlanOverviewSelectionStateInput) => {
  const selected =
    bundles.find(bundle => bundle.plan.id === selectedPlanId) ??
    (selectedPlanId ? undefined : bundles[0]);
  const selectedEvaluation = selected
    ? evaluations.get(selected.plan.id)
    : undefined;
  const selectedTrainingPath = selected
    ? evaluateReviewPlanTrainingPath({
        bundle: selected,
        attempts: progress.attempts,
        reviewsByAttemptId: progress.reviewsByAttemptId,
        reviewLogs: progress.reviewLogs,
        examResults: progress.examResultsByPlanId[selected.plan.id],
        evaluatedAt: now,
      })
    : undefined;
  const selectedAdjustment = selected
    ? adjustments.get(selected.plan.id)
    : undefined;
  const selectedAdjustmentCheckpoint = selected
    ? adjustmentCheckpoints.get(selected.plan.id)
    : undefined;
  const generationSelection = selectReviewPlanGenerationJobs({
    jobs,
    routePlanId: selectedPlanId,
    selectedJobId,
    selectedPlanId: selected?.plan.id,
  });

  return {
    selected,
    selectedEvaluation,
    selectedTrainingPath,
    selectedAdjustment,
    selectedAdjustmentCheckpoint,
    ...generationSelection,
  };
};
