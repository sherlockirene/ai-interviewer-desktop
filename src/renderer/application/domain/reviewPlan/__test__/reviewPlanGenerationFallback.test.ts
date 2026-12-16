// 复习计划 AI 生成系统兜底提案的确定性契约测试。

import { describe, expect, it } from 'vitest';
import type {
  ReviewPlanGenerationJob,
  ReviewPlanGenerationResultMode,
  ReviewPlanGenerationWarningCode,
} from 'shared/review-plan/types';
import type { SystemFallbackProposalInput } from '../reviewPlanGenerationFallback';
import { createSystemFallbackProposal } from '../reviewPlanGenerationFallback';

const input: SystemFallbackProposalInput = {
  direction: {
    title: '证据化表达',
    reason: '多题缺少可核对依据',
    expectedOutcome: '能够说明判断依据和结果',
    focusDimensions: ['判断依据', '结果验证'],
  },
  stageSkeleton: [
    {
      order: 1,
      template: 'baseline',
      policySummary: '完成首轮覆盖并建立整体基线',
    },
    {
      order: 2,
      template: 'stabilize',
      policySummary: '提升掌握度并稳定表达',
    },
    {
      order: 3,
      template: 'transfer',
      policySummary: '在新情境中迁移验证',
    },
  ],
  confirmedCards: [
    { priority: 'high', reviewFocus: '补齐方案依据' },
    { priority: 'medium', reviewFocus: '说明验证结果' },
    { priority: 'low', reviewFocus: '' },
  ],
  goal: '稳定说明方案、边界和证据',
  durationDays: 14,
  dailyMinutes: 25,
};

describe('createSystemFallbackProposal', () => {
  it('按 skeleton 生成确定性 proposal 并保留全部确认卡', () => {
    const first = createSystemFallbackProposal(input);
    const second = createSystemFallbackProposal(input);

    expect(second).toEqual(first);
    expect(first).toMatchObject({
      title: '证据化表达复习计划',
      goal: input.goal,
      rationale: input.direction.reason,
      suggestedDurationDays: input.durationDays,
      suggestedDailyMinutes: input.dailyMinutes,
      newCardIntents: [],
    });
    expect(first.stages).toEqual([
      {
        order: 1,
        title: '建立基线',
        objective: input.stageSkeleton[0].policySummary,
        focusAreas: input.direction.focusDimensions,
        relatedEvidenceIds: ['Q1', 'Q2', 'Q3'],
        successCriteria: [],
      },
      {
        order: 2,
        title: '稳定掌握',
        objective: input.stageSkeleton[1].policySummary,
        focusAreas: input.direction.focusDimensions,
        relatedEvidenceIds: [],
        successCriteria: [],
      },
      {
        order: 3,
        title: '迁移验证',
        objective: input.stageSkeleton[2].policySummary,
        focusAreas: input.direction.focusDimensions,
        relatedEvidenceIds: [],
        successCriteria: [],
      },
    ]);
    expect(first.cardAssignments).toEqual([
      {
        evidenceId: 'Q1',
        stageOrder: 1,
        priority: 'high',
        reason: '补齐方案依据',
      },
      {
        evidenceId: 'Q2',
        stageOrder: 1,
        priority: 'medium',
        reason: '说明验证结果',
      },
      {
        evidenceId: 'Q3',
        stageOrder: 1,
        priority: 'low',
        reason: '纳入已确认训练方向',
      },
    ]);
  });

  it('兼容旧任务缺失字段并锁定新生成结果契约', () => {
    const legacyJob: ReviewPlanGenerationJob = {
      id: 'job-1',
      requestId: 'request-1',
      planId: 'plan-1',
      destination: { kind: 'new_plan' },
      cards: [],
      status: 'queued',
      attempt: 0,
      missingLabels: [],
      createdAt: 1,
      updatedAt: 1,
    };
    expect(legacyJob.resultMode).toBeUndefined();
    expect(legacyJob.warningCode).toBeUndefined();

    const aiJob: ReviewPlanGenerationJob = {
      ...legacyJob,
      status: 'succeeded',
      resultMode: 'ai_generated',
    };
    const fallbackJob: ReviewPlanGenerationJob = {
      ...legacyJob,
      status: 'succeeded',
      resultMode: 'system_fallback',
      warningCode: 'review_plan_ai_generation_fallback',
    };
    const aiResultMode: ReviewPlanGenerationResultMode = aiJob.resultMode!;
    const fallbackResultMode: ReviewPlanGenerationResultMode =
      fallbackJob.resultMode!;
    const warningCode: ReviewPlanGenerationWarningCode =
      fallbackJob.warningCode!;

    expect(aiResultMode).toBe('ai_generated');
    expect(fallbackResultMode).toBe('system_fallback');
    expect(warningCode).toBe('review_plan_ai_generation_fallback');
  });
});
