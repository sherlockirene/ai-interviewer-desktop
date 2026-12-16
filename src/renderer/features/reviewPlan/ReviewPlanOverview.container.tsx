// 复习计划总览和既有练习业务的真实数据容器。
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { buildReinforcementCandidates } from 'renderer/application/domain/reviewPlan/ReinforcementCandidateService';
import { aggregateReviewPlanProgress } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import { calculateReviewPlanCompleteness } from 'shared/review-plan/types';
import { ReviewPlanOverviewAdjustmentBranch } from './ReviewPlanOverviewAdjustmentBranch';
import type { OpenReviewPracticeSessionRequest } from './ReviewPlanOverviewLogic';
import { ReviewPlanOverviewMainBranch } from './ReviewPlanOverviewMainBranch';
import { ReviewPlanOverviewPracticeBranch } from './ReviewPlanOverviewPracticeBranch';
import { selectReviewPlanOverviewPracticeRouteState } from './ReviewPlanOverviewPracticeRouteState';
import { selectReviewPlanOverviewSelectionState } from './ReviewPlanOverviewSelectionState';
import { ReviewPlanOverviewWorkspaceStateBranch } from './ReviewPlanOverviewWorkspaceStateBranch';
import { useReviewPlanAdjustmentController } from './hooks/useReviewPlanAdjustmentController';
import { useReviewPlanAutomaticDiagnosis } from './hooks/useReviewPlanAutomaticDiagnosis';
import { useReviewPlanDiagnosisController } from './hooks/useReviewPlanDiagnosisController';
import { useReviewPlanManualDiagnosis } from './hooks/useReviewPlanManualDiagnosis';
import {
  mapReviewPlanAdjustmentCheckpointToDisplay,
  mapReviewPlanAdjustmentToDisplay,
} from './model/reviewPlanAdjustmentDisplayMapper';
import { resolveReviewPlanCompletenessMode } from './model/reviewPlanCompletenessMode';
import { useReviewPlanOverviewAdjustmentState } from './useReviewPlanOverviewAdjustmentState';
import { useReviewPlanOverviewDataState } from './useReviewPlanOverviewDataState';
import { useReviewPlanOverviewPracticeState } from './useReviewPlanOverviewPracticeState';
export {
  advanceInlineReviewPracticeQueue,
  buildInlineReviewQueueItems,
  buildReviewPracticeResumeRequest,
  canResumeReviewPlanSession,
  canStartReviewPlanConsolidation,
  canUseResumableReviewPlanSession,
  findLatestGenerationJob,
  selectResumableDraftReviewQueueItems,
  selectStartableReviewQueueItems,
} from './ReviewPlanOverviewLogic';
export type {
  OpenReviewPracticeSessionRequest,
  ReviewPlanPageLoadResult,
} from './ReviewPlanOverviewLogic';
import { selectReviewPlanOverviewModelState } from './ReviewPlanOverviewModelState';
import { ReviewPlanPageShell } from './ui/pageShell/ReviewPlanPageShell';

/** 计划总览容器参数。 */
export interface ReviewPlanOverviewContainerProps {
  /** 工作区明确路径提供的计划标识。 */
  selectedPlanId?: string;
  /** 嵌入工作区时不再重复渲染整页外壳。 */
  embedded?: boolean;
  /** 工作区侧栏和总览内部切换计划时更新明确路径。 */
  onSelectPlan?: (planId: string) => void;
  /** 开始或继续时先持久化会话，再进入独立专注页。 */
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
}

/** 嵌入工作区时只渲染内容，旧入口仍可保留独立页面壳。 */
const ReviewPlanOverviewFrame = (
  /** 外壳模式和总览内容。 */ {
    embedded,
    children,
  }: {
    /** 是否由工作区提供页面壳。 */
    embedded: boolean;
    /** 当前总览或既有练习内容。 */
    children: React.ReactNode;
  }
) =>
  embedded ? (
    <>{children}</>
  ) : (
    <ReviewPlanPageShell>{children}</ReviewPlanPageShell>
  );

