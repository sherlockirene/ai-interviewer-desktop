// Dispatcher helpers for replay overlay simple actions.

import type {
  InterviewProductStatus,
  InterviewUserAction,
  PendingQuestion,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { CaptureDraft } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import type { InterviewReplayViewState } from
  'renderer/application/types/InterviewReplayTypes';
import { getAdjacentCardId } from '../replayOverlayUtils';

export type ReplayAction =
  | { type: 'SELECT_CARD'; cardId: string | null }
  | { type: 'NAVIGATE_PREV_CARD' }
  | { type: 'NAVIGATE_NEXT_CARD' }
  | { type: 'RESET_AI' }
  | { type: 'SET_PENDING_QUESTION'; text: string; source: 'user' }
  | {
      type: 'DISMISS_PENDING_QUESTION';
      /** 中文：可选的提交时 Pending 时间戳；不匹配当前草稿时忽略迟到清理。 */
      expectedTimestamp?: number;
    }
  | { type: 'RESET_ALL' };

export const dispatchReplayOverlaySimpleAction = (input: {
  action: ReplayAction | InterviewUserAction;
  viewState: InterviewReplayViewState;
  activeCardId: string | null;
  /** 中文：当前 Pending 草稿；用于校验异步动作是否仍属于同一次提交。 */
  pendingQuestion?: PendingQuestion;
  setActiveCardId: (value: string | null) => void;
  setPendingQuestion: (value: PendingQuestion | undefined) => void;
  clearSttAppendContext: () => void;
  resetTaskStateForCard: (cardId: string) => void;
  setCaptureDraft?: (value: CaptureDraft | undefined) => void;
  setErrorStatus: (value: InterviewProductStatus | null) => void;
  setErrorStatusForCard: (
    cardId: string,
    value: InterviewProductStatus | null
  ) => void;
}): boolean => {
  const { action } = input;
  switch (action.type) {
    case 'SELECT_CARD': {
      input.setActiveCardId(action.cardId);
      return true;
    }
    case 'NAVIGATE_PREV_CARD': {
      const nextId = getAdjacentCardId({
        cards: input.viewState.cards,
        activeCardId: input.activeCardId,
        direction: 'prev',
      });
      if (nextId) {
        input.setActiveCardId(nextId);
      }
      return true;
    }
    case 'NAVIGATE_NEXT_CARD': {
      const nextId = getAdjacentCardId({
        cards: input.viewState.cards,
        activeCardId: input.activeCardId,
        direction: 'next',
      });
      if (nextId) {
        input.setActiveCardId(nextId);
      }
      return true;
    }
    case 'RESET_AI': {
      if (input.activeCardId) {
        input.resetTaskStateForCard(input.activeCardId);
        input.setErrorStatusForCard(input.activeCardId, null);
      }
      input.setErrorStatus(null);
      return true;
    }
    case 'SET_PENDING_QUESTION': {
      input.clearSttAppendContext();
      input.setPendingQuestion({
        text: action.text,
        source: action.source,
        timestamp: Date.now(),
      });
      return true;
    }
    case 'DISMISS_PENDING_QUESTION': {
      if (
        action.expectedTimestamp !== undefined &&
        input.pendingQuestion?.timestamp !== action.expectedTimestamp
      ) {
        return true;
      }
      input.setPendingQuestion(undefined);
      return true;
    }
    case 'SET_CAPTURE_DRAFT': {
      input.setCaptureDraft?.(action.draft);
      return true;
    }
    case 'DISMISS_CAPTURE_DRAFT': {
      input.setCaptureDraft?.(undefined);
      return true;
    }
    case 'RESET_ALL': {
      input.setPendingQuestion(undefined);
      input.setCaptureDraft?.(undefined);
      if (input.activeCardId) {
        input.resetTaskStateForCard(input.activeCardId);
        input.setErrorStatusForCard(input.activeCardId, null);
      }
      input.setErrorStatus(null);
      return true;
    }
    default:
      return false;
  }
};
