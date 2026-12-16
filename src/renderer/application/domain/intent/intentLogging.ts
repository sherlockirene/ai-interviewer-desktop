// intentLogging provides shared logging helpers for intent handling.
import type { Logger } from 'lib/logger/Logger';
import type { IntentRuleResult } from '../../state/interviewIntentRules';
import type {
  InterviewUserAction,
  InterviewViewState,
} from '../../types/InterviewApplicationTypes';

type LogState = {
  sttStatus: InterviewViewState['stt']['status'];
  aiStatus: InterviewViewState['ai']['status'];
  questionDisplayMode: 'raw' | 'formatted';
  hasPartial: boolean;
  hasFinal: boolean;
  hasFormatted: boolean;
};

const toLogState = (viewState: InterviewViewState): LogState => ({
  sttStatus: viewState.stt.status,
  aiStatus: viewState.ai.status,
  questionDisplayMode: viewState.stt.questionDisplayMode ?? 'raw',
  hasPartial: Boolean(viewState.stt.partialText),
  hasFinal: Boolean(viewState.stt.finalText),
  hasFormatted: Boolean(viewState.stt.formattedFinalText),
});

const hasStateChanged = (prev: LogState, next: LogState): boolean =>
  prev.sttStatus !== next.sttStatus ||
  prev.aiStatus !== next.aiStatus ||
  prev.questionDisplayMode !== next.questionDisplayMode ||
  prev.hasPartial !== next.hasPartial ||
  prev.hasFinal !== next.hasFinal ||
  prev.hasFormatted !== next.hasFormatted;

/**
 * Logs the received intent and current status snapshot.
 */
export const logIntentReceived = (
  logger: Logger,
  action: InterviewUserAction,
  viewState: InterviewViewState
): void => {
  logger.info('intent_received', {
    intent: action.type,
    sttStatus: viewState.stt.status,
    aiStatus: viewState.ai.status,
  });
};

/**
 * Logs ignored intents with a reason.
 */
export const logIgnoredIntent = (
  logger: Logger,
  action: InterviewUserAction,
  ruleResult: IntentRuleResult,
  viewState: InterviewViewState
): void => {
  logger.info('ignored_intent', {
    intent: action.type,
    reason: ruleResult.reason ?? 'unknown',
    sttStatus: viewState.stt.status,
    aiStatus: viewState.ai.status,
  });
};

/**
 * Logs state transition snapshots for accepted intents.
 */
export const logStateTransition = (
  logger: Logger,
  action: InterviewUserAction,
  prevViewState: InterviewViewState,
  nextViewState: InterviewViewState
): void => {
  const prevLogState = toLogState(prevViewState);
  const nextLogState = toLogState(nextViewState);
  if (!hasStateChanged(prevLogState, nextLogState)) {
    return;
  }
  logger.info('state_transition', {
    intent: action.type,
    from: prevLogState,
    to: nextLogState,
  });
};
