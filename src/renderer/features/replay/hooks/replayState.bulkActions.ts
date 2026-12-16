// Bulk selection action helpers for replay state hook.

import type { Dispatch, SetStateAction } from 'react';

export const selectAllSessions = (input: {
  sessionIds: string[];
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
}) => {
  input.setSelectedSessionIds(input.sessionIds);
};

export const clearSelection = (input: {
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
}) => {
  input.setSelectedSessionIds([]);
};

export const openSessionMenu = (input: {
  sessionId: string;
  setOpenMenuSessionId: Dispatch<SetStateAction<string | null>>;
}) => {
  input.setOpenMenuSessionId(input.sessionId);
};

export const closeSessionMenu = (input: {
  setOpenMenuSessionId: Dispatch<SetStateAction<string | null>>;
}) => {
  input.setOpenMenuSessionId(null);
};

export const requestDeleteSessions = (input: {
  sessionIds: string[];
  setPendingDeleteIds: Dispatch<SetStateAction<string[]>>;
  setOpenMenuSessionId: Dispatch<SetStateAction<string | null>>;
}) => {
  input.setPendingDeleteIds(input.sessionIds);
  if (input.sessionIds.length !== 1) {
    input.setOpenMenuSessionId(null);
  }
};

export const cancelDeleteSessions = (input: {
  setPendingDeleteIds: Dispatch<SetStateAction<string[]>>;
  setOpenMenuSessionId: Dispatch<SetStateAction<string | null>>;
}) => {
  input.setPendingDeleteIds([]);
  input.setOpenMenuSessionId(null);
};
