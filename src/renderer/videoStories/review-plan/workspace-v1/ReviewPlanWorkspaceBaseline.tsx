// review-plan.workspace.v1 的批准静态画面：按 stateId 用真实产品壳与组件定格
// 九个「页面 × 状态/操作」，全部回调为 NOOP，无定时器、无路由，供视频帧驱动。
import type { ReactNode } from 'react';
import type {
  CardGrowthDisplayModel,
  PracticeCardDisplayModel,
  ReviewPlanOverviewDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { buildReviewPlanOverviewViewState } from 'renderer/features/reviewPlan/model/reviewPlanOverviewViewState';
import { ReviewPlanGenerationOverlay } from 'renderer/features/reviewPlan/ui/directions/ReviewPlanGenerationOverlay';
import { CardGrowthDetail } from 'renderer/features/reviewPlan/ui/growth/CardGrowthDetail';
import { ReviewPlanOverview } from 'renderer/features/reviewPlan/ui/overview/ReviewPlanOverview';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ReviewPlanWorkspaceShell } from 'renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell';
import { ReviewPlanDirectionsStage } from './ReviewPlanDirectionsStage';
import { ReviewPlanProgramScene } from './ReviewPlanProgramScene';
import {
  cardGrowthAfterFixture,
  cardGrowthBeforeFixture,
  practiceCardFinalFixture,
  practiceCardHistoryFixture,
  practiceCardProgressFixture,
  practiceCardRatedFixture,
  practiceCardVideoAnsweringFixture,
  reviewPlanWorkspaceGenerationJobFixture,
  reviewPlanWorkspaceLibraryFixture,
  reviewPlanWorkspaceOverviewAfterFixture,
  reviewPlanWorkspaceOverviewBeforeFixture,
} from './fixtures';
import type { ReviewPlanWorkspaceState } from './reviewPlanWorkspaceStates';

/** Baseline 定格参数：仅由 stateId 决定渲染哪一个页面状态。 */
export interface ReviewPlanWorkspaceBaselineProps {
  /** 当前要定格的页面状态。 */
  stateId: ReviewPlanWorkspaceState;
}

const noop = () => undefined;

/** ReviewPlanOverview 的必填交互回调，定格中全部为空操作。 */
const overviewActions = {
  onSelectPlan: noop,
  onOpenCard: noop,
  onStartReview: noop,
};

/** ReviewPlanWorkspaceShell 的必填交互回调，定格中全部为空操作。 */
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

/** CardGrowthDetail（含内嵌 PracticeCard）的必填交互回调，全部空操作。 */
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

/** 把指定 Practice 状态注入成长详情，保持一题一卡的同一真相源。 */
const withPractice = (
  growth: CardGrowthDisplayModel,
  practice: PracticeCardDisplayModel
): CardGrowthDisplayModel => ({ ...growth, practice });

/** 用工作区壳组装侧栏计划库与总览，供初始与复习后两态复用。 */
const renderWorkspace = (overview: ReviewPlanOverviewDisplayModel) => (
  <ReviewPlanWorkspaceShell
    library={reviewPlanWorkspaceLibraryFixture}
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

/** 用独立复习页壳承载成长详情，供答题/揭晓/历史/评级四态复用。 */
const renderPractice = (growth: CardGrowthDisplayModel) => (
  <ReviewPracticePageShell
    planTitle="后端面试冲刺"
    practiceModeLabel="正式复习"
    currentCardNumber={growth.practice.queueProgress.current}
    totalCardCount={growth.practice.queueProgress.total}
    remainingMinutes={growth.practice.queueProgress.remainingMinutes}
    isReturning={false}
    onReturnToOverview={noop}
  >
    <CardGrowthDetail
      model={growth}
      interactionMode="practice"
      showSessionHeader={false}
      {...practiceActions}
    />
  </ReviewPracticePageShell>
);

/** 依据当前状态选出对应真实壳的定格内容。 */
const renderStage = (stateId: ReviewPlanWorkspaceState): ReactNode => {
  switch (stateId) {
    case 'directions':
      return (
        <ReviewPlanProgramScene
          content={
            <ReviewPlanDirectionsStage
              isDialogOpen={false}
              onDialogClose={noop}
              onDialogConfirm={noop}
              onSelectDirection={noop}
            />
          }
        />
      );
    case 'destination':
      return (
        <ReviewPlanProgramScene
          content={
            <ReviewPlanDirectionsStage
              isDialogOpen
              onDialogClose={noop}
              onDialogConfirm={noop}
              onSelectDirection={noop}
            />
          }
        />
      );
    case 'generating':
      return (
        <ReviewPlanProgramScene
          content={
            <>
              <ReviewPlanDirectionsStage
                isDialogOpen={false}
                onDialogClose={noop}
                onDialogConfirm={noop}
                onSelectDirection={noop}
              />
              <ReviewPlanGenerationOverlay
                job={reviewPlanWorkspaceGenerationJobFixture}
              />
            </>
          }
        />
      );
    case 'overview-initial':
      return renderWorkspace(reviewPlanWorkspaceOverviewBeforeFixture);
    case 'overview-updated':
      return renderWorkspace(reviewPlanWorkspaceOverviewAfterFixture);
    case 'practice-answering':
      // 定格语音采集尚未开始的画面：按钮为「开始实时转写」、回答为空；
      // 点击后的捕获态与转写揭示由舞台 beforeMeasure 帧驱动。
      return renderPractice(
        withPractice(cardGrowthBeforeFixture, practiceCardVideoAnsweringFixture)
      );
    case 'practice-revealed':
      return renderPractice(cardGrowthAfterFixture);
    case 'practice-history':
      return renderPractice(
        withPractice(cardGrowthAfterFixture, practiceCardHistoryFixture)
      );
    case 'practice-current':
      // 切回当前尝试：展示当前回答（与历史卡内容不同）与评分/提交区。
      return renderPractice(
        withPractice(cardGrowthAfterFixture, practiceCardRatedFixture)
      );
    case 'practice-rated':
      return renderPractice(
        withPractice(cardGrowthAfterFixture, practiceCardRatedFixture)
      );
    case 'practice-progress':
      return renderPractice(
        withPractice(cardGrowthAfterFixture, practiceCardProgressFixture)
      );
    case 'practice-final':
      return renderPractice(
        withPractice(cardGrowthAfterFixture, practiceCardFinalFixture)
      );
    default:
      return null;
  }
};

/** review-plan.workspace.v1 的批准静态画面，按 stateId 定格九个页面状态。 */
export const ReviewPlanWorkspaceBaseline = ({
  stateId,
}: ReviewPlanWorkspaceBaselineProps) => (
  <div
    className="h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100"
    data-video-story-root="review-plan.workspace.v1"
  >
    {renderStage(stateId)}
  </div>
);
