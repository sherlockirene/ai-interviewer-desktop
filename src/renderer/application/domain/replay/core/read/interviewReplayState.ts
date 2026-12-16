// Interview replay state store and subscriptions.

import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import type { BoundAudioTranscriptionState } from '../../audioBindings';

export type ReplayViewStateListener = (
  viewState: InterviewReplayViewState
) => void;

export type ReplayStateStore = {
  getViewState: () => InterviewReplayViewState;
  setViewState: (
    patch:
      | Partial<InterviewReplayViewState>
      | ((prev: InterviewReplayViewState) => Partial<InterviewReplayViewState>)
  ) => void;
  subscribe: (listener: ReplayViewStateListener) => () => void;
};

/**
 * Creates a replay view state store with subscription support.
 */
export const createReplayStateStore = (): ReplayStateStore => {
  let viewState = createInitialViewState();
  const listeners = new Set<ReplayViewStateListener>();

  const setViewState = (
    patch:
      | Partial<InterviewReplayViewState>
      | ((prev: InterviewReplayViewState) => Partial<InterviewReplayViewState>)
  ) => {
    const resolvedPatch =
      typeof patch === 'function' ? patch(viewState) : patch;
    viewState = { ...viewState, ...resolvedPatch };
    for (const listener of listeners) {
      listener(viewState);
    }
  };

  const subscribe = (listener: ReplayViewStateListener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    getViewState: () => viewState,
    setViewState,
    subscribe,
  };
};

const createInitialViewState = (): InterviewReplayViewState => ({
  status: 'idle',
  sessions: [],
  selectedSessionId: null,
  selectedSession: null,
  cards: [],
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  activeCardDetail: null,
  activeCardDetailStatus: 'idle',
  cardsStatus: 'idle',
  reviewStatus: 'idle',
  reviewProgress: undefined,
  firstQuestionStatus: 'idle',
  firstQuestionErrorMessage: undefined,
  boundAudioTranscription: {
    status: 'idle',
    completedSegments: 0,
    totalSegments: 0,
  } satisfies BoundAudioTranscriptionState,
  sessionQuery: '',
  cardQuery: '',
  errorMessage: undefined,
});
