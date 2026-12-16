import { describe, expect, it } from 'vitest';
import type { ReviewPlanExamResult } from 'shared/review-plan/types';
import { settleReviewPlanExam } from '../ReviewPlanExamSettlement';
import { selectReviewPlanVersionExamResults } from '../ReviewPlanTrainingPathEvaluator';

describe('ReviewPlanTrainingPath module boundaries', () => {
  it('评估模块只保留当前版本及旧格式考试记录', () => {
    const current: ReviewPlanExamResult = {
      id: 'current',
      planVersionId: 'version-1',
      attemptedCardIds: ['card-1'],
      passedCardIds: ['card-1'],
      failedCardIds: [],
      passRate: 1,
      minimumPassRate: 0.8,
      passed: true,
      completedAt: 20,
    };
    const other: ReviewPlanExamResult = {
      ...current,
      id: 'other',
      planVersionId: 'version-2',
    };
    const legacy = { ...current, id: 'legacy', planVersionId: undefined };

    expect(
      selectReviewPlanVersionExamResults(
        [other, legacy, current],
        'version-1'
      )
    ).toEqual([legacy, current]);
  });

  it('考试结算模块按逐卡结果计算通过率和高优先级门槛', () => {
    expect(
      settleReviewPlanExam({
        examId: 'exam-1',
        completedAt: 30,
        examCardIds: ['card-1', 'card-2'],
        planCardIds: ['card-1', 'card-2'],
        highPriorityCardIds: ['card-1'],
        minimumPassRate: 0.5,
        results: [
          { cardId: 'card-1', passed: true },
          { cardId: 'card-2', passed: false },
        ],
      })
    ).toMatchObject({
      passedCardIds: ['card-1'],
      failedCardIds: ['card-2'],
      passRate: 0.5,
      passed: true,
    });
  });
});
