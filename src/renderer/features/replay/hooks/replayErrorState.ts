// Helpers for session-scoped replay error state keyed by card id.

import type { InterviewProductStatus } from
  'renderer/application/types/InterviewApplicationTypes';

export type ReplayErrorStateMap = Record<string, InterviewProductStatus>;

/**
 * Returns the error status for the active replay card.
 */
export const getReplayCardErrorStatus = (
  errorStatusByCardId: ReplayErrorStateMap,
  activeCardId: string | null
): InterviewProductStatus | null => {
  if (!activeCardId) {
    return null;
  }
  return errorStatusByCardId[activeCardId] ?? null;
};
