// review-plan.workspace.v1 的可交互原型：顶部阶段条 + 真实产品壳与回调，供人工
// 点击走完「选方向 → 制定 → 生成 → 管理 → 执行 → 复盘 → 回看变化」完整旅程。
// 与静态定格 ReviewPlanWorkspaceBaseline 并列，是本剧集给「人看」的那条 story。
import { type ReactNode, useEffect, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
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
  PRACTICE_STT_STEP_INTERVAL_MS,
  PRACTICE_STT_TRANSCRIPT_STEPS,
  buildPracticeCardCapturingFixture,
  cardGrowthAfterFixture,
  cardGrowthBeforeFixture,
  practiceCardFinalFixture,
  practiceCardHistoryFixture,
  practiceCardProgressFixture,
  practiceCardRatedFixture,
  reviewPlanWorkspaceGenerationJobFixture,
  reviewPlanWorkspaceLibraryFixture,
  reviewPlanWorkspaceOverviewAfterFixture,
  reviewPlanWorkspaceOverviewBeforeFixture,
} from './fixtures';
import {
  REVIEW_PLAN_WORKSPACE_STATES,
  type ReviewPlanWorkspaceState,
} from './reviewPlanWorkspaceStates';

/** 阶段条按钮文案：与 9 态一一对应，供人工快速跳转定位。 */
const STAGE_LABELS: Record<ReviewPlanWorkspaceState, string> = {
  directions: '① 复习方向',
  destination: '② 放到哪里',
  generating: '③ 生成计划',
  'overview-initial': '④ 复习总览',
  'practice-answering': '⑤ 语音答题',
  'practice-revealed': '⑥ 揭晓答案',
  'practice-history': '⑦ 历史对比',
  'practice-rated': '⑧ 选择掌握度',
  'practice-current': '⑨ 当前回答',
  'practice-progress': '⑩ 过程进度',
  'practice-final': '⑪ 最后一张',
  'overview-updated': '⑫ 复习后总览',
};

const noop = () => undefined;

/** ReviewPlanOverview 的必填回调，仅「开始复习」推进到执行页。 */
const buildOverviewActions = (onStartReview: () => void) => ({
  onSelectPlan: noop,
  onOpenCard: onStartReview,
  onStartReview,
});

/** ReviewPlanWorkspaceShell 的必填回调，原型中侧栏管理动作均为空操作。 */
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

/** 把指定 Practice 状态注入成长详情，保持一题一卡的同一真相源。 */
const withPractice = (
  growth: CardGrowthDisplayModel,
  practice: PracticeCardDisplayModel
): CardGrowthDisplayModel => ({ ...growth, practice });

/** review-plan.workspace.v1 的可交互原型，真实壳 + 真实回调驱动状态机。 */
export const ReviewPlanWorkspaceInteractive = () => {
  const [stateId, setStateId] =
    useState<ReviewPlanWorkspaceState>('directions');
  const [sttStep, setSttStep] = useState(0);

  // 进入语音答题态即按确定性脚本推进模拟 STT 实时转译，走完停在完整回答。
  useEffect(() => {
    if (stateId !== 'practice-answering') {
      return;
    }
    setSttStep(0);
    const timer = setInterval(() => {
      setSttStep(step => {
        if (step >= PRACTICE_STT_TRANSCRIPT_STEPS.length) {
          clearInterval(timer);
          return step;
        }
        return step + 1;
      });
    }, PRACTICE_STT_STEP_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [stateId]);

  const overviewActions = buildOverviewActions(() =>
    setStateId('practice-answering')
  );

  /** CardGrowthDetail（含内嵌 PracticeCard）回调：真实交互逐步推进复习旅程。 */
  const practiceActions = {
    onAnswerChange: noop,
    onSelectDevice: noop,
    onToggleCapture: noop,
    onSubmitBufferedAudio: noop,
    onRetrySpeechAvailability: noop,
    onAudioAction: noop,
    onSetGenerateAiReview: noop,
    onRevealReference: () => setStateId('practice-revealed'),
    onSelectAttempt: () => setStateId('practice-history'),
    onRetryAttemptReview: noop,
    onSelectRating: () => setStateId('practice-rated'),
    onSubmitAndAdvance: () => setStateId('overview-updated'),
    onPausePractice: () => setStateId('overview-updated'),
  };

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
      onReturnToOverview={() => setStateId('overview-updated')}
    >
      <CardGrowthDetail
        model={growth}
        interactionMode="practice"
        showSessionHeader={false}
        {...practiceActions}
      />
    </ReviewPracticePageShell>
  );

  const renderStage = (): ReactNode => {
    switch (stateId) {
      case 'directions':
        return (
          <ReviewPlanProgramScene
            content={
              <ReviewPlanDirectionsStage
                isDialogOpen={false}
                onDialogClose={() => setStateId('directions')}
                onDialogConfirm={() => setStateId('generating')}
                onSelectDirection={() => setStateId('destination')}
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
                onCardSelectionChange={noop}
                onDialogClose={() => setStateId('directions')}
                onDialogConfirm={() => setStateId('generating')}
                onSelectDirection={() => setStateId('destination')}
                onUserOverridesChange={noop}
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
                  onDialogClose={() => setStateId('directions')}
                  onDialogConfirm={() => setStateId('generating')}
                  onSelectDirection={() => setStateId('destination')}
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
        return renderPractice(
          withPractice(
            cardGrowthBeforeFixture,
            buildPracticeCardCapturingFixture(sttStep)
          )
        );
      case 'practice-revealed':
        return renderPractice(cardGrowthAfterFixture);
      case 'practice-history':
        return renderPractice(
          withPractice(cardGrowthAfterFixture, practiceCardHistoryFixture)
        );
      case 'practice-current':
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

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100"
      data-review-plan-workspace-interactive
    >
      <nav
        aria-label="复习旅程阶段导航"
        className="relative z-[60] flex shrink-0 flex-wrap items-center gap-1 border-b border-white/8 bg-zinc-950/92 px-3 py-2"
      >
        {REVIEW_PLAN_WORKSPACE_STATES.map(id => (
          <button
            className={`rounded-md px-2.5 py-1.5 text-[10px] transition-colors ${
              id === stateId
                ? 'bg-sky-300/12 text-sky-100'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
            data-workspace-stage={id}
            key={id}
            onClick={() => setStateId(id)}
            type="button"
          >
            {STAGE_LABELS[id]}
          </button>
        ))}
      </nav>
      <MemoryRouter>
        <div className="min-h-0 flex-1">{renderStage()}</div>
      </MemoryRouter>
    </div>
  );
};
