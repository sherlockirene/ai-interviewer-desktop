// Intent handler mapping for InterviewApplicationService.

import type { AiRetryContext } from '../../types/InterviewApplicationTypes';
import type { InterviewCoordinator } from '../coordinator/core/interviewCoordinator';
import type { IntentExecutionHandlers } from './intentExecution';

/**
 * Builds intent handlers that forward to the coordinator.
 */
export const createInterviewIntentHandlers = (
  coordinator: InterviewCoordinator
): IntentExecutionHandlers => ({
  handleSttStart: () => coordinator.handleSttStart(),
  handleSttStop: () => coordinator.handleSttStop(),
  handleSttCommitWindow: () => coordinator.handleSttCommitWindow(),
  handleSttDebugRefineWindow: () => coordinator.handleSttDebugRefineWindow(),
  handleSttPreviewWindow: (input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => coordinator.handleSttPreviewWindow(input),
  handleResetStt: () => coordinator.handleResetStt(),
  handleClearSttTranscript: () => coordinator.handleClearSttTranscript(),
  handleToggleQuestionFormat: () => coordinator.handleToggleQuestionFormat(),
  handleSetPendingQuestion: (text: string, source: 'user') =>
    coordinator.handleSetPendingQuestion(text, source),
  handleAiRequest: (
    question: string,
    cardId?: string,
    aiInput?: import('lib/ai/types').AiQuestionInput,
    retryContext?: AiRetryContext
  ) => coordinator.handleAiRequest(question, cardId, aiInput, retryContext),
  handleAiCancel: () => coordinator.handleAiCancel(),
  handleResetAi: () => coordinator.handleResetAi(),
  handleAcceptPendingQuestion: (
    mode: 'create' | 'reuse',
    /** 中文：提交开始时捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ) => coordinator.handleAcceptPendingQuestion(mode, expectedTimestamp),
  handleDismissPendingQuestion: (
    /** 中文：提交开始时捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ) => coordinator.handleDismissPendingQuestion(expectedTimestamp),
  handlePreparePendingQuestionSend: (
    /** 中文：发送瞬间捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ) => coordinator.preparePendingQuestionForSend(expectedTimestamp),
  handleUndoSttAppend: () => coordinator.handleUndoSttAppend(),
  handleReset: () => coordinator.handleReset(),
  handleCreateCard: (questionText: string) =>
    coordinator.createCard(questionText),
  handleDeleteCard: (cardId: string) => coordinator.deleteCard(cardId),
  handleUpdateCard: (
    cardId: string,
    questionText?: string,
    answerText?: string
  ) => coordinator.updateCard(cardId, questionText, answerText),
  handleNavigatePrevCard: () => coordinator.navigatePrevCard(),
  handleNavigateNextCard: () => coordinator.navigateNextCard(),
  handleSelectCard: (cardId: string) => coordinator.selectCard(cardId),
});
