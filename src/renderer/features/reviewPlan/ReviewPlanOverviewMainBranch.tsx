// 总览主分支的智能容器：集中管理正常复习入口、生命周期动作和全局弹层。
import * as React from 'react';
import type { ReinforcementCandidate } from 'renderer/application/domain/reviewPlan/ReinforcementCandidateService';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  PracticeAttempt,
  ReviewPlanGenerationJob,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import { deleteReviewPlan } from './ReviewPlanDeleteAction';
import {
  type ReviewPlanOverviewStartableQueueItem,
  createReviewPlanOverviewActionState,
} from './ReviewPlanOverviewActionState';
import type { OpenReviewPracticeSessionRequest } from './ReviewPlanOverviewLogic';
import { ReviewPlanOverviewOverlays } from './ReviewPlanOverviewOverlays';
import {
  selectReviewPlanReinforcementCardIds,
  startReviewPlanReinforcement,
} from './ReviewPlanReinforcementAction';
import type { ReviewPlanOverviewDisplayModel } from './model/reviewPlanDisplayModels';
import { buildReviewPlanOverviewViewState } from './model/reviewPlanOverviewViewState';
import type { ReviewActionReminderDialogProps } from './ui/overview/ReviewActionReminderDialog';
import { ReviewPlanOverview } from './ui/overview/ReviewPlanOverview';

type GenerationServiceFactory = Parameters<
  typeof import(
    './ReviewPlanGenerationActions'
  ).createReviewPlanGenerationActions
>[0]['createService'];

/** 调整恢复动作的最小端口，避免主分支依赖调整 hook 的内部状态。 */
export interface ReviewPlanOverviewMainRecoveryActions {
  onRestore?: () => Promise<unknown>;
  onRetry?: () => Promise<unknown>;
}

/** 总览正常态所需的已计算事实和持久化动作端口。 */
export interface ReviewPlanOverviewMainBranchProps {
  /** 计划 Facade。 */
  facade: ReviewPlanFacade;
  /** 已映射的总览展示模型。 */
  model: ReviewPlanOverviewDisplayModel;
  /** 当前计划快照。 */
  selected?: ReviewPlanVersionBundle;
  /** 当前计划是否允许开始复习。 */
  selectedPlanIsExecutable: boolean;
  /** 当前训练路径。 */
  selectedTrainingPath?: ReviewPlanTrainingPath;
  /** 正式复习草稿。 */
  formalDrafts: readonly PracticeAttempt[];
  /** 可执行的正式/阶段队列。 */
  startableCardIds: readonly string[];
  startableQueueItems: readonly ReviewPlanOverviewStartableQueueItem[];
  readyQueueItems: readonly ReviewPlanOverviewStartableQueueItem[];
  /** 最近的正式复习草稿。 */
  resumableAttempt?: PracticeAttempt;
  /** 活动会话是否可恢复。 */
  resumableSessionCanResume: boolean;
  /** 是否存在可恢复的正式或阶段练习。 */
  hasResumablePractice: boolean;
  /** 当前活动会话。 */
  resumableSession?: ReviewPracticeSession;
  /** 是否存在只剩提前卡的可恢复会话。 */
  hasResumableAheadSession: boolean;
  /** 关闭行动提醒。 */
  dismissReminder: () => void;
  /** 当前行动提醒事实。 */
  reminder?: Pick<
    ReviewActionReminderDialogProps,
    | 'kind'
    | 'readySegment'
    | 'resumablePracticeMode'
    | 'resumableSessionSegment'
    | 'trainingAction'
  >;
  /** 提醒中展示的预计时长。 */
  reminderEstimatedMinutes: number;
  /** 提醒中展示的可执行卡片。 */
  reminderReadyCardIds: readonly string[];
  /** 当前是否处于调整候选生成状态。 */
  adjusting: boolean;
  /** 更新总览 URL。 */
  setParams: (params: Readonly<Record<string, string>>) => void;
  /** 计划结构是否可执行。 */
  structureReady: boolean;
  /** 当前计划是否允许确认完成。 */
  completionAvailable: boolean;
  /** 正在执行的生成任务。 */
  activeGenerationJob?: ReviewPlanGenerationJob;
  /** 可重新生成的任务。 */
  regenerationJob?: ReviewPlanGenerationJob;
  /** 创建生成服务。 */
  createGenerationService: GenerationServiceFactory;
  /** 刷新真实快照。 */
  load: () => Promise<unknown>;
  /** 使生成任务旧快照失效。 */
  onBumpMutationVersion: () => void;
  /** 取消后替换任务快照。 */
  onReplaceJob?: (job: ReviewPlanGenerationJob) => void;
  /** 进入专注复习。 */
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
  /** 计划切换。 */
  onSelectPlan?: (planId: string) => void;
  /** 可删除计划目录。 */
  bundles: readonly ReviewPlanVersionBundle[];
  /** 诊断重试。 */
  onRetryEvaluation?: () => void;
  /** 待审批调整。 */
  selectedAdjustment?: ReviewPlanPendingPatchRecord;
  /** 是否存在可发起调整的输入。 */
  adjustmentInputAvailable: boolean;
  /** 调整失败恢复动作。 */
  recoveryActions?: ReviewPlanOverviewMainRecoveryActions;
  /** 统一执行调整恢复动作。 */
  runRecoveryAction: (action?: () => Promise<unknown>) => Promise<void>;
  /** 自主强化候选。 */
  reinforcementCandidates: ReinforcementCandidate[];
  /** 自主强化选卡弹框状态；由父容器提供给行动提醒门控。 */
  reinforcementSelectionOpen: boolean;
  /** 更新自主强化选卡弹框状态。 */
  onReinforcementSelectionOpenChange: (open: boolean) => void;
}

