import { createI18nTextProxy } from 'i18n/proxyText';
import { Play, RotateCcw } from 'lucide-react';
import {
  type ReviewEntrySegment,
  resolveReviewEntryAction,
} from '../../model/reviewActionDescriptor';
import type { ReviewPlanNextActionDisplayModel } from '../../model/reviewPlanDisplayModels';

export interface ReviewQueueEntryActionsProps {
  state: 'ready' | 'waiting' | 'empty' | 'overdue' | 'paused' | 'completed';
  nextAction?: ReviewPlanNextActionDisplayModel;
  onStartReview: () => void;
  onResumeReview?: () => void;
  onRestartReview?: () => void;
  onStartReinforcement?: () => void;
  hasResumableAttempt: boolean;
  hasResumableSession: boolean;
  hasResumableAheadSession: boolean;
  hasCompletedToday: boolean;
  canResumeReview: boolean;
  canStartReview: boolean;
  hasAheadReady: boolean;
  hasTodayReady: boolean;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queueEntryActions', {
  continueDraft: '继续本轮复习',
  continueAhead: '继续后续复习',
  startAhead: '提前开始后续复习',
  restart: '重新开始今日复习',
  restartAhead: '重新开始后续复习',
  start: '开始复习',
  continueToday: '继续今日复习',
  continueExam: '继续模拟考试',
  consolidation: '开始巩固练习',
  continueConsolidation: '继续巩固练习',
  completedQueue: '今日复习已完成',
  waitingQueue: '等待下一张到期',
  emptyQueue: '今日暂无排期',
  resumableExam: '检测到未完成的模拟考试，将从原位置继续。',
  resumableAnswer: '检测到未完成回答，将从原位置继续。',
});

const getUnavailableFormalActionLabel = (
  state: ReviewQueueEntryActionsProps['state']
): string | undefined => {
  if (state === 'waiting') return TEXT.waitingQueue;
  if (state === 'completed') return TEXT.completedQueue;
  if (state === 'empty') return TEXT.emptyQueue;
  return undefined;
};

/** 展示当前复习计划唯一的继续、开始、重开或巩固入口。 */
export const ReviewQueueEntryActions = ({
  state,
  nextAction,
  onStartReview,
  onResumeReview,
  onRestartReview,
  onStartReinforcement,
  hasResumableAttempt,
  hasResumableSession,
  hasResumableAheadSession,
  hasCompletedToday,
  canResumeReview,
  canStartReview,
  hasAheadReady,
  hasTodayReady,
}: ReviewQueueEntryActionsProps) => {
  const canEnterFormal =
    canStartReview && (state === 'ready' || state === 'overdue');
  const canResume =
    canResumeReview &&
    (hasResumableAttempt || hasResumableSession) &&
    Boolean(onResumeReview);
  const entryAction = resolveReviewEntryAction({
    hasAheadReady,
    hasResumableAttempt,
    hasResumableSession,
    resumableSessionSegment: hasResumableAheadSession
      ? ('ahead' satisfies ReviewEntrySegment)
      : 'today',
    hasTodayReady,
  });
  const hasResumableExam = hasResumableSession && nextAction?.action === 'exam';
  const canRestart =
    canResume &&
    canEnterFormal &&
    Boolean(onRestartReview) &&
    !hasResumableExam;
  const canStartConsolidation =
    (nextAction?.action === 'completed' ||
      nextAction?.action === 'consolidation') &&
    Boolean(onStartReinforcement);
  const canContinueConsolidation =
    canStartConsolidation && hasResumableSession && canResume;
  const unavailableFormalActionLabel = getUnavailableFormalActionLabel(state);
  const primaryLabel =
    nextAction?.action === 'exam'
      ? (nextAction.actionLabel ?? TEXT.start)
      : entryAction === 'continue-ahead'
        ? TEXT.continueAhead
        : entryAction === 'continue-today'
          ? TEXT.continueDraft
          : entryAction === 'start-ahead'
            ? TEXT.startAhead
            : hasCompletedToday
              ? TEXT.continueToday
              : TEXT.start;
  const resumeLabel = hasResumableExam
    ? TEXT.continueExam
    : entryAction === 'continue-ahead'
      ? TEXT.continueAhead
      : TEXT.continueDraft;

  return (
    <div
      className="relative flex min-h-16 min-w-0 flex-col items-end justify-center gap-2 lg:h-full lg:min-h-0"
      data-review-entry-actions
    >
      <div
        className="flex w-full flex-wrap justify-end gap-2 lg:absolute lg:inset-x-0 lg:top-1/2 lg:-translate-y-1/2 lg:flex-nowrap"
        data-review-entry-buttons
      >
        {canStartConsolidation && nextAction ? (
          <div
            className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-3 py-2 text-left"
            data-consolidation-success
          >
            <div className="min-w-0">
              <p className="text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-status-success)]">
                {nextAction.title}
              </p>
              <p className="mt-0.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-status-success)]">
                {nextAction.detail}
              </p>
            </div>
            <button
              className="shrink-0 rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-3 py-2 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-status-success)]"
              data-start-consolidation-round
              onClick={() => {
                if (canContinueConsolidation) onResumeReview?.();
                else onStartReinforcement?.();
              }}
              type="button"
            >
              {canContinueConsolidation
                ? TEXT.continueConsolidation
                : TEXT.consolidation}
            </button>
          </div>
        ) : canResume ? (
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--ui-action)] px-4 py-2.5 text-[length:var(--ui-font-size-12px)] font-semibold text-[var(--ui-action-foreground)] shadow-sm transition-colors hover:bg-[var(--ui-action-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-card)]"
            data-practice-entry="resume"
            data-resume-plan-review
            onClick={onResumeReview}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            {resumeLabel}
          </button>
        ) : canEnterFormal || unavailableFormalActionLabel ? (
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--ui-action)] px-4 py-2.5 text-[length:var(--ui-font-size-12px)] font-semibold text-[var(--ui-action-foreground)] shadow-sm transition-colors hover:bg-[var(--ui-action-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-card)] disabled:cursor-not-allowed disabled:bg-[var(--ui-surface-raised)] disabled:text-[var(--ui-text-subtle)] disabled:shadow-none"
            data-practice-entry="scheduled"
            data-start-plan-review
            disabled={!canEnterFormal}
            onClick={onStartReview}
            type="button"
          >
            <Play aria-hidden="true" className="h-3.5 w-3.5" />
            {canEnterFormal ? primaryLabel : unavailableFormalActionLabel}
          </button>
        ) : null}
        {canRestart ? (
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3.5 py-2.5 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-card)]"
            data-restart-plan-review
            onClick={onRestartReview}
            type="button"
          >
            <Play aria-hidden="true" className="h-3.5 w-3.5" />
            {hasResumableAheadSession ? TEXT.restartAhead : TEXT.restart}
          </button>
        ) : null}
      </div>
      {canResume ? (
        <p
          className="max-w-full text-right text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)] lg:absolute lg:bottom-0 lg:right-0"
          data-resumable-review-notice
        >
          {hasResumableExam ? TEXT.resumableExam : TEXT.resumableAnswer}
        </p>
      ) : null}
    </div>
  );
};
