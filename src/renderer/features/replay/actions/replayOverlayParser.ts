// Parser helpers for replay overlay action dispatching.

import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';

export type ReplayOverlayActionKind =
  | 'navigation'
  | 'session_write'
  | 'ai'
  | 'pending'
  | 'playback'
  | 'reset'
  | 'unknown';

export const resolveReplayOverlayActionKind = (
  action: InterviewUserAction
): ReplayOverlayActionKind => {
  switch (action.type) {
    case 'SELECT_CARD':
    case 'NAVIGATE_PREV_CARD':
    case 'NAVIGATE_NEXT_CARD':
      return 'navigation';
    case 'UPDATE_CARD':
    case 'CREATE_CARD':
    case 'UPDATE_CANDIDATE_ANSWER':
    case 'GENERATE_CARD_REVIEW':
    case 'CANCEL_CARD_REVIEW':
    case 'GENERATE_SESSION_REVIEW':
    case 'CANCEL_REVIEW_GENERATION':
    case 'CONFIRM_NEXT_QUESTION_DRAFT':
    case 'REGENERATE_NEXT_QUESTION_DRAFT':
    case 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION':
    case 'SUBMIT_CAPTURE_DRAFT':
    case 'BIND_LOCAL_AUDIO_SEGMENT':
    case 'REBIND_UNBOUND_AUDIO_SEGMENT':
    case 'TRANSCRIBE_BOUND_AUDIO_SEGMENT':
    case 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT':
    case 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT':
    case 'CANCEL_BOUND_AUDIO_TRANSCRIPTION':
      return 'session_write';
    case 'PLAY_AUDIO_BINDING':
    case 'PAUSE_AUDIO_BINDING':
      return 'playback';
    case 'DELETE_AUDIO_BINDING':
    case 'DELETE_UNBOUND_AUDIO_SEGMENT':
      return 'session_write';
    case 'AI_REQUEST_ANSWER':
    case 'AI_CANCEL_ANSWER':
      return 'ai';
    case 'SET_PENDING_QUESTION':
    case 'SET_CAPTURE_DRAFT':
    case 'DISMISS_CAPTURE_DRAFT':
    case 'DISMISS_PENDING_QUESTION':
    case 'ACCEPT_PENDING_QUESTION':
      return 'pending';
    case 'RESET_AI':
    case 'RESET_ALL':
      return 'reset';
    default:
      return 'unknown';
  }
};
