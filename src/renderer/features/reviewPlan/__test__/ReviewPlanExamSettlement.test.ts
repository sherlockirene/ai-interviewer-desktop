import { describe, expect, it, vi } from 'vitest';
import type {
  PracticeAttempt,
  ReviewPlanExamResult,
} from 'shared/review-plan/types';
import { settleAndSaveReviewPlanExam } from '../reviewPlanExamSettlement';

const createExamAttempt = (
  cardId: string,
  selfRating: PracticeAttempt['selfRating'],
  completedAt: number
): PracticeAttempt => ({
  id: `attempt:${cardId}:${completedAt}`,
  cardId,
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'exam',
  selfRating,
  audioBindings: [],
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `question:${cardId}`,
    capturedAt: completedAt,
  },
  status: 'completed',
  startedAt: completedAt - 1,
  completedAt,
});

describe('settleAndSaveReviewPlanExam', () => {
  it('统一读取本次考试记录并保存结算结果', async () => {
    const attempts = [
      createExamAttempt('card-1', 'good', 120),
      createExamAttempt('card-2', 'again', 120),
    ];
    const saveExamResult = vi.fn(
      async (
        _planId: string,
        _versionId: string,
        result: ReviewPlanExamResult
      ) => result
    );
    const facade = {
      listPracticeAttempts: vi.fn(async (cardId: string) =>
        attempts.filter(attempt => attempt.cardId === cardId)
      ),
      listExamResults: vi.fn(async () => []),
      saveExamResult,
    };

    const result = await settleAndSaveReviewPlanExam({
      facade,
      planId: 'plan-1',
      planVersionId: 'version-1',
      examId: 'exam-1',
      completedAt: 200,
      sessionStartedAt: 100,
      examCardIds: ['card-1', 'card-2'],
      planCardIds: ['card-1', 'card-2'],
      highPriorityCardIds: [],
    });

    expect(facade.listPracticeAttempts).toHaveBeenCalledWith('card-1');
    expect(facade.listPracticeAttempts).toHaveBeenCalledWith('card-2');
    expect(saveExamResult).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      id: 'exam-1',
      attemptedCardIds: ['card-1', 'card-2'],
      passedCardIds: ['card-1'],
      failedCardIds: ['card-2'],
      passed: false,
    });
  });
});
