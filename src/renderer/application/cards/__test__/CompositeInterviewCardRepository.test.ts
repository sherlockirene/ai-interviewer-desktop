// Unit tests for composite interview card repository.

import { describe, expect, it } from 'vitest';

import { CompositeInterviewCardRepository } from '../CompositeInterviewCardRepository';
import type { InterviewCardSnapshot } from '../InterviewCardSnapshot';
import { SessionInterviewCardSource } from '../SessionInterviewCardSource';

const createSnapshot = (
  overrides: Partial<InterviewCardSnapshot>
): InterviewCardSnapshot => ({
  cardId: 'card-1',
  questionText: 'Question',
  summary: overrides.summary ?? overrides.answerText,
  createdAt: 1,
  ...overrides,
});

describe('CompositeInterviewCardRepository', () => {
  it('falls back to session-only behavior when history is missing', () => {
    const sessionSource = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'card-2', createdAt: 2 }),
      createSnapshot({ cardId: 'card-1', createdAt: 1 }),
    ]);
    const repo = new CompositeInterviewCardRepository({ sessionSource });

    expect(repo.getAll().map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
  });

  it('orders history before session when createdAt matches', () => {
    const historySource = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'history-1', createdAt: 1 }),
      createSnapshot({ cardId: 'history-2', createdAt: 3 }),
    ]);
    const sessionSource = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'session-1', createdAt: 1 }),
      createSnapshot({ cardId: 'session-2', createdAt: 2 }),
    ]);
    const repo = new CompositeInterviewCardRepository({
      historySource,
      sessionSource,
    });

    expect(repo.getAll().map(item => item.cardId)).toEqual([
      'history-1',
      'session-1',
      'session-2',
      'history-2',
    ]);
  });

  it('returns the correct items before a target card in mixed sources', () => {
    const historySource = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'history-1', createdAt: 1 }),
      createSnapshot({ cardId: 'history-2', createdAt: 2 }),
    ]);
    const sessionSource = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'session-1', createdAt: 3 }),
      createSnapshot({ cardId: 'session-2', createdAt: 4 }),
    ]);
    const repo = new CompositeInterviewCardRepository({
      historySource,
      sessionSource,
    });

    expect(repo.getBefore('session-2', 3).map(item => item.cardId)).toEqual([
      'history-1',
      'history-2',
      'session-1',
    ]);
  });
});
