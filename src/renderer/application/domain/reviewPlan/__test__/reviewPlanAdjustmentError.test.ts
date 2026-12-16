// 计划调整错误码的稳定化测试。
import { describe, expect, it } from 'vitest';
import { normalizeReviewPlanAdjustmentErrorCode } from '../reviewPlanAdjustmentError';

describe('normalizeReviewPlanAdjustmentErrorCode', () => {
  it('保留阶段为空的稳定业务错误码', () => {
    expect(
      normalizeReviewPlanAdjustmentErrorCode(
        new Error('review_plan_adjustment_empty_stages')
      )
    ).toBe('review_plan_adjustment_empty_stages');
  });
});