/**
 * 正常总览的唯一智能分支；页面和弹层均从这里拿同一组动作，避免入口漂移。
 */
export const ReviewPlanOverviewMainBranch = ({
  facade,
  model,
  selected,
  selectedPlanIsExecutable,
  selectedTrainingPath,
  formalDrafts,
  startableCardIds,
  startableQueueItems,
  readyQueueItems,
  resumableAttempt,
  resumableSessionCanResume,
  hasResumablePractice,
  resumableSession,
  hasResumableAheadSession,
  dismissReminder,
  reminder,
  reminderEstimatedMinutes,
  reminderReadyCardIds,
  adjusting,
  setParams,
  structureReady,
  completionAvailable,
  activeGenerationJob,
  regenerationJob,
  createGenerationService,
  load,
  onBumpMutationVersion,
  onReplaceJob,
  onOpenPractice,
  onSelectPlan,
  bundles,
  onRetryEvaluation,
  selectedAdjustment,
  adjustmentInputAvailable,
  recoveryActions,
  runRecoveryAction,
  reinforcementCandidates,
  reinforcementSelectionOpen,
  onReinforcementSelectionOpenChange,
}: ReviewPlanOverviewMainBranchProps) => {
  const [selectedReinforcementCardIds, setSelectedReinforcementCardIds] =
    React.useState<string[]>([]);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deletingPlan, setDeletingPlan] = React.useState(false);
  const [deletePlanError, setDeletePlanError] = React.useState<string>();
  const [cancellingGenerationJobId, setCancellingGenerationJobId] =
    React.useState<string>();

  const {
    resumeReview,
    startConsolidationRound,
    startReview,
    lifecycleActions,
    generationActions,
  } = createReviewPlanOverviewActionState({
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
    nextAction: model.nextAction.action,
    structureReady,
    completionAvailable,
    resumableSessionCanResume,
    resumableSession,
    trainingStage: selectedTrainingPath?.stage,
    activeGenerationJob,
    regenerationJob,
    cancellingJobId: cancellingGenerationJobId,
    createGenerationService,
    load,
    onBumpMutationVersion,
    onReplaceJob,
    setCancellingJobId: setCancellingGenerationJobId,
  });
  const viewState = buildReviewPlanOverviewViewState({
    hasResumableAheadSession,
    hasResumableAttempt: Boolean(resumableAttempt),
    hasResumableSession: resumableSessionCanResume,
    model,
  });
  const onDeletePlan =
    selected && selected.plan.status !== 'generating'
      ? () => {
          setDeletePlanError(undefined);
          setDeleteDialogOpen(true);
        }
      : undefined;

  return (
    <>
      <ReviewPlanOverview
        model={model}
        onArchivePlan={lifecycleActions?.onArchivePlan}
        onCompletePlan={lifecycleActions?.onCompletePlan}
        onDeletePlan={onDeletePlan}
        onOpenAdjustment={
          selected && (selectedAdjustment || adjustmentInputAvailable)
            ? async () => {
                if (selectedAdjustment) {
                  setParams({ planId: selected.plan.id, mode: 'adjustment' });
                  return;
                }
                await runRecoveryAction(recoveryActions?.onRetry);
              }
            : undefined
        }
        onOpenCard={cardId =>
          setParams({ planId: model.plan.id, mode: 'detail', cardId })
        }
        onPausePlan={lifecycleActions?.onPausePlan}
        onRegeneratePlan={generationActions.onRegeneratePlan}
        onRestorePlan={lifecycleActions?.onRestorePlan}
        onResumePlan={lifecycleActions?.onResumePlan}
        onResumeReview={hasResumablePractice ? resumeReview : undefined}
        onRestartReview={
          hasResumablePractice && resumableSession?.practiceMode !== 'exam'
            ? startReview
            : undefined
        }
        onRetryEvaluation={onRetryEvaluation}
        onSelectPlan={planId => {
          if (onSelectPlan) onSelectPlan(planId);
          else setParams({ planId });
        }}
        onStartReinforcement={() => {
          if (!selected) return;
          if (
            selectedTrainingPath?.stage === 'completed' ||
            model.nextAction.action === 'consolidation'
          ) {
            startConsolidationRound();
            return;
          }
          setSelectedReinforcementCardIds(
            selectReviewPlanReinforcementCardIds(reinforcementCandidates)
          );
          onReinforcementSelectionOpenChange(true);
        }}
        onStartReview={startReview}
        viewState={viewState}
      />
      <ReviewPlanOverviewOverlays
        activeGenerationJob={activeGenerationJob}
        adjusting={adjusting}
        deleteDialogProps={{
          errorMessage: deletePlanError,
          isDeleting: deletingPlan,
          isOpen: deleteDialogOpen,
          onCancel: () => {
            setDeletePlanError(undefined);
            setDeleteDialogOpen(false);
          },
          onConfirm: async () => {
            if (!selected || deletingPlan) return;
            setDeletingPlan(true);
            setDeletePlanError(undefined);
            try {
              await deleteReviewPlan({
                bundles,
                close: () => setDeleteDialogOpen(false),
                facade,
                onReload: load,
                onSelectPlan: onSelectPlan
                  ? planId => onSelectPlan(planId)
                  : undefined,
                planId: selected.plan.id,
                setError: setDeletePlanError,
                setParams,
              });
            } finally {
              setDeletingPlan(false);
            }
          },
          planTitle: model.plan.title,
        }}
        isCancellingGeneration={
          cancellingGenerationJobId === activeGenerationJob?.id
        }
        onCancelGeneration={generationActions.onCancelGeneration}
        onCloseReinforcementSelection={() =>
          onReinforcementSelectionOpenChange(false)
        }
        onConfirmReinforcement={() => {
          if (!selected) return;
          startReviewPlanReinforcement({
            close: () => onReinforcementSelectionOpenChange(false),
            onOpenPractice,
            planId: model.plan.id,
            planVersionId: selected.version.id,
            selectedCardIds: selectedReinforcementCardIds,
            setParams,
          });
        }}
        onReinforcementSelectionChange={(cardId, cardSelected) =>
          setSelectedReinforcementCardIds(current =>
            cardSelected
              ? [...current, cardId]
              : current.filter(value => value !== cardId)
          )
        }
        reminderProps={{
          estimatedMinutes: reminderEstimatedMinutes,
          isOpen: Boolean(reminder),
          kind: reminder?.kind ?? 'ready',
          onDismiss: dismissReminder,
          onRestart: () => {
            void startReview();
          },
          onResume: resumeReview,
          onStart: () => {
            void startReview();
          },
          readyCount: reminderReadyCardIds.length,
          readySegment: reminder?.readySegment,
          resumablePracticeMode: reminder?.resumablePracticeMode,
          resumableSessionSegment: reminder?.resumableSessionSegment,
          trainingAction: reminder?.trainingAction,
        }}
        reinforcementCandidates={reinforcementCandidates}
        reinforcementSelectionOpen={reinforcementSelectionOpen}
        selectedReinforcementCardIds={selectedReinforcementCardIds}
      />
    </>
  );
};