export function ReviewPlanOverviewContainer({
  selectedPlanId,
  embedded = false,
  onSelectPlan,
  onOpenPractice,
}: ReviewPlanOverviewContainerProps = {}) {
  const runtime = React.useMemo(() => getReviewPlanRuntime(), []);
  const facade = runtime.facade;
  const diagnosisController = useReviewPlanDiagnosisController(facade);
  const adjustmentController = useReviewPlanAdjustmentController(facade);
  const [params, setParams] = useSearchParams();
  const [reinforcementSelectionOpen, setReinforcementSelectionOpen] =
    React.useState(false);
  const selectedId = selectedPlanId ?? params.get('planId');
  const selectedJobId = params.get('jobId');
  const mode = params.get('mode');
  const practiceCardId = params.get('cardId');
  const practiceMode =
    params.get('practiceMode') === 'reinforcement'
      ? 'reinforcement'
      : params.get('practiceMode') === 'consolidation'
        ? 'consolidation'
        : params.get('practiceMode') === 'exam'
          ? 'exam'
          : 'scheduled';
  const parsedPracticeSessionStartedAt = Number(params.get('sessionStartedAt'));
  const practiceSessionStartedAt =
    Number.isFinite(parsedPracticeSessionStartedAt) &&
    parsedPracticeSessionStartedAt > 0
      ? parsedPracticeSessionStartedAt
      : undefined;
  const {
    bundles,
    jobs,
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
    setJobs,
  } = useReviewPlanOverviewDataState({
    adjustmentController,
    diagnosisController,
    facade,
    mode,
    resumePendingGenerationJobs: runtime.resumePendingGenerationJobs,
  });
  const {
    selected,
    selectedEvaluation,
    selectedTrainingPath,
    selectedAdjustment,
    selectedAdjustmentCheckpoint,
    selectedJob,
    activeGenerationJob,
    blockingGenerationJob,
    regenerationJob,
  } = selectReviewPlanOverviewSelectionState({
    bundles,
    jobs,
    evaluations,
    adjustments,
    adjustmentCheckpoints,
    progress,
    selectedPlanId: selectedId ?? undefined,
    selectedJobId: selectedJobId ?? undefined,
  });
  useReviewPlanAutomaticDiagnosis({
    selected,
    selectedEvaluation,
    diagnosisController,
    attempts: progress.attempts,
    reviewsByAttemptId: progress.reviewsByAttemptId,
    cardsById: Object.fromEntries(practiceCards),
    memoryStates: progress.memoryStates,
    reviewLogs: progress.reviewLogs,
    queue,
    practiceCards,
    setEvaluations,
    setDiagnosisArtifacts,
  });
  const retryEvaluation = useReviewPlanManualDiagnosis({
    selected,
    selectedEvaluation,
    diagnosisController,
    attempts: progress.attempts,
    reviewsByAttemptId: progress.reviewsByAttemptId,
    cardsById: Object.fromEntries(practiceCards),
    memoryStates: progress.memoryStates,
    reviewLogs: progress.reviewLogs,
    queue,
    setEvaluations,
    setDiagnosisArtifacts,
  });
  React.useEffect(() => {
    const active = Boolean(activeGenerationJob);
    if (!active) return;
    const timer = window.setInterval(() => {
      void loadSafely();
    }, 750);
    return () => window.clearInterval(timer);
  }, [activeGenerationJob, loadSafely]);
  const artifactId = selected?.version.proposalArtifactId;
  const selectedCardKey =
    selected?.cards.map(card => card.cardId).join(',') ?? '';
  React.useEffect(() => {
    let active = true;
    (async () => {
      if (!selected) return;
      const artifact = artifactId ? await facade.getArtifact(artifactId) : null;
      const payload = artifact?.payload as
        | { cardAssignments?: Array<{ evidenceId?: string }> }
        | undefined;
      const expectedEvidenceIds =
        payload?.cardAssignments?.flatMap(item =>
          typeof item.evidenceId === 'string' ? [item.evidenceId] : []
        ) ?? [];
      if (active)
        setCompleteness(
          calculateReviewPlanCompleteness(
            artifact?.payload,
            expectedEvidenceIds,
            { mode: resolveReviewPlanCompletenessMode(selected) }
          )
        );
    })();
    return () => {
      active = false;
    };
  }, [artifactId, facade, selected, selectedCardKey]);
  const selectedPlanIsExecutable = Boolean(
    selected?.plan.status === 'active' &&
      completeness.level !== 'blocked' &&
      !completeness.hasCriticalMissing
  );
  const selectedDiagnosisArtifact = selected
    ? diagnosisArtifacts.get(selected.plan.id)
    : undefined;
  const {
    formalDrafts,
    resumableAttempt,
    resumableSession,
    resumableSessionCanResume,
    hasResumablePractice,
    hasResumableAheadSession,
    readyQueueItems,
    readyCardIds,
    startableQueueItems,
    startableCardIds,
    reminderReadyCardIds,
    reminderEstimatedMinutes,
    reminder,
    dismissReminder,
  } = useReviewPlanOverviewPracticeState({
    activePracticeSessions,
    hasActiveGenerationJob: Boolean(activeGenerationJob),
    mode,
    progress,
    queue,
    reinforcementSelectionOpen,
    selected,
    selectedPlanIsExecutable,
    selectedTrainingPath,
  });
  const { adjusting, adjustmentInput, recoveryActions, runRecoveryAction } =
    useReviewPlanOverviewAdjustmentState({
      adjustmentController,
      selected,
      selectedEvaluation,
      selectedDiagnosisArtifact,
      setAdjustments,
      setAdjustmentCheckpoints,
      loadSafely,
      setParams,
    });

  if (loadError)
    return (
      <ReviewPlanOverviewFrame embedded={embedded}>
        <ReviewPlanOverviewWorkspaceStateBranch
          error={loadError}
          onReload={() => void loadSafely(true)}
          state="error"
        />
      </ReviewPlanOverviewFrame>
    );
  if (loading)
    return (
      <ReviewPlanOverviewFrame embedded={embedded}>
        <ReviewPlanOverviewWorkspaceStateBranch state="loading" />
      </ReviewPlanOverviewFrame>
    );
  if (!selected && !selectedJob)
    return (
      <ReviewPlanOverviewFrame embedded={embedded}>
        <ReviewPlanOverviewWorkspaceStateBranch state="empty" />
      </ReviewPlanOverviewFrame>
    );
  const selectedPlanProgress = selected
    ? aggregateReviewPlanProgress({
        bundle: selected,
        queue,
        attempts: progress.attempts,
        reviewsByAttemptId: progress.reviewsByAttemptId,
        memoryStates: progress.memoryStates,
        reviewLogs: progress.reviewLogs,
      })
    : undefined;
  const practiceRoute = selectReviewPlanOverviewPracticeRouteState({
    mode,
    practiceCardId,
    practiceMode,
    queue,
    queueCardsParam: params.get('queueCards') ?? undefined,
    queueIndexParam: params.get('queueIndex'),
    readyCardIds,
    resumableAttemptCardId: resumableAttempt?.cardId,
    resumableSession,
    resumableSessionCanResume,
    selected,
    selectedPlanIsExecutable,
    selectedPlanProgress,
    selectedTrainingPath,
  });
  if (
    practiceCardId &&
    selected &&
    ((mode === 'practice' && practiceRoute.canOpenPractice) ||
      practiceRoute.isDetail)
  ) {
    return (
      <ReviewPlanOverviewFrame embedded={embedded}>
        <ReviewPlanOverviewPracticeBranch
          facade={facade}
          loadSafely={loadSafely}
          onFreshAttempt={setFreshAttemptId}
          practiceCardId={practiceCardId}
          practiceMode={practiceMode}
          practiceSessionStartedAt={practiceSessionStartedAt}
          queueItems={queue?.items ?? []}
          route={practiceRoute}
          selected={selected}
          setParams={nextParams => setParams(nextParams)}
        />
      </ReviewPlanOverviewFrame>
    );
  }
  const availablePlans = bundles.map(bundle => ({
    id: bundle.plan.id,
    title: bundle.version.title,
    status: bundle.plan.status,
    statusLabel:
      bundle.plan.status === 'active'
        ? reviewPlanModelText('workspace.status.active', '进行中')
        : bundle.plan.status === 'paused'
          ? reviewPlanModelText('workspace.status.paused', '已暂停')
          : bundle.plan.status === 'completed'
            ? reviewPlanModelText('workspace.status.completed', '已完成')
            : bundle.plan.status === 'archived'
              ? reviewPlanModelText('workspace.status.archived', '已归档')
              : reviewPlanModelText('workspace.status.viewable', '可查看'),
  }));
  const direction = selectedJob?.directionProposalId
    ? directions.get(selectedJob.directionProposalId)
    : undefined;
  const model = selectReviewPlanOverviewModelState({
    availablePlans,
    blockingGenerationJob,
    bundles,
    cardTitles,
    completeness,
    diagnosisArtifacts,
    direction,
    evaluations,
    freshAttemptId,
    generationProposals,
    progress,
    queue,
    selected,
    selectedAdjustment,
    selectedJob,
    selectedTrainingPath,
  });
  if (!model) return null;
  if (
    mode === 'adjustment' &&
    selected &&
    (selectedAdjustment || selectedAdjustmentCheckpoint)
  ) {
    const existingAdjustment = selectedAdjustment;
    const adjustmentModel = selectedAdjustment
      ? mapReviewPlanAdjustmentToDisplay(selectedAdjustment, selected)
      : selectedAdjustmentCheckpoint
        ? mapReviewPlanAdjustmentCheckpointToDisplay(
            selectedAdjustmentCheckpoint.state,
            selected,
            selectedAdjustmentCheckpoint.updatedAt
          )
        : null;
    if (!adjustmentModel) return null;
    const back = () => setParams({ planId: selected.plan.id });
    return (
      <ReviewPlanOverviewFrame embedded={embedded}>
        <ReviewPlanOverviewAdjustmentBranch
          adjusting={adjusting}
          adjustmentController={adjustmentController}
          existingAdjustment={existingAdjustment}
          loadSafely={loadSafely}
          model={adjustmentModel}
          onBackToPlan={back}
          recoveryActions={recoveryActions}
          runRecoveryAction={runRecoveryAction}
          selectedPlanId={selected.plan.id}
          setAdjustments={setAdjustments}
        />
      </ReviewPlanOverviewFrame>
    );
  }
  const reinforcementCandidates = selected
    ? buildReinforcementCandidates({
        bundle: selected,
        cardTitles,
        attempts: progress.attempts,
        reviewsByAttemptId: progress.reviewsByAttemptId,
      })
    : [];
  return (
    <ReviewPlanOverviewFrame embedded={embedded}>
      <ReviewPlanOverviewMainBranch
        activeGenerationJob={activeGenerationJob}
        adjustmentInputAvailable={Boolean(adjustmentInput)}
        adjusting={adjusting}
        bundles={bundles}
        completionAvailable={Boolean(model.plan.completionAvailable)}
        createGenerationService={() => getReviewPlanRuntime().createService()}
        dismissReminder={dismissReminder}
        facade={facade}
        formalDrafts={formalDrafts}
        hasResumableAheadSession={hasResumableAheadSession}
        hasResumablePractice={hasResumablePractice}
        load={loadSafely}
        model={model}
        onBumpMutationVersion={() => {
          generationMutationVersionRef.current += 1;
        }}
        onOpenPractice={onOpenPractice}
        onReplaceJob={cancelled => {
          setJobs(current =>
            current.map(job => (job.id === cancelled.id ? cancelled : job))
          );
        }}
        onRetryEvaluation={retryEvaluation}
        onSelectPlan={onSelectPlan}
        readyQueueItems={readyQueueItems}
        recoveryActions={recoveryActions}
        regenerationJob={regenerationJob}
        reminder={reminder}
        reminderEstimatedMinutes={reminderEstimatedMinutes}
        reminderReadyCardIds={reminderReadyCardIds}
        reinforcementCandidates={reinforcementCandidates}
        reinforcementSelectionOpen={reinforcementSelectionOpen}
        onReinforcementSelectionOpenChange={setReinforcementSelectionOpen}
        resumableAttempt={resumableAttempt}
        resumableSession={resumableSession}
        resumableSessionCanResume={resumableSessionCanResume}
        selected={selected}
        selectedAdjustment={selectedAdjustment}
        selectedPlanIsExecutable={selectedPlanIsExecutable}
        selectedTrainingPath={selectedTrainingPath}
        setParams={nextParams => setParams(nextParams)}
        startableCardIds={startableCardIds}
        startableQueueItems={startableQueueItems}
        structureReady={
          completeness.level !== 'blocked' && !completeness.hasCriticalMissing
        }
        runRecoveryAction={runRecoveryAction}
      />
    </ReviewPlanOverviewFrame>
  );
}
import { reviewPlanModelText } from './model/reviewPlanModelText';
