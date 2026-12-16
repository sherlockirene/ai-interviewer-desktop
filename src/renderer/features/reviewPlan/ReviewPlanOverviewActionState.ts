import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  DailyQueueItem,
  PracticeAttempt,
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import { startReviewPlanConsolidation } from './ReviewPlanConsolidationAction';
import {
  type ReviewPlanGenerationActions,
  createReviewPlanGenerationActions,
} from './ReviewPlanGenerationActions';
import {
  type ReviewPlanLifecycleActions,
  createReviewPlanLifecycleActions,
} from './ReviewPlanLifecycleActions';
import type { OpenReviewPracticeSessionRequest } from './ReviewPlanOverviewLogic';
import { createReviewPlanResumeAction } from './ReviewPlanResumeAction';
import { createReviewPlanStartAction } from './ReviewPlanStartAction';

export type ReviewPlanOverviewStartableQueueItem = Pick<
  DailyQueueItem,
  'id' | 'cardId' | 'practiceMode' | 'reasonCodes' | 'recommendation'
>;

interface CreateReviewPlanOverviewActionStateInput {
  facade: ReviewPlanFacade;
  formalDrafts: readonly PracticeAttempt[];
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
  selected?: ReviewPlanVersionBundle;
  selectedPlanIsExecutable: boolean;
  selectedTrainingPath?: ReviewPlanTrainingPath;
  startableCardIds: readonly string[];
  startableQueueItems: readonly ReviewPlanOverviewStartableQueueItem[];
  readyQueueItems: readonly ReviewPlanOverviewStartableQueueItem[];
  resumableAttempt?: PracticeAttempt;
  dismissReminder: () => void;
  setParams: (params: Readonly<Record<string, string>>) => void;
  nextAction?: string;
  structureReady: boolean;
  completionAvailable: boolean;
  resumableSessionCanResume: boolean;
  resumableSession?: ReviewPracticeSession;
  trainingStage?: ReviewPlanTrainingPath['stage'];
  activeGenerationJob?: ReviewPlanGenerationJob;
  regenerationJob?: ReviewPlanGenerationJob;
  cancellingJobId?: string;
  createGenerationService: Parameters<
    typeof createReviewPlanGenerationActions
  >[0]['createService'];
  load: () => Promise<unknown>;
  onBumpMutationVersion: () => void;
  onReplaceJob?: (job: ReviewPlanGenerationJob) => void;
  setCancellingJobId?: (jobId: string | undefined) => void;
}

/** 集中组装总览的正式复习、巩固、生命周期和生成动作。 */
export const createReviewPlanOverviewActionState = ({
  facade,
  formalDrafts,
  onOpenPractice,
  selected,
  selectedPlanIsExecutable,
  selectedTrainingPath,
  startableCardIds,
  startableQueueItems,
  readyQueueItems,
  resumableAttempt,
  dismissReminder,
  setParams,
  nextAction,
  structureReady,
  completionAvailable,
  resumableSessionCanResume,
  resumableSession,
  trainingStage,
  activeGenerationJob,
  regenerationJob,
  cancellingJobId,
  createGenerationService,
  load,
  onBumpMutationVersion,
  onReplaceJob,
  setCancellingJobId,
}: CreateReviewPlanOverviewActionStateInput): {
  resumeReview: () => void;
  startConsolidationRound: () => void;
  startReview: () => Promise<void>;
  lifecycleActions?: ReviewPlanLifecycleActions;
  generationActions: ReviewPlanGenerationActions;
} => {
  const resumeReview = selected
    ? createReviewPlanResumeAction({
        completenessReady: structureReady,
        dismissReminder,
        onOpenPractice,
        planIsExecutable: selectedPlanIsExecutable,
        readyQueueItems,
        resumableAttempt,
        resumableSessionCanResume,
        resumableSession,
        selectedPlanId: selected.plan.id,
        selectedPlanVersionId: selected.version.id,
        setParams,
      })
    : () => undefined;

  const startConsolidationRound = () => {
    if (!selected) return;
    startReviewPlanConsolidation({
      cardIds: selected.cards.map(card => card.cardId),
      dismissReminder,
      nextAction,
      onOpenPractice,
      planId: selected.plan.id,
      planStatus: selected.plan.status,
      planVersionId: selected.version.id,
      resumableConsolidation:
        resumableSessionCanResume &&
        resumableSession?.practiceMode === 'consolidation',
      resumeReview,
      setParams,
      structureReady,
      trainingStage,
    });
  };

  const startReview = selected
    ? createReviewPlanStartAction({
        dismissReminder,
        facade,
        formalDrafts,
        onOpenPractice,
        selectedBundle: selected,
        selectedPlanIsExecutable,
        selectedTrainingPath,
        setParams,
        startableCardIds,
        startableQueueItems,
      })
    : async () => undefined;

  const lifecycleActions = selected
    ? createReviewPlanLifecycleActions({
        completionAvailable,
        facade,
        onReload: load,
        planId: selected.plan.id,
        planStatus: selected.plan.status,
      })
    : undefined;

  const generationActions = createReviewPlanGenerationActions({
    activeGenerationJob,
    cancellingJobId,
    createService: createGenerationService,
    load,
    onBumpMutationVersion,
    onReplaceJob,
    regenerationJob,
    setCancellingJobId,
    setParams: params => setParams(params),
  });

  return {
    generationActions,
    lifecycleActions,
    resumeReview,
    startConsolidationRound,
    startReview,
  };
};
