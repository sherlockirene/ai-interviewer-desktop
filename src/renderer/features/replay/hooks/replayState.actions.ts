// Action helpers for replay screen hook.
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { PendingQuestion } from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewSessionUpdate } from 'shared/interview-replay/types';

export const appendSttFinalText = (input: {
  sttFinalText: string | null;
  lastFinalTextRef: MutableRefObject<string | null>;
  lastSttAppendSnapshotRef: MutableRefObject<PendingQuestion | undefined>;
  setPendingQuestion: Dispatch<SetStateAction<PendingQuestion | undefined>>;
}) => {
  const trimmed = input.sttFinalText?.trim() ?? '';
  if (!trimmed) {
    return;
  }
  if (input.lastFinalTextRef.current === trimmed) {
    return;
  }
  input.lastFinalTextRef.current = trimmed;
  input.setPendingQuestion(previous => {
    input.lastSttAppendSnapshotRef.current = previous;
    return {
      text: previous?.text ? `${previous.text}, ${trimmed}` : trimmed,
      source: 'stt',
      timestamp: Date.now(),
    };
  });
};

export const syncActiveReplayCard = (input: {
  cards: Array<{ cardId: string }>;
  activeCardId: string | null;
  /** 中文：动作层刚指定但可能尚未进入当前卡片快照的目标卡片。 */
  requestedActiveCardId?: string | null;
  setActiveCardId: Dispatch<SetStateAction<string | null>>;
}) => {
  if (input.requestedActiveCardId !== undefined) {
    if (input.requestedActiveCardId === null) {
      if (input.activeCardId !== null) {
        input.setActiveCardId(null);
      }
      return;
    }
    if (
      !input.cards.some(card => card.cardId === input.requestedActiveCardId)
    ) {
      return;
    }
    if (input.activeCardId !== input.requestedActiveCardId) {
      input.setActiveCardId(input.requestedActiveCardId);
    }
    return;
  }
  if (input.cards.length === 0) {
    input.setActiveCardId(null);
    return;
  }
  const hasActive = input.activeCardId
    ? input.cards.some(card => card.cardId === input.activeCardId)
    : false;
  if (!hasActive) {
    input.setActiveCardId(input.cards[input.cards.length - 1].cardId);
  }
};

export const updateSelectedSession = (input: {
  runtimeService: {
    getViewState: () => { selectedSessionId: string | null };
    updateSession: (
      sessionId: string,
      patch: InterviewSessionUpdate
    ) => Promise<void>;
  };
  patch: InterviewSessionUpdate;
}): Promise<void> => {
  const sessionId = input.runtimeService.getViewState().selectedSessionId;
  if (!sessionId) {
    return Promise.resolve();
  }
  return input.runtimeService.updateSession(sessionId, input.patch);
};

export const confirmReplayDelete = (input: {
  pendingDeleteIds: string[];
  runtimeService: {
    deleteSessions: (sessionIds: string[]) => Promise<boolean | undefined>;
  };
  setPendingDeleteIds: Dispatch<SetStateAction<string[]>>;
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
  setIsBulkMode: Dispatch<SetStateAction<boolean>>;
  setOpenMenuSessionId: Dispatch<SetStateAction<string | null>>;
}) => {
  if (input.pendingDeleteIds.length === 0) {
    return;
  }
  void input.runtimeService.deleteSessions(input.pendingDeleteIds).then(() => {
    input.setPendingDeleteIds([]);
    input.setSelectedSessionIds([]);
    input.setIsBulkMode(false);
    input.setOpenMenuSessionId(null);
  });
};
