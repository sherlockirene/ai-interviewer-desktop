// 复习计划 AI 诊断公共契约测试。

import { describe, expect, it } from 'vitest';

import {
  isReviewPlanDiagnosisEvidenceRef,
  REVIEW_PLAN_AI_DIAGNOSIS_ACTION_KINDS,
  REVIEW_PLAN_AI_DIAGNOSIS_STATUSES,
} from '../aiDiagnosisTypes';

describe('review plan AI diagnosis contract', () => {
  it('锁定可持久化的诊断结果状态', () => {
    expect(REVIEW_PLAN_AI_DIAGNOSIS_STATUSES).toEqual([
      'ready',
      'partial',
      'failed',
    ]);
  });

  it('锁定不会直接修改计划的行动意图', () => {
    expect(REVIEW_PLAN_AI_DIAGNOSIS_ACTION_KINDS).toEqual([
      'keep_plan',
      'reprioritize_cards',
      'remedial_branch',
      'request_ai_reviews',
      'new_card_intent',
    ]);
  });

  it.each(['S1', 'C12', 'A3', 'M9'])('接受合法短证据引用 %s', ref => {
    expect(isReviewPlanDiagnosisEvidenceRef(ref)).toBe(true);
  });

  it.each(['', 'stage-1', 'C0', 'A-1', 'M1 extra', 'Q1'])(
    '拒绝非法短证据引用 %s',
    ref => {
      expect(isReviewPlanDiagnosisEvidenceRef(ref)).toBe(false);
    }
  );
});
