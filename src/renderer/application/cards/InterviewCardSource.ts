// Card source contract for fetching card snapshots.

import type { InterviewCardSnapshot } from './InterviewCardSnapshot';

/**
 * Read-only access to card snapshots.
 */
export interface InterviewCardSource {
  getAll(): InterviewCardSnapshot[];
  getById(cardId: string): InterviewCardSnapshot | undefined;
}

/**
 * Mutable card source with active card management.
 */
export interface MutableInterviewCardSource extends InterviewCardSource {
  upsert(snapshot: InterviewCardSnapshot): void;
  reset(): void;
  getActiveCardId(): string | null;
  setActiveCardId(cardId: string | null): void;
  removeCard(cardId: string): void;
}
