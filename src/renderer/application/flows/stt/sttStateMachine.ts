// STT State Machine - Centralized state transition rules and state definitions.

export type SttStateStatus = 'idle' | 'listening';

export type SttState = {
  status: SttStateStatus;
  finalText?: string | null;
  partialText?: string | undefined;
  formattedFinalText?: string | undefined;
  questionDisplayMode?: 'raw' | 'formatted';
  windowDurationSec?: number;
  windowBufferedSec?: number;
  commitInFlight?: boolean;
  commitFailed?: boolean;
  lastCommitAt?: number;
};

// Loose state type for compatibility with controller getState()
export type SttStateLike = {
  status: string;
  finalText?: string | null;
  commitInFlight?: boolean;
  windowBufferedSec?: number;
};

// State transition events
type SttStateEvent =
  | { type: 'START' }
  | { type: 'STOP' }
  | { type: 'RESET' }
  | { type: 'CLEAR_TRANSCRIPT' }
  | { type: 'COMMIT_WINDOW' }
  | { type: 'DEBUG_REFINE_WINDOW' }
  | { type: 'PREVIEW_WINDOW' }
  | { type: 'ERROR' };

// Transition guard results
export type SttTransitionResult =
  | { allowed: true; nextState: SttStateStatus }
  | { allowed: false; reason: SttTransitionBlockedReason };

export type SttTransitionBlockedReason =
  | 'already_in_target_state'
  | 'not_listening'
  | 'commit_in_flight'
  | 'unknown_error';

/**
 * Checks if the current state allows starting listening.
 */
export const canStartListening = (state: SttStateLike): SttTransitionResult => {
  if (state.status === 'listening') {
    return { allowed: false, reason: 'already_in_target_state' };
  }
  return { allowed: true, nextState: 'listening' };
};

/**
 * Checks if the current state allows stopping listening.
 */
export const canStopListening = (state: SttStateLike): SttTransitionResult => {
  if (state.status === 'idle') {
    return { allowed: false, reason: 'already_in_target_state' };
  }
  return { allowed: true, nextState: 'idle' };
};

/**
 * Checks if the current state allows resetting.
 * Reset is always allowed, transitions to idle.
 */
export const canReset = (state: SttStateLike): SttTransitionResult => {
  return { allowed: true, nextState: 'idle' };
};

/**
 * Checks if the current state allows clearing transcript.
 * Clear transcript preserves the current status.
 */
export const canClearTranscript = (
  state: SttStateLike
): SttTransitionResult => {
  return { allowed: true, nextState: state.status as SttStateStatus };
};

/**
 * Checks if the current state allows committing window.
 * Requires listening state and no commit in flight.
 */
export const canCommitWindow = (state: SttStateLike): SttTransitionResult => {
  if (state.status !== 'listening') {
    return { allowed: false, reason: 'not_listening' };
  }
  if (state.commitInFlight) {
    return { allowed: false, reason: 'commit_in_flight' };
  }
  return { allowed: true, nextState: 'listening' };
};

/**
 * Checks if the current state allows debug refine window operation.
 * Requires listening state.
 */
export const canDebugRefineWindow = (
  state: SttStateLike
): SttTransitionResult => {
  if (state.status !== 'listening') {
    return { allowed: false, reason: 'not_listening' };
  }
  return { allowed: true, nextState: 'listening' };
};

/**
 * Checks if the current state allows preview window operation.
 * Requires listening state.
 */
export const canPreviewWindow = (state: SttStateLike): SttTransitionResult => {
  if (state.status !== 'listening') {
    return { allowed: false, reason: 'not_listening' };
  }
  return { allowed: true, nextState: 'listening' };
};

/**
 * State transition lookup table for all STT operations.
 * Maps operation names to their guard functions.
 */
export const sttStateTransitions = {
  startListening: canStartListening,
  stopListening: canStopListening,
  reset: canReset,
  clearTranscript: canClearTranscript,
  commitWindow: canCommitWindow,
  debugRefineWindow: canDebugRefineWindow,
  previewWindow: canPreviewWindow,
} as const;

export type SttStateOperation = keyof typeof sttStateTransitions;

/**
 * Validates if a state transition is allowed for the given operation.
 * Returns the transition result with guard logic applied.
 */
export const validateSttTransition = (
  operation: SttStateOperation,
  state: SttStateLike
): SttTransitionResult => {
  const guard = sttStateTransitions[operation];
  return guard(state);
};

/**
 * Utility to check if a transition is allowed without getting details.
 */
export const isSttTransitionAllowed = (
  operation: SttStateOperation,
  state: SttStateLike
): boolean => {
  return validateSttTransition(operation, state).allowed;
};

/**
 * Initial idle state factory.
 */
export const createInitialSttState = (): SttState => ({
  status: 'idle',
  questionDisplayMode: 'raw',
});
