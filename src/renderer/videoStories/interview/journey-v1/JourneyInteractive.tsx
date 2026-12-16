import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import { MainScreenJourneyView } from './MainScreenJourneyView';
import type { JourneyActions } from './state';
import { usePrototypeJourney } from './usePrototypeJourney';

/**
 * Journey v1 的可交互原型：顶部阶段条 + 真实状态机（usePrototypeJourney），
 * 供人工点击走完整流程。与静态定格 JourneyBaseline 并列，是本剧集给「人看」
 * 的那条 story。
 */
export const JourneyInteractive = () => {
  const {
    state,
    viewState,
    applyPhase,
    onSubmitResumeExtract,
    onSubmitJobExtract,
    onToggleStt,
    onGetAnswer,
    onUpdateCandidateAnswer,
    handleOverlayAction,
    onGenerateSessionReview,
    onCancelReviewGeneration,
    onRemoteDeviceSelect,
    onLocalEnabledChange,
    onLocalDeviceChange,
    onQuickControlsCollapsedChange,
    onContextCollapsedChange,
  } = usePrototypeJourney();
  const [viewMode, setViewMode] = useState<TeleprompterViewMode>('standard');
  const [isReplayListCollapsed, setReplayListCollapsed] = useState(false);

  const actions: JourneyActions = {
    onSubmitResumeExtract,
    onSubmitJobExtract,
    onToggleStt,
    onGetAnswer,
    onUpdateCandidateAnswer,
    handleOverlayAction,
    onGenerateSessionReview,
    onCancelReviewGeneration,
    onRemoteDeviceSelect,
    onLocalEnabledChange,
    onLocalDeviceChange,
    onQuickControlsCollapsedChange,
    onContextCollapsedChange,
  };

  return (
    <MemoryRouter>
      <MainScreenJourneyView
        state={state}
        viewState={viewState}
        viewMode={viewMode}
        isReplayListCollapsed={isReplayListCollapsed}
        showPhaseBar
        actions={actions}
        onViewModeChange={setViewMode}
        onReplayListCollapsedChange={setReplayListCollapsed}
        onJumpToPhase={applyPhase}
      />
    </MemoryRouter>
  );
};
