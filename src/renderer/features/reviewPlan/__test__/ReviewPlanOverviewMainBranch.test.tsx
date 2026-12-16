// 总览主分支必须让页面按钮与提醒弹层复用同一开始复习动作。
// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanOverviewMainBranch } from '../ReviewPlanOverviewMainBranch';

const mainAction = vi.hoisted(() => ({
  startReview: vi.fn(),
}));

vi.mock('../ReviewPlanOverviewActionState', () => ({
  createReviewPlanOverviewActionState: () => ({
    generationActions: {},
    lifecycleActions: {},
    resumeReview: vi.fn(),
    startConsolidationRound: vi.fn(),
    startReview: mainAction.startReview,
  }),
}));

vi.mock('../ui/overview/ReviewPlanOverview', () => ({
  ReviewPlanOverview: (props: { onStartReview: () => void }) => (
    <button onClick={props.onStartReview} type="button">
      page-start
    </button>
  ),
}));

vi.mock('../ReviewPlanOverviewOverlays', () => ({
  ReviewPlanOverviewOverlays: (props: {
    reminderProps: { onStart: () => void };
  }) => (
    <button onClick={props.reminderProps.onStart} type="button">
      reminder-start
    </button>
  ),
}));

vi.mock('../model/reviewPlanOverviewViewState', () => ({
  buildReviewPlanOverviewViewState: () => ({
    activePlanOptions: [],
    archivedPlanOptions: [],
    canResumeReview: false,
    canStartReview: false,
    hasResumableAheadSession: false,
    hasResumableAttempt: false,
    hasResumableSession: false,
  }),
}));

describe('ReviewPlanOverviewMainBranch', () => {
  it('页面入口和提醒入口复用同一个开始复习动作', () => {
    render(
      <ReviewPlanOverviewMainBranch
        activeGenerationJob={undefined}
        adjustmentInputAvailable={false}
        bundles={[]}
        completionAvailable={false}
        createGenerationService={() => ({}) as never}
        dismissReminder={vi.fn()}
        hasResumablePractice={false}
        facade={{} as never}
        formalDrafts={[]}
        adjusting={false}
        hasResumableAheadSession={false}
        load={async () => undefined}
        model={{
          nextAction: { action: 'review' },
          plan: { title: '测试计划', completionAvailable: false },
        } as never}
        onBumpMutationVersion={vi.fn()}
        onOpenPractice={vi.fn()}
        onReplaceJob={vi.fn()}
        onSelectPlan={vi.fn()}
        reminderEstimatedMinutes={0}
        reminderReadyCardIds={[]}
        reminder={undefined}
        readyQueueItems={[]}
        recoveryActions={undefined}
        regenerationJob={undefined}
        reinforcementCandidates={[]}
        reinforcementSelectionOpen={false}
        onReinforcementSelectionOpenChange={vi.fn()}
        resumableSession={undefined}
        resumableSessionCanResume={false}
        selected={undefined}
        selectedAdjustment={undefined}
        selectedPlanIsExecutable={false}
        selectedTrainingPath={undefined}
        setParams={vi.fn()}
        startableCardIds={[]}
        startableQueueItems={[]}
        structureReady={false}
        runRecoveryAction={async () => undefined}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'page-start' }));
    fireEvent.click(screen.getByRole('button', { name: 'reminder-start' }));

    expect(mainAction.startReview).toHaveBeenCalledTimes(2);
  });
});
