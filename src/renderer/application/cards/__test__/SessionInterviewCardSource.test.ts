// Unit tests for session card source and repository.

import { describe, expect, it } from 'vitest';

import type { InterviewCardSnapshot } from '../InterviewCardSnapshot';
import { SessionInterviewCardRepository } from '../SessionInterviewCardRepository';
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

describe('SessionInterviewCardSource', () => {
  it('returns snapshots ordered by createdAt', () => {
    const source = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'card-2', createdAt: 2 }),
      createSnapshot({ cardId: 'card-1', createdAt: 1 }),
    ]);

    expect(source.getAll().map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
  });

  it('retrieves snapshots by id', () => {
    const snapshot = createSnapshot({ cardId: 'card-3', createdAt: 3 });
    const source = new SessionInterviewCardSource([snapshot]);

    expect(source.getById('card-3')).toEqual(snapshot);
    expect(source.getById('missing')).toBeUndefined();
  });

  it('upserts and preserves createdAt ordering', () => {
    const source = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'card-1', createdAt: 1 }),
      createSnapshot({ cardId: 'card-2', createdAt: 2 }),
    ]);

    source.upsert(createSnapshot({ cardId: 'card-1', createdAt: 3 }));

    expect(source.getAll().map(item => item.cardId)).toEqual([
      'card-2',
      'card-1',
    ]);
  });

  it('resets stored snapshots', () => {
    const source = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'card-1' }),
    ]);

    source.reset();

    expect(source.getAll()).toEqual([]);
  });
});

describe('SessionInterviewCardRepository', () => {
  it('returns cards before a target card id', () => {
    const source = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'card-1', createdAt: 1 }),
      createSnapshot({ cardId: 'card-2', createdAt: 2 }),
      createSnapshot({ cardId: 'card-3', createdAt: 3 }),
    ]);
    const repo = new SessionInterviewCardRepository(source);

    expect(repo.getBefore('card-3', 2).map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
  });

  it('returns empty when target is missing or limit is zero', () => {
    const source = new SessionInterviewCardSource([
      createSnapshot({ cardId: 'card-1', createdAt: 1 }),
    ]);
    const repo = new SessionInterviewCardRepository(source);

    expect(repo.getBefore('card-2', 1)).toEqual([]);
    expect(repo.getBefore('card-1', 0)).toEqual([]);
  });
});
