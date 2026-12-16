import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import { mapReviewPlanGenerationJobToOverview } from '../reviewPlanGenerationOverviewMapper';

describe('mapReviewPlanGenerationJobToOverview', () => {
  it('计划版本保存失败时明确显示未保存而不是普通生成失败', () => {
    const model = mapReviewPlanGenerationJobToOverview({
      job: {
        id: 'job-persistence-failed',
        requestId: 'request-persistence-failed',
        planId: 'plan-persistence-failed',
        destination: { kind: 'new_plan' },
        cards: [],
        status: 'failed',
        attempt: 1,
        missingLabels: [],
        errorCode: 'review_plan_generation_persistence_failed',
        createdAt: 1,
        updatedAt: 2,
      },
      title: '系统设计补强',
      goal: '补齐失败恢复和证据表达',
      availablePlans: [],
    });

    expect(model.plan.statusLabel).toBe('结果未保存');
    expect(model.nextAction.detail).toContain('未保存');
  });

  it('把取消终态映射为可重试的清晰页面状态', () => {
    const model = mapReviewPlanGenerationJobToOverview({
      job: {
        id: 'job-cancelled',
        requestId: 'request-cancelled',
        planId: 'plan-cancelled',
        destination: { kind: 'new_plan' },
        cards: [],
        status: 'cancelled',
        attempt: 1,
        missingLabels: [],
        errorCode: 'review_plan_generation_cancelled',
        createdAt: 1,
        updatedAt: 2,
      },
      title: '系统设计补强',
      goal: '补齐失败边界和证据表达',
      availablePlans: [],
    });

    expect(model).toMatchObject({
      status: 'error',
      plan: {
        status: 'generation_cancelled',
        statusLabel: '生成已取消',
      },
      queueState: 'empty',
    });
  });
});
import 'renderer/__test__/useChineseTestLanguage';
