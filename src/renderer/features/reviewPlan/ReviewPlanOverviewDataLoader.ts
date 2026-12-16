import type { ProposeReviewPlanAdjustmentInput } from 'renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService';
import { refreshReviewPlanEvaluation } from 'renderer/application/domain/reviewPlan/ReviewPlanEvaluationCoordinator';
import { loadReviewPlanPageQueue } from 'renderer/application/domain/reviewPlan/ReviewPlanPageQueueService';
import {
  type ReviewPlanProgressFacts,
  loadReviewPlanProgress,
} from 'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  DailyQueueSnapshot,
  ReviewPlanEvaluation,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
  ReviewPlanPendingPatchRecord,
  ReviewPlanProposal,
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
  ReviewPracticeSession,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { ReviewPlanDiagnosisArtifactView } from './hooks/useReviewPlanDiagnosisController';
import { buildReviewPlanAdjustmentInput } from './reviewPlanAdjustmentRecoveryActions';

interface ReviewPlanDiagnosisDataController {
  loadArtifact: (
    artifactId?: string
  ) => Promise<ReviewPlanDiagnosisArtifactView | null>;
}

interface ReviewPlanAdjustmentDataController {
  loadLatest: (planId: string) => Promise<ReviewPlanPendingPatchRecord | null>;
  resumePending: (
    input: ProposeReviewPlanAdjustmentInput
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  loadCheckpoint: (
    input: ProposeReviewPlanAdjustmentInput
  ) => Promise<ReviewPlanGraphCheckpoint | null>;
}

/** 一次总览刷新所需的完整数据快照。 */
export interface ReviewPlanOverviewData {
  bundles: ReviewPlanVersionBundle[];
  jobs: ReviewPlanGenerationJob[];
  directions: Map<string, StudyDirectionProposal>;
  generationProposals: Map<string, ReviewPlanProposal>;
  queue: DailyQueueSnapshot;
  cardTitles: Readonly<Record<string, string>>;
  progress: ReviewPlanProgressFacts;
  activePracticeSessions: Map<string, ReviewPracticeSession>;
  evaluations: Map<string, ReviewPlanEvaluation>;
  diagnosisArtifacts: Map<string, ReviewPlanDiagnosisArtifactView>;
  adjustments: Map<string, ReviewPlanPendingPatchRecord>;
  adjustmentCheckpoints: Map<string, ReviewPlanGraphCheckpoint>;
  practiceCards: Map<string, ReviewPracticeCard>;
}

/** 总览数据层的 IO 与控制器边界。 */
export interface ReviewPlanOverviewDataLoaderDependencies {
  facade: ReviewPlanFacade;
  resumePendingGenerationJobs?: () => Promise<unknown>;
  diagnosisController: ReviewPlanDiagnosisDataController;
  adjustmentController: ReviewPlanAdjustmentDataController;
  now: () => number;
}

/** 装载总览事实，页面只负责把快照写入 React 状态。 */
export const loadReviewPlanOverviewData = async (
  deps: ReviewPlanOverviewDataLoaderDependencies
): Promise<ReviewPlanOverviewData> => {
  await deps.resumePendingGenerationJobs?.();
  const [plans, jobs] = await Promise.all([
    deps.facade.listPlans({ includeArchived: true }),
    deps.facade.listGenerationJobs(),
  ]);
  const bundleValues = await Promise.all(
    plans.map(plan => deps.facade.getCurrentPlanBundle(plan.id))
  );
  const bundles = bundleValues.flatMap(value => (value ? [value] : []));
  const activePracticeSessionEntries = await Promise.all(
    bundles.map(async bundle => {
      const activeSession = await deps.facade.getActivePracticeSession?.(
        bundle.plan.id
      );
      return activeSession && activeSession.planVersionId === bundle.version.id
        ? ([bundle.plan.id, activeSession] as const)
        : undefined;
    })
  );
  const activePracticeSessions = new Map(
    activePracticeSessionEntries.filter(
      (entry): entry is readonly [string, ReviewPracticeSession] =>
        entry !== undefined
    )
  );
  const now = deps.now();
  const progress = await loadReviewPlanProgress(deps.facade, bundles);
  const pageQueue = await loadReviewPlanPageQueue(
    deps.facade,
    bundles,
    now,
    progress
  );
  const evaluationValues = await Promise.all(
    bundles.map(bundle =>
      refreshReviewPlanEvaluation({
        bundle,
        attempts: progress.attempts,
        reviewsByAttemptId: progress.reviewsByAttemptId,
        memoryStates: progress.memoryStates,
        reviewLogs: progress.reviewLogs,
        queue: pageQueue.queue,
        now,
        getLatestEvaluation: planId => deps.facade.getLatestEvaluation(planId),
        saveEvaluation: evaluation => deps.facade.saveEvaluation(evaluation),
      })
    )
  );
  const cardIds = [
    ...new Set(
      bundles.flatMap(bundle => bundle.cards.map(card => card.cardId))
    ),
  ];
  const cardValues = await Promise.all(
    cardIds.map(cardId => deps.facade.getPracticeCard(cardId))
  );
  const practiceCards = new Map(
    cardValues.flatMap(card => (card ? [[card.cardId, card] as const] : []))
  );
  const diagnosisArtifactValues = await Promise.all(
    evaluationValues.map(evaluation =>
      deps.diagnosisController.loadArtifact(evaluation.aiArtifactId)
    )
  );
  const adjustmentValues = await Promise.all(
    bundles.map(async (bundle, index) => {
      const existing = await deps.adjustmentController.loadLatest(
        bundle.plan.id
      );
      if (existing) return existing;
      const input = buildReviewPlanAdjustmentInput({
        bundle,
        evaluation: evaluationValues[index],
        artifact: diagnosisArtifactValues[index] ?? undefined,
      });
      if (!input) return null;
      try {
        return await deps.adjustmentController.resumePending(input);
      } catch {
        return null;
      }
    })
  );
  const adjustmentCheckpointValues = await Promise.all(
    bundles.map(async (bundle, index) => {
      if (adjustmentValues[index]) return null;
      const input = buildReviewPlanAdjustmentInput({
        bundle,
        evaluation: evaluationValues[index],
        artifact: diagnosisArtifactValues[index] ?? undefined,
      });
      if (!input) return null;
      try {
        return await deps.adjustmentController.loadCheckpoint(input);
      } catch {
        return null;
      }
    })
  );
  const directionValues = await Promise.all(
    jobs.map(job =>
      job.directionProposalId
        ? deps.facade.getStudyDirectionProposal(job.directionProposalId)
        : Promise.resolve(null)
    )
  );
  const proposalValues = await Promise.all(
    jobs.map(job =>
      job.proposalArtifactId
        ? deps.facade.getArtifact(job.proposalArtifactId)
        : Promise.resolve(null)
    )
  );
  return {
    bundles,
    jobs,
    directions: new Map(
      jobs.flatMap((job, index) => {
        const direction = directionValues[index];
        return direction && job.directionProposalId
          ? [[job.directionProposalId, direction] as const]
          : [];
      })
    ),
    generationProposals: new Map(
      jobs.flatMap((job, index) => {
        const artifact = proposalValues[index];
        return artifact?.kind === 'plan_proposal'
          ? [[job.id, artifact.payload as ReviewPlanProposal] as const]
          : [];
      })
    ),
    queue: pageQueue.queue,
    cardTitles: pageQueue.cardTitles,
    progress,
    activePracticeSessions,
    evaluations: new Map(
      evaluationValues.map(evaluation => [evaluation.planId, evaluation])
    ),
    diagnosisArtifacts: new Map(
      evaluationValues.flatMap((evaluation, index) => {
        const artifact = diagnosisArtifactValues[index];
        return artifact ? [[evaluation.planId, artifact] as const] : [];
      })
    ),
    adjustments: new Map(
      bundles.flatMap((bundle, index) => {
        const adjustment = adjustmentValues[index];
        return adjustment ? [[bundle.plan.id, adjustment] as const] : [];
      })
    ),
    adjustmentCheckpoints: new Map(
      bundles.flatMap((bundle, index) => {
        const checkpoint = adjustmentCheckpointValues[index];
        return checkpoint?.state.validationStatus === 'blocked'
          ? [[bundle.plan.id, checkpoint] as const]
          : [];
      })
    ),
    practiceCards,
  };
};
