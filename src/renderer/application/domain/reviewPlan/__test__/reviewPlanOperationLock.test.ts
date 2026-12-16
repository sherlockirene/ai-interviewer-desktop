import { describe, expect, it } from 'vitest';
import {
  acquireReviewPlanOperation,
  releaseReviewPlanOperation,
} from '../reviewPlanOperationLock';

describe('reviewPlanOperationLock', () => {
  it('同一计划同时只允许一个后台 AI 操作占用锁', () => {
    expect(acquireReviewPlanOperation('plan-lock', 'diagnosis')).toBe(true);
    expect(acquireReviewPlanOperation('plan-lock', 'adjustment')).toBe(false);

    releaseReviewPlanOperation('plan-lock');

    expect(acquireReviewPlanOperation('plan-lock', 'adjustment')).toBe(true);
    releaseReviewPlanOperation('plan-lock');
  });

  it('不同计划可以并行占用各自的锁', () => {
    expect(acquireReviewPlanOperation('plan-a', 'diagnosis')).toBe(true);
    expect(acquireReviewPlanOperation('plan-b', 'diagnosis')).toBe(true);

    releaseReviewPlanOperation('plan-a');
    releaseReviewPlanOperation('plan-b');
  });
});
