// interviewActionHandlers routes user actions to the service handlers.
import type {
  AiRetryContext,
  InterviewUserAction,
} from '../types/InterviewApplicationTypes';

export type InterviewActionContext = {
  handleSttStart: () => Promise<void>;
  handleSttStop: () => Promise<void>;
  handleSttCommitWindow?: () => Promise<void>;
  handleSttDebugRefineWindow?: () => Promise<void>;
  handleSttPreviewWindow?: (input?: {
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

export const dispatchUserAction = async (
  context: InterviewActionContext,
  action: InterviewUserAction
): Promise<void> => {
  switch (action.type) {
    case 'STT_START':
      await context.handleSttStart();
      return;
    case 'STT_STOP':
      await context.handleSttStop();
      return;
    case 'STT_WINDOW_COMMIT':
      await context.handleSttCommitWindow?.();
      return;
    case 'STT_WINDOW_DEBUG_REFINE':
      await context.handleSttDebugRefineWindow?.();
      return;
    case 'STT_WINDOW_PREVIEW':
      await context.handleSttPreviewWindow?.(
        action.mode === undefined && action.startSeconds === undefined
          ? undefined
          : {
              mode: action.mode,
              startSeconds: action.startSeconds,
            }
      );
      return;
    case 'RESET_STT':
      await context.handleResetStt();
      return;
    case 'CLEAR_STT_TRANSCRIPT':
      await context.handleClearSttTranscript();
      return;
    case 'TOGGLE_QUESTION_FORMAT':
      context.handleToggleQuestionFormat();
      return;
    case 'CAPTURE_SCREENSHOT_FOR_QUESTION':
      return;
    case 'SET_PENDING_QUESTION':
      context.handleSetPendingQuestion(action.text, action.source);
      return;
    case 'AI_REQUEST_ANSWER':
      await context.handleAiRequest(
        action.question,
        action.cardId,
        action.aiInput,
        action.retryContext
      );
      return;
    case 'AI_CANCEL_ANSWER':
      context.handleAiCancel();
      return;
    case 'RESET_AI':
      context.handleResetAi();
      return;
    case 'ACCEPT_PENDING_QUESTION':
      if (action.expectedTimestamp === undefined) {
        context.handleAcceptPendingQuestion(action.mode ?? 'create');
      } else {
        context.handleAcceptPendingQuestion(
          action.mode ?? 'create',
          action.expectedTimestamp
        );
      }
      return;
    case 'DISMISS_PENDING_QUESTION':
      if (action.expectedTimestamp === undefined) {
        context.handleDismissPendingQuestion();
      } else {
        context.handleDismissPendingQuestion(action.expectedTimestamp);
      }
      return;
    case 'PREPARE_PENDING_QUESTION_SEND':
      if (action.expectedTimestamp === undefined) {
        await context.handlePreparePendingQuestionSend();
      } else {
        await context.handlePreparePendingQuestionSend(
          action.expectedTimestamp
        );
      }
      return;
    case 'UNDO_STT_APPEND':
      context.handleUndoSttAppend();
      return;
    case 'RESET_ALL':
      await context.handleReset();
      return;
    case 'CREATE_CARD':
      context.handleCreateCard(action.questionText);
      return;
    case 'DELETE_CARD':
      context.handleDeleteCard(action.cardId);
      return;
    case 'UPDATE_CARD':
      context.handleUpdateCard(
        action.cardId,
        action.questionText,
        action.answerText
      );
      return;
    case 'NAVIGATE_PREV_CARD':
      context.handleNavigatePrevCard();
      return;
    case 'NAVIGATE_NEXT_CARD':
      context.handleNavigateNextCard();
      return;
    case 'SELECT_CARD':
      context.handleSelectCard(action.cardId);
      return;
    case 'UPDATE_CANDIDATE_ANSWER':
    case 'GENERATE_CARD_REVIEW':
    case 'CANCEL_CARD_REVIEW':
    case 'GENERATE_SESSION_REVIEW':
    case 'CANCEL_REVIEW_GENERATION':
    case 'CONFIRM_NEXT_QUESTION_DRAFT':
    case 'REGENERATE_NEXT_QUESTION_DRAFT':
    case 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION':
    case 'SET_INTERVIEW_MODE':
    case 'SET_CAPTURE_DRAFT':
    case 'DISMISS_CAPTURE_DRAFT':
    case 'SUBMIT_CAPTURE_DRAFT':
    case 'BIND_LOCAL_AUDIO_SEGMENT':
    case 'REBIND_UNBOUND_AUDIO_SEGMENT':
    case 'PLAY_AUDIO_BINDING':
    case 'PAUSE_AUDIO_BINDING':
    case 'DELETE_AUDIO_BINDING':
    case 'DELETE_UNBOUND_AUDIO_SEGMENT':
    case 'DISCARD_REPLAY_AUDIO_EVIDENCE':
    case 'TRANSCRIBE_BOUND_AUDIO_SEGMENT':
    case 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT':
    case 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT':
    case 'CANCEL_BOUND_AUDIO_TRANSCRIPTION':
      return;
    default: {
      const exhaustiveCheck: never = action;
      void exhaustiveCheck;
    }
  }
};
