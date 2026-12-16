// E03 「备战下一场」批准基线（录视频用）：按 stateId 在「面试舱主界面
// （复盘/面试）」与「复习计划练习页」之间切换真实产品组件；全部回调为 NOOP，
// 复盘数据用 E03 专属契约（说服力 70 → 88），与 Interactive 共用同一状态。
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import type { CardGrowthDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { MemoryRouter } from 'react-router-dom';
import { ReviewPlanWorkspaceBaseline } from '../../review-plan/workspace-v1/ReviewPlanWorkspaceBaseline';
import { CardGrowthDetail } from 'renderer/features/reviewPlan/ui/growth/CardGrowthDetail';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import {
  prepCardGrowthAfterFixture,
  prepCardGrowthBeforeFixture,
  prepPracticeRatedFixture,
  prepPracticeMontageModel,
} from './fixtures/prepPracticeFixtures';
import { MainScreenJourneyView } from '../journey-v1/MainScreenJourneyView';
import {
  buildJourneyViewState,
  buildJourneyVideoState as buildPhaseState,
  type JourneyActions,
  type JourneyState,
} from '../journey-v1/state';
import {
  PREP_IMPROVED_SESSION_REVIEW,
  PREP_NIGHT_SESSION_REVIEW,
} from './fixtures/prepReviewFixtures';
import type { PrepStoryState } from './prepStates';

export interface PrepStoryBaselineProps {
  /** 当前要定格的页面状态。 */
  stateId: PrepStoryState;
  /** 展示模式（提词器/聚焦段由帧驱动传入）。 */
  viewMode?: TeleprompterViewMode;
  /** 蒙太奇阶段 1..7（视频帧驱动：趋势逐点生长）；缺省定格完整 7 次。 */
  montageStage?: number;
}

/** E03 各态 → 面试舱主界面的旅程阶段（interview-streaming 用完整回答）。 */
export const prepJourneyPhase = (
  stateId: PrepStoryState
): 'sessionReview' | 'devices' | 'listening' | 'completed' | 'answered' => {
  if (stateId === 'interview-ready') return 'devices';
  if (stateId === 'interview-listening') return 'listening';
  if (stateId === 'interview-streaming') return 'completed';
  if (stateId === 'interview-answered') return 'answered';
  return 'sessionReview';
};

const noop = () => undefined;

/** 面试舱主界面需要的旅程交互回调；定格中全部为空操作。 */
const JOURNEY_NOOP_ACTIONS: JourneyActions = {
  onSubmitResumeExtract: noop,
  onSubmitJobExtract: noop,
  onToggleStt: noop,
  onGetAnswer: noop,
  onUpdateCandidateAnswer: noop,
  handleOverlayAction: noop,
  onGenerateSessionReview: noop,
  onCancelReviewGeneration: noop,
  onRemoteDeviceSelect: noop,
  onLocalEnabledChange: noop,
  onLocalDeviceChange: noop,
  onQuickControlsCollapsedChange: noop,
  onContextCollapsedChange: noop,
};

/** 主界面状态构造：前夜用 70 分契约，收尾用 88 分对比契约。 */
const journeyViewAt = (
  stateId: Exclude<PrepStoryState, WorkspaceState>
): { state: JourneyState; sessionReview?: SessionReviewMetadata } => {
  if (stateId === 'night-review') {
    return {
      state: buildPhaseState('sessionReview'),
      sessionReview: PREP_NIGHT_SESSION_REVIEW,
    };
  }
  if (stateId === 'improved-review') {
    return {
      state: buildPhaseState('sessionReview'),
      sessionReview: PREP_IMPROVED_SESSION_REVIEW,
    };
  }
  const phase = prepJourneyPhase(stateId);
  return { state: buildPhaseState(phase) };
};

type PracticeState = Extract<
  PrepStoryState,
  | 'practice-answering'
  | 'practice-revealed'
  | 'practice-rated'
  | 'practice-montage'
>;

type WorkspaceState = PracticeState | 'overview-updated';

const isPracticeState = (
  stateId: PrepStoryState
): stateId is PracticeState =>
  stateId === 'practice-answering' ||
  stateId === 'practice-revealed' ||
  stateId === 'practice-rated' ||
  stateId === 'practice-montage';

/** 练习幕各态 → 真实成长详情（E03 专属：已练习 7 次 + 趋势 7 点）。 */
const practiceGrowthAt = (
  stateId: PracticeState,
  montageStage?: number
): CardGrowthDisplayModel => {
  if (stateId === 'practice-montage' && montageStage !== undefined) {
    return prepPracticeMontageModel(montageStage);
  }
  if (stateId === 'practice-revealed') return prepCardGrowthAfterFixture;
  if (stateId === 'practice-rated' || stateId === 'practice-montage') {
    return { ...prepCardGrowthAfterFixture, practice: prepPracticeRatedFixture };
  }
  return prepCardGrowthBeforeFixture;
};

const PRACTICE_NOOP_ACTIONS = {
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

/** 与真实产品一致：评级条在练习页底部悬浮，始终可见。 */
const PRACTICE_STICKY_RATING_CSS = [
  '[data-practice-rating-controls] {',
  '  position: sticky !important;',
  '  bottom: 0 !important;',
  '  z-index: 10;',
  '}',
].join('\n');

/** 练习页定格：单卡详情 + 头部队列信息。 */
const renderPractice = (stateId: PracticeState, montageStage?: number) => {
  const growth = practiceGrowthAt(stateId, montageStage);
  return (
    <>
      <style>{PRACTICE_STICKY_RATING_CSS}</style>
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
          {...PRACTICE_NOOP_ACTIONS}
        />
      </ReviewPracticePageShell>
    </>
  );
};

/** E03 基线入口：练习/总览段走复习计划，复盘/面试段走面试舱主界面。 */
export const PrepStoryBaseline = ({
  stateId,
  viewMode = 'standard',
  montageStage,
}: PrepStoryBaselineProps) => {
  if (isPracticeState(stateId)) {
    return renderPractice(stateId, montageStage);
  }
  if (stateId === 'practice-queue') {
    return <ReviewPlanWorkspaceBaseline stateId="overview-initial" />;
  }
  if (stateId === 'overview-updated') {
    return <ReviewPlanWorkspaceBaseline stateId="overview-updated" />;
  }
  const { state, sessionReview } = journeyViewAt(stateId);
  const viewState = buildJourneyViewState(state, sessionReview);
  // 面试舱主界面需要路由上下文（同 JourneyBaseline），story 与视频共用。
  return (
    <MemoryRouter>
      <MainScreenJourneyView
        state={state}
        viewState={viewState}
        viewMode={viewMode}
        isReplayListCollapsed={viewMode === 'focus'}
        showPhaseBar={false}
        actions={JOURNEY_NOOP_ACTIONS}
        onViewModeChange={noop}
        onReplayListCollapsedChange={noop}
        onJumpToPhase={noop}
      />
    </MemoryRouter>
  );
};
