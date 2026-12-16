// 复习总览展示模型选择：统一处理计划、生成任务与调整状态的展示边界。
import type { ReviewPlanProgressFacts } from 'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type {
  DailyQueueSnapshot,
  ReviewPlanCompleteness,
  ReviewPlanEvaluation,
  ReviewPlanGenerationJob,
  ReviewPlanPendingPatchRecord,
  ReviewPlanProposal,
  ReviewPlanVersionBundle,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { ReviewPlanDiagnosisArtifactView } from './hooks/useReviewPlanDiagnosisController';
import type { ReviewPlanOverviewDisplayModel } from './model/reviewPlanDisplayModels';
import { reviewPlanModelText } from './model/reviewPlanModelText';
import {
  mapReviewPlanBundleToOverview,
  mapReviewPlanGenerationJobToOverview,
} from './model/reviewPlanOverviewMapper';

/** 计划总览模型选择所需的已加载事实。 */
export interface ReviewPlanOverviewModelStateInput {
  bundles: ReviewPlanVersionBundle[];
  selected?: ReviewPlanVersionBundle;
  selectedJob?: ReviewPlanGenerationJob;
  blockingGenerationJob?: ReviewPlanGenerationJob;
  direction?: StudyDirectionProposal;
  generationProposals: ReadonlyMap<string, ReviewPlanProposal>;
  availablePlans: Array<{
    id: string;
    title: string;
    status: ReviewPlanVersionBundle['plan']['status'];
    statusLabel: string;
  }>;
  completeness: ReviewPlanCompleteness;
  queue?: DailyQueueSnapshot;
  cardTitles: Readonly<Record<string, string>>;
  progress: ReviewPlanProgressFacts;
  selectedTrainingPath?: ReviewPlanTrainingPath;
  freshAttemptId?: string;
  evaluations: ReadonlyMap<string, ReviewPlanEvaluation>;
  diagnosisArtifacts: ReadonlyMap<string, ReviewPlanDiagnosisArtifactView>;
  selectedAdjustment?: ReviewPlanPendingPatchRecord;
}

/** 选择当前总览的基础模型，并叠加待处理调整状态。 */
export const selectReviewPlanOverviewModelState = ({
  bundles,
  selected,
  selectedJob,
  blockingGenerationJob,
  direction,
  generationProposals,
  availablePlans,
  completeness,
  queue,
  cardTitles,
  progress,
  selectedTrainingPath,
  freshAttemptId,
  evaluations,
  diagnosisArtifacts,
  selectedAdjustment,
}: ReviewPlanOverviewModelStateInput): ReviewPlanOverviewDisplayModel | null => {
  const generationJobToShow =
    blockingGenerationJob?.status !== 'succeeded'
      ? blockingGenerationJob
      : undefined;
  const baseModel = generationJobToShow
    ? mapReviewPlanGenerationJobToOverview({
        job: generationJobToShow,
        title:
          generationJobToShow.direction?.title ??
          direction?.suggestion.title ??
          reviewPlanModelText('generation.defaultTitle', '正在生成复习计划'),
        goal:
          generationJobToShow.direction?.expectedOutcome ??
          direction?.suggestion.expectedOutcome ??
          reviewPlanModelText(
            'generation.defaultGoal',
            '根据已确认方向生成可执行训练结构'
          ),
        availablePlans,
        proposal: generationProposals.get(generationJobToShow.id),
      })
    : selected
      ? mapReviewPlanBundleToOverview({
          bundle: selected,
          availableBundles: bundles,
          completeness,
          generationJob: selectedJob,
          queue,
          cardTitles,
          attempts: progress.attempts,
          reviewsByAttemptId: progress.reviewsByAttemptId,
          memoryStates: progress.memoryStates,
          reviewLogs: progress.reviewLogs,
          trainingPath: selectedTrainingPath,
          freshAttemptId,
          evaluation: evaluations.get(selected.plan.id),
          aiDiagnosis: diagnosisArtifacts.get(selected.plan.id),
        })
      : selectedJob
        ? mapReviewPlanGenerationJobToOverview({
            job: selectedJob,
            title:
              selectedJob.direction?.title ??
              direction?.suggestion.title ??
              reviewPlanModelText(
                'generation.defaultTitle',
                '正在生成复习计划'
              ),
            goal:
              selectedJob.direction?.expectedOutcome ??
              direction?.suggestion.expectedOutcome ??
              reviewPlanModelText(
                'generation.defaultGoal',
                '根据已确认方向生成可执行训练结构'
              ),
            availablePlans,
            proposal: generationProposals.get(selectedJob.id),
          })
        : null;
  if (!baseModel || !selectedAdjustment) return baseModel;
  return {
    ...baseModel,
    adjustment: {
      status:
        selectedAdjustment.patch.status === 'pending'
          ? 'approval_required'
          : selectedAdjustment.patch.status === 'conflict'
            ? 'conflict'
            : selectedAdjustment.patch.status === 'applied'
              ? 'applied'
              : 'none',
      summary: selectedAdjustment.patch.summary,
    },
  };
};
