// E05 可交互原型：独立阶段条串起遗憾、训练、失败回退和再次通过。
import 'renderer/pages/ReviewPracticeQuestionFirst.css';
import { type Dispatch, type SetStateAction, useState } from 'react';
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
import {
  getReviewTrainingExamPracticeFixture,
  reviewTrainingExamPracticeSessionCardCount,
} from './fixtures/reviewTrainingExamFixtures';
import {
  REVIEW_TRAINING_EXAM_STAGES,
  type ReviewTrainingExamPracticePhase,
  type ReviewTrainingExamPracticeState,
  type ReviewTrainingExamStage,
  type ReviewTrainingExamState,
} from './reviewTrainingExamStates';

const STAGE_LABELS: Record<ReviewTrainingExamStage, string> = {
  'interview-regret': '① 面试后的遗憾',
  'training-path': '② 训练路径',
  'today-review': '③ 开始今日复习',
  'baseline-practice': '④ 基线摸底',
  'focused-reinforcement': '⑤ 重点强化',
  'exam-ready': '⑥ 模拟考试准备',
  'exam-in-progress': '⑦ 模拟考试进行中',
  'exam-failed': '⑧ 首次未达标',
  'weakness-reinforcement': '⑨ 新薄弱点',
  'exam-passed': '⑩ 再次通过',
  'training-complete': '⑪ 训练路径完成',
};

interface ReviewTrainingExamView {
  stateId: ReviewTrainingExamState;
  practicePhase?: ReviewTrainingExamPracticePhase;
  practiceCardIndex?: number;
}

type SetReviewTrainingExamView = Dispatch<
  SetStateAction<ReviewTrainingExamView>
>;

const NAVIGATION_STAGE_BY_STATE: Record<
  ReviewTrainingExamState,
  ReviewTrainingExamStage
> = {
  'interview-regret': 'interview-regret',
  'training-path': 'training-path',
  'today-review': 'today-review',
  'baseline-practice': 'baseline-practice',
  'focused-reinforcement': 'focused-reinforcement',
  'reinforcement-practice': 'focused-reinforcement',
  'exam-ready': 'exam-ready',
  'exam-in-progress': 'exam-in-progress',
  'exam-failed': 'exam-failed',
  'weakness-reinforcement': 'weakness-reinforcement',
  'weakness-practice': 'weakness-reinforcement',
  'exam-ready-retry': 'exam-ready',
  'exam-in-progress-retry': 'exam-in-progress',
  'exam-passed': 'exam-passed',
  'training-complete': 'training-complete',
};

const noop = (..._args: unknown[]) => undefined;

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

const practiceActionsFor = (
  stateId: ReviewTrainingExamPracticeState,
  cardIndex: number,
  setView: SetReviewTrainingExamView
) => ({
  onAnswerChange: noop,
  onSelectDevice: noop,
  onToggleCapture: noop,
  onSubmitBufferedAudio: noop,
  onRetrySpeechAvailability: noop,
  onAudioAction: noop,
  onSetGenerateAiReview: noop,
  onRevealReference: () => {
    setView(current => ({ ...current, practicePhase: 'revealed' }));
  },
  onSelectAttempt: noop,
  onRetryAttemptReview: noop,
  onSelectRating: () => {
    setView(current => ({ ...current, practicePhase: 'rated' }));
  },
  onSubmitAndAdvance: () => {
    const currentPractice = getReviewTrainingExamPracticeFixture(
      stateId,
      'rated',
      1,
      cardIndex
    );
    const queueProgress = currentPractice?.practice.queueProgress;
    const sessionCardCount =
      reviewTrainingExamPracticeSessionCardCount(stateId);
    if (queueProgress && cardIndex + 1 < sessionCardCount) {
      setView(current => ({
        ...current,
        practiceCardIndex: cardIndex + 1,
        practicePhase: undefined,
      }));
      return;
    }

    const nextState: Partial<
      Record<ReviewTrainingExamState, ReviewTrainingExamState>
    > = {
      'baseline-practice': 'focused-reinforcement',
      'reinforcement-practice': 'exam-ready',
      'exam-in-progress': 'exam-failed',
      'weakness-practice': 'exam-ready-retry',
      'exam-in-progress-retry': 'exam-passed',
    };
    const next = nextState[stateId];
    if (next) {
      setView({ stateId: next });
    }
  },
  onPausePractice: noop,
});

