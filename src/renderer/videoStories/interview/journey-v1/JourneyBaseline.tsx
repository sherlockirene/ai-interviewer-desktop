import { MemoryRouter } from 'react-router-dom';
import { MainScreenJourneyView } from './MainScreenJourneyView';
import type { JourneyActions, JourneyPhase } from './state';
import { buildJourneyVideoState, buildJourneyViewState } from './state';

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

export interface JourneyBaselineProps {
  stateId: JourneyPhase;
}

/** Journey v1 的静态、确定性产品画面；无定时器和真实交互。 */
export const JourneyBaseline = ({ stateId }: JourneyBaselineProps) => {
  const state = buildJourneyVideoState(stateId);
  return (
    <MemoryRouter>
      <MainScreenJourneyView
        state={state}
        viewState={buildJourneyViewState(state)}
        viewMode="standard"
        isReplayListCollapsed={false}
        showPhaseBar={false}
        actions={NOOP_ACTIONS}
        onViewModeChange={noop}
        onReplayListCollapsedChange={noop}
        onJumpToPhase={noop}
      />
    </MemoryRouter>
  );
};
