// Rule-only intent evaluation for state transitions (no side effects).
import type {
  AnswerViewModel,
  InterviewUserAction,
  PendingQuestion,
} from '../types/InterviewApplicationTypes';

export type IntentRuleDecision = 'allowed' | 'ignored';

export type IntentRuleReason =
  | 'stt_already_listening'
  | 'stt_already_idle'
  | 'missing_format_candidate'
  | 'empty_question'
  | 'ai_generating'
  | 'ai_not_generating'
  | 'missing_pending_question'
  | 'empty_question_text'
  | 'card_not_found'
  | 'at_first_card'
  | 'at_last_card'
  | 'empty_card_list';

export type IntentRuleState = {
  stt: {
    status: 'idle' | 'listening';
    partialText?: string;
    finalText?: string;
    formattedFinalText?: string;
  };
  ai: {
    status:
      | 'idle'
      | 'requesting'
      | 'streaming'
      | 'completed'
      | 'stopped'
      | 'failed';
    /** 中文：当前正在生成的卡片；用于只拦截同一卡片的重复提交。 */
    cardId?: string;
  };
  card: {
    questionText: string;
    answer?: AnswerViewModel | null;
  };
  pendingQuestion?: PendingQuestion;
};

export type IntentStateTransition = {
  stt?: {
    status?: 'idle' | 'listening';
    clearPartial?: boolean;
    clearFinal?: boolean;
    clearFormatted?: boolean;
    toggleQuestionFormat?: boolean;
  };
  ai?: {
    status?: 'idle' | 'requesting';
  };
  card?: {
    clearAnswer?: boolean;
  };
  cards?: {
    navigatePrev?: boolean;
    navigateNext?: boolean;
    selectCard?: { cardId: string };
  };
};

export type IntentRuleResult = {
  decision: IntentRuleDecision;
  reason?: IntentRuleReason;
  transition: IntentStateTransition;
};

const allowed = (transition: IntentStateTransition): IntentRuleResult => ({
  decision: 'allowed',
  transition,
});

const ignored = (reason: IntentRuleReason): IntentRuleResult => ({
  decision: 'ignored',
  reason,
  transition: {},
});

/**
 * Evaluates intent rules and returns the allowed/ignored decision plus
 * the declared state transition (rule-only, no side effects).
 */
export const evaluateIntentRule = (
  action: InterviewUserAction,
  state: IntentRuleState
): IntentRuleResult => {
  switch (action.type) {
    case 'STT_START':
      if (state.stt.status !== 'idle') {
        return ignored('stt_already_listening');
      }
      return allowed({ stt: { status: 'listening' } });
    case 'STT_STOP':
      if (state.stt.status !== 'listening') {
        return allowed({});
      }
      return allowed({ stt: { status: 'idle' } });
    case 'STT_WINDOW_COMMIT':
      if (state.stt.status !== 'listening') {
        return ignored('stt_already_idle');
      }
      return allowed({});
    case 'STT_WINDOW_DEBUG_REFINE':
      if (state.stt.status !== 'listening') {
        return ignored('stt_already_idle');
      }
      return allowed({});
    case 'STT_WINDOW_PREVIEW':
      if (state.stt.status !== 'listening') {
        return ignored('stt_already_idle');
      }
      return allowed({});
    case 'RESET_STT':
      return allowed({
        stt: {
          status: 'idle',
          clearPartial: true,
          clearFinal: true,
          clearFormatted: true,
        },
      });
    case 'CLEAR_STT_TRANSCRIPT':
      return allowed({
        stt: {
          clearPartial: true,
          clearFinal: true,
          clearFormatted: true,
        },
      });
    case 'TOGGLE_QUESTION_FORMAT':
      if (!state.stt.finalText || !state.stt.formattedFinalText) {
        return ignored('missing_format_candidate');
      }
      return allowed({ stt: { toggleQuestionFormat: true } });
    case 'CAPTURE_SCREENSHOT_FOR_QUESTION':
      return allowed({});
    case 'SET_PENDING_QUESTION':
      return allowed({});
    case 'AI_REQUEST_ANSWER': {
      const hasQuestion = state.card.questionText.trim().length > 0;
      const isSttListening = state.stt.status === 'listening';
      // Allow empty question when STT is listening (commit will provide text)
      if (!hasQuestion && !isSttListening) {
        return ignored('empty_question');
      }
      const isAiGenerating =
        state.ai.status === 'streaming' || state.ai.status === 'requesting';
      const targetsCurrentRequest =
        action.cardId !== undefined &&
        state.ai.cardId !== undefined &&
        action.cardId === state.ai.cardId;
      if (isAiGenerating && targetsCurrentRequest) {
        return ignored('ai_generating');
      }
      return allowed({ ai: { status: 'requesting' } });
    }
    case 'AI_CANCEL_ANSWER':
      if (state.ai.status !== 'streaming' && state.ai.status !== 'requesting') {
        return ignored('ai_not_generating');
      }
      return allowed({ ai: { status: 'idle' } });
    case 'RESET_AI':
      return allowed({
        ai: { status: 'idle' },
        card: { clearAnswer: true },
      });
    case 'RESET_ALL':
      return allowed({
        stt: {
          status: 'idle',
          clearPartial: true,
          clearFinal: true,
          clearFormatted: true,
        },
        ai: { status: 'idle' },
        card: { clearAnswer: true },
      });
    case 'ACCEPT_PENDING_QUESTION':
      if (!state.pendingQuestion) {
        return ignored('missing_pending_question');
      }
      return allowed({});
    case 'DISMISS_PENDING_QUESTION':
      return allowed({});
    case 'PREPARE_PENDING_QUESTION_SEND':
      return allowed({});
    case 'UNDO_STT_APPEND':
      return allowed({
        stt: {
          clearPartial: true,
          clearFinal: true,
          clearFormatted: true,
        },
      });
    case 'CREATE_CARD': {
      const hasQuestionText = action.questionText.trim().length > 0;
      if (!hasQuestionText) {
        return ignored('empty_question_text');
      }
      return allowed({});
    }
    case 'DELETE_CARD':
      return allowed({});
    case 'UPDATE_CARD':
      return allowed({});
    case 'NAVIGATE_PREV_CARD':
      return allowed({ cards: { navigatePrev: true } });
    case 'NAVIGATE_NEXT_CARD':
      return allowed({ cards: { navigateNext: true } });
    case 'SELECT_CARD':
      return allowed({ cards: { selectCard: { cardId: action.cardId } } });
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
      return allowed({});
    default: {
      const exhaustiveCheck: never = action;
      return exhaustiveCheck;
    }
  }
};