const renderOverview = (
  overview: NonNullable<
    (typeof REVIEW_TRAINING_EXAM_FIXTURES)[ReviewTrainingExamState]['overview']
  >,
  stateId: ReviewTrainingExamState,
  setView: SetReviewTrainingExamView
) => (
  <ReviewPlanWorkspaceShell
    library={reviewTrainingExamLibraryFixture}
    overview={
      <ReviewPlanOverview
        model={overview}
        viewState={buildReviewPlanOverviewViewState({ model: overview })}
        showPlanSwitcher={false}
        onSelectPlan={noop}
        onOpenCard={noop}
        onStartReview={() => {
          const nextState: Partial<
            Record<ReviewTrainingExamState, ReviewTrainingExamState>
          > = {
            'training-path': 'today-review',
            'today-review': 'baseline-practice',
            'focused-reinforcement': 'reinforcement-practice',
            'exam-ready': 'exam-in-progress',
            'exam-failed': 'weakness-reinforcement',
            'weakness-reinforcement': 'weakness-practice',
            'exam-ready-retry': 'exam-in-progress-retry',
          };
          const next = nextState[stateId];
          if (next) {
            setView({ stateId: next });
          }
        }}
      />
    }
    {...workspaceActions}
  />
);

const renderPractice = (
  stateId: ReviewTrainingExamState,
  practiceModeLabel: string,
  practicePhase: ReviewTrainingExamPracticePhase | undefined,
  practiceCardIndex: number,
  setView: SetReviewTrainingExamView
) => {
  const fixture = REVIEW_TRAINING_EXAM_FIXTURES[stateId];
  const growth =
    getReviewTrainingExamPracticeFixture(
      stateId,
      practicePhase,
      undefined,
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
      onReturnToOverview={() => setView({ stateId: 'training-path' })}
      practiceLayout="question-first"
    >
      <CardGrowthDetail
        model={growth}
        interactionMode="practice"
        showSessionHeader={false}
        {...practiceActionsFor(
          stateId as ReviewTrainingExamPracticeState,
          practiceCardIndex,
          setView
        )}
      />
    </ReviewPracticePageShell>
  );
};

/** E05 专属可交互阶段条；不复用 E02 的状态枚举或阶段导航。 */
export const ReviewTrainingExamInteractive = () => {
  const [view, setView] = useState<ReviewTrainingExamView>({
    stateId: 'interview-regret',
  });
  const { stateId, practicePhase, practiceCardIndex = 0 } = view;
  const fixture = REVIEW_TRAINING_EXAM_FIXTURES[stateId];
  const content =
    fixture.kind === 'overview'
      ? fixture.overview
        ? renderOverview(fixture.overview, stateId, setView)
        : null
      : fixture.practiceModeLabel
        ? renderPractice(
            stateId,
            fixture.practiceModeLabel,
            practicePhase,
            practiceCardIndex,
            setView
          )
        : null;

  return (
    <ThemeScope
      preferences={{ mode: 'dark', accent: 'blue' }}
      className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
    >
      <div
        className="flex h-full w-full flex-col overflow-hidden"
        data-review-training-exam-interactive
      >
        <nav
          aria-label="E05 复习到模拟考试阶段导航"
          className="relative z-[60] flex shrink-0 flex-wrap items-center gap-1 border-b border-white/8 bg-zinc-950/92 px-3 py-2"
        >
          {REVIEW_TRAINING_EXAM_STAGES.map(id => (
            <button
              className={`rounded-md px-2.5 py-1.5 text-[10px] transition-colors ${
                id === NAVIGATION_STAGE_BY_STATE[stateId]
                  ? 'bg-sky-300/12 text-sky-100'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              data-review-training-exam-stage={id}
              key={id}
              onClick={() => setView({ stateId: id })}
              type="button"
            >
              {STAGE_LABELS[id]}
            </button>
          ))}
        </nav>
        <MemoryRouter>
          <div className="min-h-0 flex-1">{content}</div>
        </MemoryRouter>
      </div>
    </ThemeScope>
  );
};
