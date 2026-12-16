// 复习计划持久化行映射的版本隔离测试。
import { describe, expect, it } from 'vitest';
import { mapReviewPlanExamResult } from '../reviewPlanStoreMappers';

describe('mapReviewPlanExamResult', () => {
  it('读取考试结果时保留所属计划版本，避免结果跨版本串用', () => {
    const mapped = mapReviewPlanExamResult({
      id: 'exam-v1',
      planId: 'plan-1',
      planVersionId: 'version-1',
      resultJson: JSON.stringify({
        id: 'exam-v1',
        attemptedCardIds: ['card-1'],
        passedCardIds: ['card-1'],
        failedCardIds: [],
        passRate: 1,
        minimumPassRate: 0.8,
        passed: true,
        completedAt: 10,
      }),
      completedAt: 10,
    });

    expect(mapped).toMatchObject({
      id: 'exam-v1',
      planVersionId: 'version-1',
    });
  });
});
