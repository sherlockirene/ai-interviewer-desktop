// Session-backed repository for card snapshots.

import type { InterviewCardRepository } from './InterviewCardRepository';
import type { InterviewCardSnapshot } from './InterviewCardSnapshot';
import type { MutableInterviewCardSource } from './InterviewCardSource';
import { SessionInterviewCardSource } from './SessionInterviewCardSource';

/**
 * Repository that reads from the session in-memory card source.
 */
export class SessionInterviewCardRepository implements InterviewCardRepository {
  private readonly source: MutableInterviewCardSource;

  constructor(
    source: MutableInterviewCardSource = new SessionInterviewCardSource()
  ) {
    this.source = source;
  }

  public getAll(): InterviewCardSnapshot[] {
    return this.source.getAll();
  }

  public getById(cardId: string): InterviewCardSnapshot | undefined {
    return this.source.getById(cardId);
  }

  public getBefore(cardId: string, limit: number): InterviewCardSnapshot[] {
    if (limit <= 0) {
      return [];
    }

    const all = this.source.getAll();
    const index = all.findIndex(snapshot => snapshot.cardId === cardId);
    if (index <= 0) {
      return [];
    }

    const start = Math.max(index - limit, 0);
    return all.slice(start, index);
  }

  public getActiveCardId(): string | null {
    return this.source.getActiveCardId();
  }

  public setActiveCardId(cardId: string | null): void {
    this.source.setActiveCardId(cardId);
  }

  public removeCard(cardId: string): void {
    this.source.removeCard(cardId);
  }
}
