import {
  type IntentRuleResult,
  type IntentRuleState,
  evaluateIntentRule,
} from '../../state/interviewIntentRules';
// intentExecution orchestrates intent rule evaluation and dispatch.
import type {
  AiRetryContext,
  AnswerViewModel,
  InterviewUserAction,
  InterviewViewState,
} from '../../types/InterviewApplicationTypes';
import { dispatchInterviewIntent } from './interviewIntentDispatcher';

export type IntentExecutionHandlers = {
  handleSttStart: () => Promise<void>;
  handleSttStop: () => Promise<void>;
  handleSttCommitWindow: () => Promise<void>;
  handleSttDebugRefineWindow: () => Promise<void>;
  handleSttPreviewWindow: (input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => Promise<void>;
  handleResetStt: () => Promise<void>;
  handleClearSttTranscript: () => Promise<void>;
  handleToggleQuestionFormat: () => void;
  handleSetPendingQuestion: (text: string, source: 'user') => void;
  handleAiRequest: (
    question: string,
    cardId?: string,
    aiInput?: import('lib/ai/types').AiQuestionInput,
    retryContext?: AiRetryContext
  ) => Promise<void>;
  handleAiCancel: () => void;
  handleResetAi: () => void;
  handleAcceptPendingQuestion: (
    mode: 'create' | 'reuse',
    /** 中文：提交开始时捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ) => void;
  handleDismissPendingQuestion: (
    /** 中文：提交开始时捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ) => void;
  handlePreparePendingQuestionSend: (
    /** 中文：发送瞬间捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ) => Promise<void>;
  handleUndoSttAppend: () => void;
  handleReset: () => Promise<void>;
  handleCreateCard: (questionText: string) => void;
  handleDeleteCard: (cardId: string) => void;
  handleUpdateCard: (
    cardId: string,
    questionText?: string,
    answerText?: string
  ) => void;
  handleNavigatePrevCard: () => void;
  handleNavigateNextCard: () => void;
  handleSelectCard: (cardId: string) => void;
};

export type IntentExecutionCallbacks = {
  onIntentReceived: (
    action: InterviewUserAction,
    viewState: InterviewViewState
  ) => void;
  onIntentIgnored: (
    action: InterviewUserAction,
    result: IntentRuleResult,
    viewState: InterviewViewState
  ) => void;
  onStateTransition: (
    action: InterviewUserAction,
    prevViewState: InterviewViewState,
    nextViewState: InterviewViewState
  ) => void;
};

const buildRuleState = (
  action: InterviewUserAction,
  viewState: InterviewViewState
): IntentRuleState => {
  const aiState = viewState.ai;
  const questionText =
    'question' in action && typeof action.question === 'string'
      ? action.question
      : aiState.status !== 'idle'
        ? aiState.question
        : '';

  // Extract answer based on AiAnswerState status and convert to AnswerViewModel
  const answer: AnswerViewModel | null =
    (aiState.status === 'completed' || aiState.status === 'stopped') &&
    aiState.answer
      ? {
          summary: aiState.answer.summary,
          keyPoints: aiState.answer.keyPoints,
          explanation: aiState.answer.explanation,
          reasoning: aiState.answer.reasoning,
          usage: aiState.answer.usage
            ? {
                input: aiState.answer.usage.inputQuantity ?? 0,
                output: aiState.answer.usage.outputQuantity ?? 0,
              }
            : undefined,
          provider: aiState.answer.provider,
        }
      : null;

  return {
    stt: {
      status: viewState.stt.status,
      partialText: viewState.stt.partialText,
      finalText: viewState.stt.finalText,
      formattedFinalText: viewState.stt.formattedFinalText,
    },
    ai: {
      status: aiState.status,
      /** 中文：把当前请求卡片身份传给规则层，仅用于同卡片重复提交判断。 */
      ...(aiState.status !== 'idle' && aiState.cardId
        ? { cardId: aiState.cardId }
        : {}),
    },
    card: {
      questionText,
      answer,
    },
    pendingQuestion: viewState.pendingQuestion,
  };
};

/**
 * Evaluates rules and dispatches a user action, including logging hooks.
 */
export const executeUserAction = async (
  action: InterviewUserAction,
  prevViewState: InterviewViewState,
  handlers: IntentExecutionHandlers,
  callbacks: IntentExecutionCallbacks,
  getViewState: () => InterviewViewState
): Promise<IntentRuleResult> => {
  const ruleState = buildRuleState(action, prevViewState);
  const ruleResult = evaluateIntentRule(action, ruleState);
  callbacks.onIntentReceived(action, prevViewState);
  if (ruleResult.decision === 'ignored') {
    callbacks.onIntentIgnored(action, ruleResult, prevViewState);
    return ruleResult;
  }
  await dispatchInterviewIntent(handlers, action, ruleResult);
  callbacks.onStateTransition(action, prevViewState, getViewState());
  return ruleResult;
};
