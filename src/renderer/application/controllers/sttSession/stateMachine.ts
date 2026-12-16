// stateMachine bridges STT session lifecycle state transitions.
export {
  buildClearTranscriptState,
  buildIdleState,
  buildListeningFinalState,
  buildListeningPartialState,
  buildListeningState,
  buildResetState,
} from './sessionLifecycle';
