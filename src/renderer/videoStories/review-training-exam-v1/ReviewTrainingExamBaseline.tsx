// E05 帧驱动基线：按独立状态枚举定格真实复习工作区或专注练习页。
import 'renderer/pages/ReviewPracticeQuestionFirst.css';
import { MemoryRouter } from 'react-router-dom';
import { buildReviewPlanOverviewViewState } from 'renderer/features/reviewPlan/model/reviewPlanOverviewViewState';
import { CardGrowthDetail } from 'renderer/features/reviewPlan/ui/growth/CardGrowthDetail';
import { ReviewPlanOverview } from 'renderer/features/reviewPlan/ui/overview/ReviewPlanOverview';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ReviewPlanWorkspaceShell } from 'renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import {
  REVIEW_TRAINING_EXAM_FIXTURES,
  reviewTrainingExamLibraryFixture,
} from './fixtures';
import { getReviewTrainingExamPracticeFixture } from './fixtures/reviewTrainingExamFixtures';
import type {
  ReviewTrainingExamPracticePhase,
  ReviewTrainingExamState,
} from './reviewTrainingExamStates';

export interface ReviewTrainingExamBaselineProps {
  /** E05 当前要定格的叙事状态。 */
  stateId: ReviewTrainingExamState;
  /** Practice 内部由 Program 帧边界选择的真实流程快照。 */
  practicePhase?: ReviewTrainingExamPracticePhase;
  /** 当前候选人音频对应的逐字转写进度，范围 0 到 1。 */
  practiceProgress?: number;
  /** 当前 Practice 会话中的卡片索引，从 0 开始。 */
  practiceCardIndex?: number;
}

const noop = (..._args: unknown[]) => undefined;

const E05_CAMERA_LAYOUT_CSS = [
  '[data-video-story-root="review-training-exam.v1"] [data-review-practice-page] {',
  '  position: relative;',
  '}',
  '[data-video-story-root="review-training-exam.v1"] [data-review-practice-page] .practice-rating-dock {',
  '  position: absolute;',
  '}',
].join('\n');

const workspaceActions = {
  onToggleSidebar: noop,
  onToggleBulkMode: noop,
  onSidebarWidthChange: noop,
  onSearchChange: noop,
  onCreatePlan: noop,
  onSelectPlan: noop,
  onTogglePlanSelection: noop,
  onToggleSelectAllMatching: noop,
  onSelectGroup: noop,
  onArchivePlan: noop,
  onRestorePlan: noop,
  onRetryPlan: noop,
  onRequestDeletePlans: noop,
  onExpandGroup: noop,
  onChangeGroupPage: noop,
  onBatchAction: noop,
  onOpenSettings: noop,
  onReturnToInterview: noop,
};

const overviewActions = {
  onSelectPlan: noop,
  onOpenCard: noop,
  onStartReview: noop,
};

const practiceActions = {
  onAnswerChange: noop,
  onSelectDevice: noop,
  onToggleCapture: noop,
  onSubmitBufferedAudio: noop,
  onRetrySpeechAvailability: noop,
  onAudioAction: noop,
  onSetGenerateAiReview: noop,
  onRevealReference: noop,
  onSelectAttempt: noop,
  onRetryAttemptReview: noop,
  onSelectRating: noop,
  onSubmitAndAdvance: noop,
  onPausePractice: noop,
};

const renderOverview = (
  overview: NonNullable<
    (typeof REVIEW_TRAINING_EXAM_FIXTURES)[ReviewTrainingExamState]['overview']
  >
) => (
  <ReviewPlanWorkspaceShell
    library={reviewTrainingExamLibraryFixture}
    overview={
      <ReviewPlanOverview
        model={overview}
        viewState={buildReviewPlanOverviewViewState({ model: overview })}
        showPlanSwitcher={false}
        {...overviewActions}
      />
    }
    {...workspaceActions}
  />
);

const renderPractice = (
  stateId: ReviewTrainingExamState,
  practiceModeLabel: string,
  practicePhase?: ReviewTrainingExamPracticePhase,
  practiceProgress?: number,
  practiceCardIndex = 0
) => {
  const fixture = REVIEW_TRAINING_EXAM_FIXTURES[stateId];
  const growth =
    getReviewTrainingExamPracticeFixture(
      stateId,
      practicePhase,
      practiceProgress,
      practiceCardIndex
    ) ?? fixture.growth;
  if (!growth) return null;

  return (
    <ReviewPracticePageShell
      planTitle="后端面试冲刺"
      practiceModeLabel={practiceModeLabel}
      currentCardNumber={growth.practice.queueProgress.current}
      totalCardCount={growth.practice.queueProgress.total}
      remainingMinutes={growth.practice.queueProgress.remainingMinutes}
      isReturning={false}
      onReturnToOverview={noop}
      practiceLayout="question-first"
    >
      <div
        data-e05-practice-scroll-sentinel
        style={{ minHeight: 'calc(100vh + 1px)' }}
      >
        <CardGrowthDetail
          model={growth}
          interactionMode="practice"
          showSessionHeader={false}
          {...practiceActions}
        />
      </div>
    </ReviewPracticePageShell>
  );
};

/** E05 的静态视频 Story；全部回调为空操作，由 Program 帧驱动状态。 */
export const ReviewTrainingExamBaseline = ({
  stateId,
  practicePhase,
  practiceProgress,
  practiceCardIndex,
}: ReviewTrainingExamBaselineProps) => {
  const fixture = REVIEW_TRAINING_EXAM_FIXTURES[stateId];
  const content =
    fixture.kind === 'overview'
      ? fixture.overview
        ? renderOverview(fixture.overview)
        : null
      : fixture.practiceModeLabel
        ? renderPractice(
            stateId,
            fixture.practiceModeLabel,
            practicePhase,
            practiceProgress,
            practiceCardIndex
          )
        : null;

  return (
    <ThemeScope
      preferences={{ mode: 'dark', accent: 'blue' }}
      className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
    >
      <div
        className="h-full w-full"
        data-video-story-root="review-training-exam.v1"
      >
        <style data-e05-camera-layout>{E05_CAMERA_LAYOUT_CSS}</style>
        <MemoryRouter>{content}</MemoryRouter>
      </div>
    </ThemeScope>
  );
};
