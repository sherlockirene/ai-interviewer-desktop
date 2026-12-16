// E03 「备战下一场」可交互原型（给人看）：顶部阶段条 + 真实产品壳与回调，
// 人工点击走完「一周前复盘 → 同一道题多次训练 → 总览 → 复盘对比 → 面试」，
// 每一步切换都能看到真实阶段变化。与定格基线共用同一状态清单与数据。
import { type ReactNode, useEffect, useState } from 'react';
import { createI18nTextProxy } from 'i18n/proxyText';
import { MemoryRouter } from 'react-router-dom';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import type { ReviewPlanOverviewDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { buildReviewPlanOverviewViewState } from 'renderer/features/reviewPlan/model/reviewPlanOverviewViewState';
import { CardGrowthDetail } from 'renderer/features/reviewPlan/ui/growth/CardGrowthDetail';
import { ReviewPlanOverview } from 'renderer/features/reviewPlan/ui/overview/ReviewPlanOverview';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ReviewPlanWorkspaceShell } from 'renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell';
import {
  PRACTICE_STT_STEP_INTERVAL_MS,
  PRACTICE_STT_TRANSCRIPT_STEPS,
  reviewPlanWorkspaceLibraryFixture,
  reviewPlanWorkspaceOverviewBeforeFixture,
  reviewPlanWorkspaceOverviewAfterFixture,
} from '../../review-plan/workspace-v1/fixtures';
import {
  PREP_PRACTICE_ROUNDS,
  buildPrepPracticeCapturingFixture,
  prepCardGrowthAfterFixture,
  prepCardGrowthBeforeFixture,
  prepPracticeHistoryFixture,
  prepPracticeRatedFixture,
} from './fixtures/prepPracticeFixtures';
import { MainScreenJourneyView } from '../journey-v1/MainScreenJourneyView';
import {
  buildJourneyViewState,
  buildJourneyVideoState as buildPhaseState,
  type JourneyActions,
} from '../journey-v1/state';
import {
  PREP_IMPROVED_SESSION_REVIEW,
  PREP_NIGHT_SESSION_REVIEW,
} from './fixtures/prepReviewFixtures';
import {
  PREP_STORY_STATES,
  type PrepStoryState,
} from './prepStates';

const TEXT = createI18nTextProxy('videoStories', 'prepInteractive', {
  repeatedPractice: '同一道题，按计划多次训练：',
});

/** 阶段条文案：与 10 态一一对应，供人工快速跳转定位。 */
const STAGE_LABELS: Record<PrepStoryState, string> = {
  'night-review': '① 一周前复盘',
  'practice-queue': '② 复习队列',
  'practice-answering': '③ 第 7 次·作答',
  'practice-revealed': '④ 揭晓答案',
  'practice-rated': '⑤ 标记掌握',
  'practice-montage': '⑥ 多次训练',
  'overview-updated': '⑦ 复习后总览',
  'improved-review': '⑧ 复盘对比',
  'interview-ready': '⑨ 面试·待机',
  'interview-listening': '⑩ 面试·转写',
  'interview-streaming': '⑪ 提词器/聚焦',
  'interview-answered': '⑫ 回答完成',
};

const noop = () => undefined;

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

/** 单卡多次训练的时间线（与趋势图 48→…→80 一一对应）。 */
const PRACTICE_ROUNDS = PREP_PRACTICE_ROUNDS.map((round, index) => ({
  label: `第 ${index + 1} 次 · ${round.score}`,
  score: round.score,
  note: round.note,
}));

/** 与真实产品一致：评级条在练习页底部悬浮，始终可见。 */
const PRACTICE_STICKY_RATING_CSS = [
  '[data-practice-rating-controls] {',
  '  position: sticky !important;',
  '  bottom: 0 !important;',
  '  z-index: 10;',
  '}',
].join('\n');

