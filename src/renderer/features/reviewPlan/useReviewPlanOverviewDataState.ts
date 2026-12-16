import * as React from 'react';
import type { ReviewPlanProgressFacts } from 'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  DailyQueueSnapshot,
  ReviewPlanCompleteness,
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
import { calculateReviewPlanCompleteness } from 'shared/review-plan/types';
import {
  type ReviewPlanOverviewDataLoaderDependencies,
  loadReviewPlanOverviewData,
} from './ReviewPlanOverviewDataLoader';
import type { ReviewPlanPageLoadResult } from './ReviewPlanOverviewLogic';
import type { ReviewPlanDiagnosisArtifactView } from './hooks/useReviewPlanDiagnosisController';
import {
  type ReviewPlanWorkspaceLoadError,
  toReviewPlanWorkspaceLoadError,
} from './hooks/useReviewPlanWorkspaceLoad';

const EMPTY_PROGRESS: ReviewPlanProgressFacts = {
  attempts: [],
  reviewsByAttemptId: {},
  memoryStates: [],
  reviewLogs: [],
  examResultsByPlanId: {},
};

interface UseReviewPlanOverviewDataStateInput {
  facade: ReviewPlanFacade;
  resumePendingGenerationJobs?: ReviewPlanOverviewDataLoaderDependencies['resumePendingGenerationJobs'];
  diagnosisController: ReviewPlanOverviewDataLoaderDependencies['diagnosisController'];
  adjustmentController: ReviewPlanOverviewDataLoaderDependencies['adjustmentController'];
  mode: string | null;
}

/** 管理总览事实快照、首次恢复和后续排期刷新。 */
export const useReviewPlanOverviewDataState = ({
  facade,
  resumePendingGenerationJobs,
  diagnosisController,
  adjustmentController,
  mode,
}: UseReviewPlanOverviewDataStateInput) => {
  const [bundles, setBundles] = React.useState<ReviewPlanVersionBundle[]>([]);
  const [jobs, setJobs] = React.useState<ReviewPlanGenerationJob[]>([]);
  const [directions, setDirections] = React.useState(
    () => new Map<string, StudyDirectionProposal>()
  );
  const [generationProposals, setGenerationProposals] = React.useState(
    () => new Map<string, ReviewPlanProposal>()
  );
  const [queue, setQueue] = React.useState<DailyQueueSnapshot>();
  const [cardTitles, setCardTitles] = React.useState<
    Readonly<Record<string, string>>
  >({});
  const [progress, setProgress] =
    React.useState<ReviewPlanProgressFacts>(EMPTY_PROGRESS);
  const [activePracticeSessions, setActivePracticeSessions] = React.useState(
    () => new Map<string, ReviewPracticeSession>()
  );
  const [evaluations, setEvaluations] = React.useState(
    () => new Map<string, ReviewPlanEvaluation>()
  );
  const [diagnosisArtifacts, setDiagnosisArtifacts] = React.useState(
    () => new Map<string, ReviewPlanDiagnosisArtifactView>()
  );
  const [adjustments, setAdjustments] = React.useState(
    () => new Map<string, ReviewPlanPendingPatchRecord>()
  );
  const [adjustmentCheckpoints, setAdjustmentCheckpoints] = React.useState(
    () => new Map<string, ReviewPlanGraphCheckpoint>()
  );
  const [practiceCards, setPracticeCards] = React.useState(
    () => new Map<string, ReviewPracticeCard>()
  );
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] =
    React.useState<ReviewPlanWorkspaceLoadError>();
  const [freshAttemptId, setFreshAttemptId] = React.useState<string>();
  const [completeness, setCompleteness] =
    React.useState<ReviewPlanCompleteness>(() =>
      calculateReviewPlanCompleteness({}, [])
    );
  /** 生成取消/重试是可交错的异步操作；旧轮次加载不得覆盖新状态。 */
  const generationMutationVersionRef = React.useRef(0);

  const load = React.useCallback(
    async (
      /** 是否显示首次恢复态。 */ showLoading = false
    ): Promise<ReviewPlanPageLoadResult> => {
      const mutationVersion = generationMutationVersionRef.current;
      if (showLoading) setLoading(true);
      const data = await loadReviewPlanOverviewData({
        facade,
        resumePendingGenerationJobs,
        diagnosisController,
        adjustmentController,
        now: () => Date.now(),
      });
      if (mutationVersion !== generationMutationVersionRef.current) {
        return {
          queue: data.queue,
          progress: data.progress,
          activePracticeSessionsByPlanId: data.activePracticeSessions,
        };
      }
      setBundles(data.bundles);
      setQueue(data.queue);
      setCardTitles(data.cardTitles);
      setProgress(data.progress);
      setActivePracticeSessions(data.activePracticeSessions);
      setEvaluations(data.evaluations);
      setPracticeCards(data.practiceCards);
      setDiagnosisArtifacts(data.diagnosisArtifacts);
      setAdjustments(data.adjustments);
      setAdjustmentCheckpoints(data.adjustmentCheckpoints);
      setJobs(data.jobs);
      setDirections(data.directions);
      setGenerationProposals(data.generationProposals);
      setLoading(false);
      return {
        queue: data.queue,
        progress: data.progress,
        activePracticeSessionsByPlanId: data.activePracticeSessions,
      };
    },
    [
      adjustmentController,
      diagnosisController,
      facade,
      resumePendingGenerationJobs,
    ]
  );

  const loadSafely = React.useCallback(
    async (
      /** 是否显示首次恢复态。 */ showLoading = false
    ): Promise<ReviewPlanPageLoadResult | undefined> => {
      setLoadError(undefined);
      try {
        const result = await load(showLoading);
        setLoadError(undefined);
        return result;
      } catch (error) {
        setLoading(false);
        setLoadError(toReviewPlanWorkspaceLoadError(error));
        return undefined;
      }
    },
    [load]
  );

  React.useEffect(() => {
    void loadSafely(true);
  }, [loadSafely]);

  React.useEffect(() => {
    if (mode === 'practice') return;
    const now = Date.now();
    const nextAvailableAt = (queue?.items ?? [])
      .flatMap(item =>
        item.availability === 'later' &&
        typeof item.availableAt === 'number' &&
        item.availableAt > now
          ? [item.availableAt]
          : []
      )
      .sort((left, right) => left - right)[0];
    if (typeof nextAvailableAt !== 'number') return;
    const timer = window.setTimeout(() => {
      void loadSafely();
    }, nextAvailableAt - now);
    return () => window.clearTimeout(timer);
  }, [loadSafely, mode, queue]);

  return {
    bundles,
    setBundles,
    jobs,
    setJobs,
    directions,
    generationProposals,
    queue,
    cardTitles,
    progress,
    activePracticeSessions,
    evaluations,
    setEvaluations,
    diagnosisArtifacts,
    setDiagnosisArtifacts,
    adjustments,
    setAdjustments,
    adjustmentCheckpoints,
    setAdjustmentCheckpoints,
    practiceCards,
    loading,
    loadError,
    freshAttemptId,
    setFreshAttemptId,
    completeness,
    setCompleteness,
    generationMutationVersionRef,
    loadSafely,
  };
};
