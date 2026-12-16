// Selection state helpers for replay screen hook.
import type { Dispatch, SetStateAction } from 'react';

export const toggleBulkMode = (input: {
  setIsBulkMode: Dispatch<SetStateAction<boolean>>;
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
  setPendingDeleteIds: Dispatch<SetStateAction<string[]>>;
  setOpenMenuSessionId: Dispatch<SetStateAction<string | null>>;
}) => {
  input.setIsBulkMode(value => {
    const nextValue = !value;
    if (!nextValue) {
      input.setSelectedSessionIds([]);
      input.setPendingDeleteIds([]);
    }
    if (nextValue) {
      input.setOpenMenuSessionId(null);
    }
    return nextValue;
  });
};

export const toggleSessionSelection = (input: {
  sessionId: string;
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
}) => {
  input.setSelectedSessionIds(previous =>
    previous.includes(input.sessionId)
      ? previous.filter(id => id !== input.sessionId)
      : [...previous, input.sessionId]
  );
};

export const syncBulkSelectionWithSessions = (input: {
  isBulkMode: boolean;
  sessionIds: string[];
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
}) => {
  if (!input.isBulkMode) {
    return;
  }
  input.setSelectedSessionIds(previous =>
    previous.filter(id => input.sessionIds.includes(id))
  );
};
