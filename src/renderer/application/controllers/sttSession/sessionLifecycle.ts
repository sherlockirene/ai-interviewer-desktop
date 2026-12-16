// STT session lifecycle state builders.
import type { SttState } from '../../types/InterviewApplicationTypes';

export const buildListeningState = (state: SttState): SttState => {
  return {
    status: 'listening',
    ...(state.operation ? { operation: state.operation } : {}),
    ...(state.finalText ? { finalText: state.finalText } : {}),
    ...(state.formattedFinalText
      ? { formattedFinalText: state.formattedFinalText }
      : {}),
    questionDisplayMode: state.questionDisplayMode ?? 'raw',
    ...(typeof state.windowDurationSec === 'number'
      ? { windowDurationSec: state.windowDurationSec }
      : {}),
    ...(typeof state.windowBufferedSec === 'number'
      ? { windowBufferedSec: state.windowBufferedSec }
      : {}),
    ...(typeof state.commitInFlight === 'boolean'
      ? { commitInFlight: state.commitInFlight }
      : {}),
    ...(typeof state.commitFailed === 'boolean'
      ? { commitFailed: state.commitFailed }
      : {}),
    ...(typeof state.lastCommitAt === 'number'
      ? { lastCommitAt: state.lastCommitAt }
      : {}),
  };
};

export const buildIdleState = (state: SttState): SttState => {
  return {
    status: 'idle',
    ...(state.operation ? { operation: state.operation } : {}),
    questionDisplayMode: 'raw',
    ...(typeof state.windowDurationSec === 'number'
      ? { windowDurationSec: state.windowDurationSec }
      : {}),
    ...(typeof state.windowBufferedSec === 'number'
      ? { windowBufferedSec: 0 }
      : {}),
    ...(typeof state.commitInFlight === 'boolean'
      ? { commitInFlight: state.commitInFlight }
      : {}),
    ...(typeof state.commitFailed === 'boolean'
      ? { commitFailed: state.commitFailed }
      : {}),
    ...(typeof state.lastCommitAt === 'number'
      ? { lastCommitAt: state.lastCommitAt }
      : {}),
  };
};

export const buildListeningPartialState = (
  state: SttState,
  partialText: string | undefined
): SttState => {
  return {
    status: 'listening',
    ...(state.operation ? { operation: state.operation } : {}),
    partialText,
    ...(state.finalText ? { finalText: state.finalText } : {}),
    ...(state.formattedFinalText
      ? { formattedFinalText: state.formattedFinalText }
      : {}),
    questionDisplayMode: state.questionDisplayMode ?? 'raw',
    ...(typeof state.windowDurationSec === 'number'
      ? { windowDurationSec: state.windowDurationSec }
      : {}),
    ...(typeof state.windowBufferedSec === 'number'
      ? { windowBufferedSec: state.windowBufferedSec }
      : {}),
    ...(typeof state.commitInFlight === 'boolean'
      ? { commitInFlight: state.commitInFlight }
      : {}),
    ...(typeof state.commitFailed === 'boolean'
      ? { commitFailed: state.commitFailed }
      : {}),
    ...(typeof state.lastCommitAt === 'number'
      ? { lastCommitAt: state.lastCommitAt }
      : {}),
  };
};

export const buildListeningFinalState = (
  state: SttState,
  finalText: string,
  partialText: string | undefined
): SttState => {
  return {
    status: 'listening',
    ...(state.operation ? { operation: state.operation } : {}),
    partialText,
    ...(finalText ? { finalText } : {}),
    ...(state.formattedFinalText
      ? { formattedFinalText: state.formattedFinalText }
      : {}),
    questionDisplayMode: state.questionDisplayMode ?? 'raw',
    ...(typeof state.windowDurationSec === 'number'
      ? { windowDurationSec: state.windowDurationSec }
      : {}),
    ...(typeof state.windowBufferedSec === 'number'
      ? { windowBufferedSec: state.windowBufferedSec }
      : {}),
    ...(typeof state.commitInFlight === 'boolean'
      ? { commitInFlight: state.commitInFlight }
      : {}),
    ...(typeof state.commitFailed === 'boolean'
      ? { commitFailed: state.commitFailed }
      : {}),
    ...(typeof state.lastCommitAt === 'number'
      ? { lastCommitAt: state.lastCommitAt }
      : {}),
  };
};

export const buildResetState = (state: SttState): SttState => {
  return {
    status: 'idle',
    ...(state.operation ? { operation: state.operation } : {}),
    questionDisplayMode: 'raw',
    ...(typeof state.windowDurationSec === 'number'
      ? { windowDurationSec: state.windowDurationSec }
      : {}),
    ...(typeof state.windowBufferedSec === 'number'
      ? { windowBufferedSec: 0 }
      : {}),
    ...(typeof state.commitInFlight === 'boolean'
      ? { commitInFlight: false }
      : {}),
    ...(typeof state.commitFailed === 'boolean' ? { commitFailed: false } : {}),
  };
};

export const buildClearTranscriptState = (state: SttState): SttState => {
  return {
    status: state.status,
    ...(state.operation ? { operation: state.operation } : {}),
    questionDisplayMode: 'raw',
    ...(typeof state.windowDurationSec === 'number'
      ? { windowDurationSec: state.windowDurationSec }
      : {}),
    ...(typeof state.windowBufferedSec === 'number'
      ? { windowBufferedSec: 0 }
      : {}),
    ...(typeof state.commitInFlight === 'boolean'
      ? { commitInFlight: false }
      : {}),
    ...(typeof state.commitFailed === 'boolean' ? { commitFailed: false } : {}),
    ...(typeof state.lastCommitAt === 'number'
      ? { lastCommitAt: state.lastCommitAt }
      : {}),
  };
};
