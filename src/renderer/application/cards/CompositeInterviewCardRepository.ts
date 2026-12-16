// Composite repository for aggregating card sources.

import type { InterviewCardRepository } from './InterviewCardRepository';
import type { InterviewCardSnapshot } from './InterviewCardSnapshot';
import type { InterviewCardSource } from './InterviewCardSource';
import type { MutableInterviewCardSource } from './InterviewCardSource';

/**
 * Repository that merges history and session sources.
 */
export class CompositeInterviewCardRepository
  implements InterviewCardRepository
{
  private readonly historySource?: InterviewCardSource;
  private readonly sessionSource: InterviewCardSource;

  constructor(config: {
    historySource?: InterviewCardSource;
    sessionSource: InterviewCardSource;
  }) {
    this.historySource = config.historySource;
    this.sessionSource = config.sessionSource;
  }

  private assertMutableSessionSource(): MutableInterviewCardSource {
    const isMutable =
      'getActiveCardId' in this.sessionSource &&
      'setActiveCardId' in this.sessionSource;
    if (!isMutable) {
      throw new Error(
        'SessionInterviewCardSource must implement MutableInterviewCardSource'
      );
    }
    return this.sessionSource as MutableInterviewCardSource;
  }

  public getAll(): InterviewCardSnapshot[] {
    const history = this.historySource?.getAll() ?? [];
    const session = this.sessionSource.getAll();
    const combined: Array<{
      origin: 'history' | 'session';
      item: InterviewCardSnapshot;
    }> = [];

    for (const item of history) {
      combined.push({ origin: 'history', item });
    }
    for (const item of session) {
      combined.push({ origin: 'session', item });
    }

    combined.sort((a, b) => {
      if (a.item.createdAt !== b.item.createdAt) {
        return a.item.createdAt - b.item.createdAt;
      }
      if (a.origin === b.origin) {
        return 0;
      }
      return a.origin === 'history' ? -1 : 1;
    });

    return combined.map(entry => entry.item);
  }

  public getById(cardId: string): InterviewCardSnapshot | undefined {
    const history = this.historySource?.getById(cardId);
    if (history) {
      return history;
    }
    return this.sessionSource.getById(cardId);
  }

  public getBefore(cardId: string, limit: number): InterviewCardSnapshot[] {
    if (limit <= 0) {
      return [];
    }

    const all = this.getAll();
    const index = all.findIndex(snapshot => snapshot.cardId === cardId);
    if (index <= 0) {
      return [];
    }

    const start = Math.max(index - limit, 0);
    return all.slice(start, index);
  }

  public getActiveCardId(): string | null {
    const mutable = this.assertMutableSessionSource();
    return mutable.getActiveCardId();
  }

  public setActiveCardId(cardId: string | null): void {
    const mutable = this.assertMutableSessionSource();
    mutable.setActiveCardId(cardId);
  }

  public removeCard(cardId: string): void {
    const mutable = this.assertMutableSessionSource();
    mutable.removeCard(cardId);
  }
}
