import { describe, expect, it, vi } from 'vitest';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { loadReviewPlanProgress } from '../ReviewPlanProgressLoader';

describe('loadReviewPlanProgress', () => {
  it('按卡片去重读取事实并隔离当前计划版本的考试结果', async () => {
    const bundle = {
      plan: { id: 'plan-1' },
      version: { id: 'version-1' },
      cards: [
        { cardId: 'card-1' },
        { cardId: 'card-1' },
        { cardId: 'card-2' },
      ],
    } as ReviewPlanVersionBundle;
    const facade = {
      listPracticeAttempts: vi.fn(async (cardId: string) =>
        cardId === 'card-1'
          ? [
              {
                id: 'attempt-1',
                cardId,
                planId: 'plan-1',
                status: 'completed',
                aiReviewArtifactId: 'review-1',
                audioBindings: [],
                cardSnapshot: {},
                startedAt: 1,
              },
            ]
          : []
      ),
      getArtifact: vi.fn(async () => ({
        id: 'review-1',
        kind: 'attempt_review',
        payload: { status: 'ready', scoreProfile: { totalScore: 88 } },
        inputFingerprint: 'hash',
        createdAt: 2,
      })),
      listCardMemoryStates: vi.fn(async () => [
        { cardId: 'card-1', state: 'review' },
      ]),
      listCardReviewLogs: vi.fn(async () => [
        { id: 'log-1', cardId: 'card-1', attemptId: 'attempt-1' },
      ]),
      listExamResults: vi.fn(async () => [
        {
          id: 'exam-old-version',
          planVersionId: 'version-old',
          attemptedCardIds: ['card-1'],
          passedCardIds: ['card-1'],
          failedCardIds: [],
          passRate: 1,
          minimumPassRate: 0.8,
          passed: true,
          completedAt: 2,
        },
        {
          id: 'exam-1',
          planVersionId: 'version-1',
          attemptedCardIds: ['card-1'],
          passedCardIds: ['card-1'],
          failedCardIds: [],
          passRate: 1,
          minimumPassRate: 0.8,
          passed: true,
          completedAt: 3,
        },
      ]),
    } as unknown as ReviewPlanFacade;

    const result = await loadReviewPlanProgress(facade, [bundle]);

    expect(facade.listPracticeAttempts).toHaveBeenCalledTimes(2);
    expect(facade.listCardMemoryStates).toHaveBeenCalledWith([
      'card-1',
      'card-2',
    ]);
    expect(facade.listCardReviewLogs).toHaveBeenCalledWith([
      'card-1',
      'card-2',
    ]);
    expect(facade.listExamResults).toHaveBeenCalledWith('plan-1');
    expect(result.attempts).toHaveLength(1);
    expect(result.reviewsByAttemptId['attempt-1']).toMatchObject({
      status: 'ready',
      scoreProfile: { totalScore: 88 },
    });
    expect(result.memoryStates).toEqual([
      expect.objectContaining({ cardId: 'card-1', state: 'review' }),
    ]);
    expect(result.reviewLogs).toEqual([
      expect.objectContaining({ attemptId: 'attempt-1' }),
    ]);
    expect(result.examResultsByPlanId).toEqual({
      'plan-1': [expect.objectContaining({ id: 'exam-1', passed: true })],
    });
  });
});