/** E03 可交互原型：阶段条 + 真实壳 + 回调驱动的完整旅程。 */
export const PrepStoryInteractive = () => {
  const [stage, setStage] = useState<PrepStoryState>('night-review');
  const [viewMode, setViewMode] = useState<TeleprompterViewMode>('standard');
  const [sttStep, setSttStep] = useState(0);
  const [roundIndex, setRoundIndex] = useState(3);

  // 进入作答态即按确定性脚本推进模拟 STT 实时转译。
  useEffect(() => {
    if (stage !== 'practice-answering') return;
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
  }, [stage]);

  const overviewActions = {
    onSelectPlan: noop,
    onOpenCard: () => setStage('practice-answering'),
    onStartReview: () => setStage('practice-answering'),
  };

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

  /** CardGrowthDetail 回调：真实交互逐步推进复习旅程。 */
  const practiceActions = {
    onAnswerChange: noop,
    onSelectDevice: noop,
    onToggleCapture: noop,
    onSubmitBufferedAudio: noop,
    onRetrySpeechAvailability: noop,
    onAudioAction: noop,
    onSetGenerateAiReview: noop,
    onRevealReference: () => setStage('practice-revealed'),
    onSelectAttempt: () =>
      setRoundIndex(index => (index <= 0 ? PRACTICE_ROUNDS.length - 1 : index - 1)),
    onRetryAttemptReview: noop,
    onSelectRating: () => setStage('practice-rated'),
    onSubmitAndAdvance: () => setStage('overview-updated'),
    onPausePractice: () => setStage('practice-montage'),
  };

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

  /** 复习页：STT 步骤驱动转写，揭晓/评级逐步推进。 */
  const renderPractice = () => {
    const capturing =
      stage === 'practice-answering'
        ? buildPrepPracticeCapturingFixture(sttStep)
        : null;
    const growth =
      stage === 'practice-revealed' || stage === 'practice-rated'
        ? prepCardGrowthAfterFixture
        : stage === 'practice-montage'
          ? {
              ...prepCardGrowthAfterFixture,
              practice:
                roundIndex === PREP_PRACTICE_ROUNDS.length - 1
                  ? prepPracticeRatedFixture
                  : prepPracticeHistoryFixture(roundIndex),
            }
          : prepCardGrowthBeforeFixture;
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
          onReturnToOverview={() => setStage('overview-updated')}
        >
          <CardGrowthDetail
            model={
              capturing
                ? { ...prepCardGrowthBeforeFixture, practice: capturing }
                : stage === 'practice-montage'
                  ? {
                      ...growth,
                    }
                  : growth
            }
            interactionMode="practice"
            showSessionHeader={false}
            {...practiceActions}
          />
          {stage === 'practice-montage' ? (
            <div
              className="flex flex-wrap items-center gap-2 border-t border-white/8 px-4 py-2"
              data-prep-montage-controls
            >
              <span className="text-[10px] text-zinc-500">
                {TEXT.repeatedPractice}
              </span>
              {PRACTICE_ROUNDS.map((round, index) => (
                <button
                  key={round.label}
                  type="button"
                  onClick={() => setRoundIndex(index)}
                  className={[
                    'rounded-md border px-2 py-1 text-[10px]',
                    index === roundIndex
                      ? 'border-sky-300/40 bg-sky-300/10 text-sky-100'
                      : 'border-white/8 text-zinc-400 hover:bg-white/5',
                  ].join(' ')}
                >
                  {round.label} · {round.score}
                </button>
              ))}
              <span className="ml-auto text-[10px] text-zinc-400">
                {PRACTICE_ROUNDS[roundIndex].note}
              </span>
            </div>
          ) : null}
        </ReviewPracticePageShell>
      </>
    );
  };

  /** 面试舱主界面：复盘 / 面试两幕共用，viewMode 由交互切换。 */
  const renderJourney = (phase: 'sessionReview' | 'devices' | 'listening' | 'streaming' | 'answered', reviewOverride?: Parameters<typeof buildJourneyViewState>[1]) => {
    const state = buildPhaseState(phase);
    return (
      <MainScreenJourneyView
        state={state}
        viewState={buildJourneyViewState(state, reviewOverride)}
        viewMode={viewMode}
        isReplayListCollapsed={viewMode === 'focus'}
        showPhaseBar={false}
        actions={{
          ...JOURNEY_NOOP_ACTIONS,
          onToggleStt: () => setStage('interview-listening'),
        }}
        onViewModeChange={setViewMode}
        onReplayListCollapsedChange={() => undefined}
        onJumpToPhase={noop}
      />
    );
  };

  const renderStage = (): ReactNode => {
    switch (stage) {
      case 'night-review':
        return renderJourney('sessionReview', PREP_NIGHT_SESSION_REVIEW);
      case 'practice-queue':
        return renderWorkspace(reviewPlanWorkspaceOverviewBeforeFixture);
      case 'practice-answering':
      case 'practice-revealed':
      case 'practice-rated':
      case 'practice-montage':
        return renderPractice();
      case 'overview-updated':
        return renderWorkspace(reviewPlanWorkspaceOverviewAfterFixture);
      case 'improved-review':
        return renderJourney('sessionReview', PREP_IMPROVED_SESSION_REVIEW);
      case 'interview-ready':
        return renderJourney('devices');
      case 'interview-listening':
        return renderJourney('listening');
      case 'interview-streaming':
        return renderJourney('streaming');
      case 'interview-answered':
        return renderJourney('answered');
    }
  };

  return (
    <MemoryRouter>
      <div className="flex h-full min-h-0 flex-col bg-zinc-950 text-zinc-100">
      <div
        className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/8 px-3 py-2"
        data-prep-stage-bar
      >
        {PREP_STORY_STATES.map(state => (
          <button
            key={state}
            type="button"
            onClick={() => setStage(state)}
            className={[
              'rounded-md border px-2 py-1 text-[10px] transition-colors',
              state === stage
                ? 'border-sky-300/40 bg-sky-300/10 text-sky-100'
                : 'border-white/8 text-zinc-400 hover:bg-white/5',
            ].join(' ')}
          >
            {STAGE_LABELS[state]}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{renderStage()}</div>
      </div>
    </MemoryRouter>
  );
};
