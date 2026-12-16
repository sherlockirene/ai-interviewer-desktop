import {
  getActionableQueueCardIds,
  getActionableQueueItems,
} from 'renderer/application/domain/reviewPlan/ReviewPlanPageQueueService';
import type { ReviewPlanProgressFacts } from 'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type {
  DailyQueueSnapshot,
  ReviewPlanVersionBundle,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
// 总览复习入口所需的队列、可恢复会话和行动提醒状态。
import { selectStartableReviewQueueItems } from './ReviewPlanOverviewLogic';
import {
  canResumeReviewPlanSession,
  canUseResumableReviewPlanSession,
} from './ReviewPlanOverviewLogic';
import { useReviewActionReminder } from './hooks/useReviewActionReminder';
import type { ReviewEntrySegment } from './model/reviewActionDescriptor';

/** 总览复习状态选择参数。 */
export interface UseReviewPlanOverviewPracticeStateInput {
  /** 当前选中的计划版本。 */
  selected?: ReviewPlanVersionBundle;
  /** 当前训练路径评估结果。 */
  selectedTrainingPath?: ReviewPlanTrainingPath;
  /** 当前计划的练习持久化事实。 */
  progress: ReviewPlanProgressFacts;
  /** 当前自然日队列。 */
  queue?: DailyQueueSnapshot;
  /** 当前计划的活动会话。 */
  activePracticeSessions: ReadonlyMap<string, ReviewPracticeSession>;
  /** 当前计划是否允许打开复习。 */
  selectedPlanIsExecutable: boolean;
  /** 当前 URL 模式。 */
  mode?: string | null;
  /** 是否有全局生成任务遮罩。 */
  hasActiveGenerationJob: boolean;
  /** 是否有强化选卡弹框遮罩。 */
  reinforcementSelectionOpen: boolean;
}

/** 集中计算总览中所有可复习入口依赖的状态。 */
export const useReviewPlanOverviewPracticeState = ({
  selected,
  selectedTrainingPath,
  progress,
  queue,
  activePracticeSessions,
  selectedPlanIsExecutable,
  mode,
  hasActiveGenerationJob,
  reinforcementSelectionOpen,
}: UseReviewPlanOverviewPracticeStateInput) => {
  const selectedPlanDrafts = progress.attempts
    .filter(
      attempt =>
        attempt.planId === selected?.plan.id && attempt.status === 'draft'
    )
    .sort((left, right) => right.startedAt - left.startedAt);
  const formalDrafts = selectedPlanDrafts.filter(
    attempt => (attempt.practiceMode ?? 'scheduled') === 'scheduled'
  );
  const resumableAttempt = formalDrafts[0];
  const resumableSession = selected
    ? activePracticeSessions.get(selected.plan.id)
    : undefined;
  const resumableSessionCanResume = Boolean(
    resumableSession &&
      selected &&
      canResumeReviewPlanSession({
        planStatus: selected.plan.status,
        practiceMode: resumableSession.practiceMode,
        trainingStage: selectedTrainingPath?.stage,
      })
  );
  const hasResumablePractice = canUseResumableReviewPlanSession({
    hasResumableSession: Boolean(resumableSession),
    resumableSessionCanResume,
    planIsExecutable: selectedPlanIsExecutable,
    hasResumableAttempt: Boolean(resumableAttempt),
  });
  const resumableSessionRemainingItems = resumableSession
    ? resumableSession.queueItems.slice(resumableSession.currentIndex)
    : [];
  const resumableSessionSegment =
    resumableSession &&
    resumableSessionRemainingItems.length > 0 &&
    resumableSessionRemainingItems.every(
      item => item.recommendation?.kind === 'ahead'
    )
      ? ('ahead' as const)
      : ('today' as const);
  const hasResumableAheadSession =
    resumableSessionCanResume && resumableSessionSegment === 'ahead';
  const readyQueueItems = selected
    ? getActionableQueueItems(queue, selected.plan.id)
    : [];
  const readyCardIds = selected
    ? getActionableQueueCardIds(queue, selected.plan.id)
    : [];
  const startableQueueItems = selectStartableReviewQueueItems(readyQueueItems);
  const todayQueueItems = readyQueueItems.filter(
    item => item.recommendation?.kind !== 'ahead'
  );
  const startableSegment: ReviewEntrySegment =
    todayQueueItems.length === 0 && readyQueueItems.length > 0
      ? 'ahead'
      : 'today';
  const startableCardIds = startableQueueItems.map(item => item.cardId);
  const readyEstimatedMinutes = selected
    ? startableQueueItems.reduce(
        (total, item) => total + item.estimatedMinutes,
        0
      )
    : 0;
  const reminderTrainingAction =
    selectedTrainingPath?.action === 'exam' ? ('exam' as const) : undefined;
  const reminderReadyCardIds = reminderTrainingAction
    ? (selectedTrainingPath?.examCardIds ?? [])
    : startableCardIds;
  const reminderReadySegment = reminderTrainingAction
    ? ('today' as const)
    : startableSegment;
  const reminderEstimatedMinutes = reminderTrainingAction
    ? reminderReadyCardIds.length * 4
    : readyEstimatedMinutes;
  const { reminder, dismissReminder } = useReviewActionReminder({
    planId: selected?.plan.id,
    isPracticing: mode === 'practice',
    isBlocked:
      !selectedPlanIsExecutable ||
      hasActiveGenerationJob ||
      reinforcementSelectionOpen,
    resumableAttemptId:
      (resumableSessionCanResume
        ? resumableSession?.currentAttemptId
        : undefined) ?? resumableAttempt?.id,
    resumableSessionId: resumableSessionCanResume
      ? resumableSession?.sessionId
      : undefined,
    resumablePracticeMode: resumableSessionCanResume
      ? resumableSession?.practiceMode
      : undefined,
    resumableSessionSegment: resumableSessionCanResume
      ? resumableSessionSegment
      : undefined,
    readyCardIds: reminderReadyCardIds,
    readySegment: reminderReadySegment,
    trainingAction: reminderTrainingAction,
  });

  return {
    selectedPlanDrafts,
    formalDrafts,
    resumableAttempt,
    resumableSession,
    resumableSessionCanResume,
    hasResumablePractice,
    resumableSessionSegment,
    hasResumableAheadSession,
    readyQueueItems,
    readyCardIds,
    startableQueueItems,
    startableCardIds,
    startableSegment,
    readyEstimatedMinutes,
    reminderTrainingAction,
    reminderReadyCardIds,
    reminderReadySegment,
    reminderEstimatedMinutes,
    reminder,
    dismissReminder,
  };
};
