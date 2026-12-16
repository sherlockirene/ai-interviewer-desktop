// In-memory card source for the active interview session.

import type { InterviewCardSnapshot } from './InterviewCardSnapshot';
import type { MutableInterviewCardSource } from './InterviewCardSource';

/**
 * Session-scoped source that stores card snapshots in memory.
 */
export class SessionInterviewCardSource implements MutableInterviewCardSource {
  private snapshots: InterviewCardSnapshot[];

  constructor(initialSnapshots: InterviewCardSnapshot[] = []) {
    this.snapshots = sortSnapshots(initialSnapshots);
  }

  public getAll(): InterviewCardSnapshot[] {
    return [...this.snapshots];
  }

  public getById(cardId: string): InterviewCardSnapshot | undefined {
    for (const snapshot of this.snapshots) {
      if (snapshot.cardId === cardId) {
        return snapshot;
      }
    }
    return undefined;
  }

  /**
   * Gets cards before the specified card ID.
   */
  public getBefore(cardId: string, limit: number): InterviewCardSnapshot[] {
    const index = this.snapshots.findIndex(s => s.cardId === cardId);
    if (index < 0) {
      return [];
    }
    return this.snapshots.slice(0, index).slice(-limit);
  }

  /**
   * Adds or replaces a snapshot in the current session.
   */
  public upsert(snapshot: InterviewCardSnapshot): void {
    const next: InterviewCardSnapshot[] = [];
    for (const item of this.snapshots) {
      if (item.cardId !== snapshot.cardId) {
        next.push(item);
      }
    }
    next.push(snapshot);
    this.snapshots = sortSnapshots(next);
  }

  /**
   * Clears all stored snapshots for the session.
   */
  public reset(): void {
    this.snapshots = [];
  }

  /**
   * Gets the currently active card ID.
   */
  public getActiveCardId(): string | null {
    return this.activeCardId;
  }

  /**
   * Sets the currently active card ID.
   */
  public setActiveCardId(cardId: string | null): void {
    this.activeCardId = cardId;
  }

  public removeCard(cardId: string): void {
    this.snapshots = this.snapshots.filter(
      snapshot => snapshot.cardId !== cardId
    );
    if (this.activeCardId === cardId) {
      this.activeCardId = null;
    }
  }

  private activeCardId: string | null = null;
}

const sortSnapshots = (snapshots: InterviewCardSnapshot[]) => {
  const next = [...snapshots];
  next.sort((a, b) => a.createdAt - b.createdAt);
  return next;
};
