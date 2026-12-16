import { useLayoutEffect, useRef } from 'react';
// E04 独立 Baseline：由本集阶段快照驱动真实面试舱布局，覆盖多题连续追问。
// 允许复用 MainScreenJourneyView 这类产品展示组件，但不复用 Journey Story 入口。
import { MemoryRouter } from 'react-router-dom';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import {
  type LiveInterviewGuidanceViewOptions,
  buildLiveInterviewGuidanceState,
  buildLiveInterviewGuidanceViewState,
} from './liveInterviewGuidanceFixtures';
import {
  LIVE_INTERVIEW_GUIDANCE_VIEW_MODE,
  type LiveInterviewGuidanceStage,
} from './liveInterviewGuidanceStages';
import { MainScreenJourneyView } from './liveInterviewRuntime';
import type { JourneyActions } from './liveInterviewRuntime';

const noop = () => undefined;

const NOOP_ACTIONS: JourneyActions = {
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

type LiveInterviewPainFlashDisplayState = Extract<
  LiveInterviewGuidanceStage,
  'pain-flash-1' | 'pain-flash-2' | 'pain-flash-3' | 'pain-flash-4'
>;

const PAIN_FLASH_COPY: Record<LiveInterviewPainFlashDisplayState, string> = {
  'pain-flash-1': '问题听清了，思路还没理顺。',
  'pain-flash-2': '刚开口，下一道追问又来了。',
  'pain-flash-3': '越着急，越容易漏掉关键点。',
  'pain-flash-4': '如果问题能实时整理成回答思路呢？',
};

const PAIN_FLASH_KEYWORDS: Record<LiveInterviewPainFlashDisplayState, string> =
  {
    'pain-flash-1': '没理顺',
    'pain-flash-2': '又来了',
    'pain-flash-3': '漏掉关键点',
    'pain-flash-4': '实时整理',
  };

const REVIEW_MARKER_INDEX: Partial<Record<LiveInterviewGuidanceStage, number>> =
  {
    'dock-review-q1': 0,
    'dock-review-q2': 1,
    'dock-review-q3': 2,
  };

export interface LiveInterviewGuidanceBaselineProps
  extends LiveInterviewGuidanceViewOptions {
  /** E04 自己声明的连续面试阶段。 */
  stage: LiveInterviewGuidanceStage;
  /** 宣传片在提词器/聚焦镜头时传入对应展示模式。 */
  viewMode?: TeleprompterViewMode;
}

/** E04 静态定格入口：同一场面试中顺序展示 Q1/Q2/Q3 与双音频证据。 */
export const LiveInterviewGuidanceBaseline = ({
  stage,
  viewMode,
  transcriptFraction,
  answerFraction,
  stateOverrides,
}: LiveInterviewGuidanceBaselineProps) => {
  const effectiveViewMode =
    viewMode ?? LIVE_INTERVIEW_GUIDANCE_VIEW_MODE[stage];
  const storyRootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const markerIndex = REVIEW_MARKER_INDEX[stage];
    if (markerIndex === undefined) return;
    const marker = storyRootRef.current?.querySelector<HTMLElement>(
      `[data-testid="dock-timeline-marker-${markerIndex}"]`
    );
    if (!marker) return;
    const rect = marker.getBoundingClientRect();
    marker.dispatchEvent(
      new MouseEvent('mousemove', {
        bubbles: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      })
    );
  }, [stage]);

  if (stage.startsWith('pain-flash-')) {
    const painStage = stage as LiveInterviewPainFlashDisplayState;
    const copy = PAIN_FLASH_COPY[painStage];
    const keyword = PAIN_FLASH_KEYWORDS[painStage];
    const [beforeKeyword, afterKeyword] = copy.split(keyword);

    return (
      <div
        ref={storyRootRef}
        data-video-story-root
        data-testid="e04-pain-flash"
        data-pain-flash-cue-id={painStage}
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-950 text-center text-zinc-100"
      >
        {painStage === 'pain-flash-4' ? (
          <div
            data-testid="e04-pain-flash-application"
            className="absolute bottom-[12%] left-[18%] right-[18%] top-[18%] border border-zinc-700/60 opacity-40"
          >
            <div className="h-8 border-b border-zinc-700/60" />
            <div className="mx-[8%] mt-[8%] h-2 w-[44%] bg-zinc-700/70" />
            <div className="mx-[8%] mt-4 h-2 w-[68%] bg-zinc-800/80" />
            <div className="mx-[8%] mt-4 h-2 w-[54%] bg-zinc-800/80" />
          </div>
        ) : null}
        <div className="relative z-10 max-w-[78%] text-[clamp(2rem,5vw,5.5rem)] font-semibold leading-tight tracking-[-0.06em]">
          <span>{beforeKeyword}</span>
          <span className="text-amber-300">{keyword}</span>
          <span>{afterKeyword}</span>
        </div>
      </div>
    );
  }

  const state = buildLiveInterviewGuidanceState(stage, stateOverrides);
  const viewState = buildLiveInterviewGuidanceViewState(stage, {
    transcriptFraction,
    answerFraction,
    stateOverrides,
  });

  return (
    <div ref={storyRootRef} data-video-story-root className="h-full w-full">
      <MemoryRouter>
        <MainScreenJourneyView
          state={state}
          viewState={viewState}
          viewMode={effectiveViewMode}
          isReplayListCollapsed={effectiveViewMode === 'focus'}
          showPhaseBar={false}
          actions={NOOP_ACTIONS}
          onViewModeChange={noop}
          onReplayListCollapsedChange={noop}
          onJumpToPhase={noop}
        />
      </MemoryRouter>
    </div>
  );
};
