// 阶段策略持久化读取契约的纯函数测试。

import { describe, expect, it } from 'vitest';
import type { ReviewPlanStagePolicy } from 'shared/review-plan/types';
import {
  parseReviewPlanPolicy,
  ReviewPlanPolicyReadError,
} from '../reviewPlanPolicyParser';

const context = {
  planId: 'plan-policy',
  versionId: 'version-policy-1',
  stageId: 'stage-policy-1',
};

const validPolicy: ReviewPlanStagePolicy = {
  policyVersion: 'stage-policy-v1',
  template: 'baseline',
  scope: 'all_cards',
  minCoverage: 1,
  minMastery: 55,
  maxWeakCardRate: 1,
  minSpacedRecallCoverage: 0,
  requireRecentPassForRiskCards: false,
  provenance: 'system_policy',
};

const expectReadError = (
  value: unknown,
  code:
    | 'review_plan_policy_invalid'
    | 'review_plan_policy_version_unsupported'
) => {
  try {
    parseReviewPlanPolicy(value, context);
    throw new Error('expected policy read error');
  } catch (error) {
    expect(error).toBeInstanceOf(ReviewPlanPolicyReadError);
    expect(error).toMatchObject({
      code,
      context,
      planId: context.planId,
      versionId: context.versionId,
      stageId: context.stageId,
    });
    expect((error as Error).message).toBe(code);
    expect((error as Error).message).not.toContain('raw-policy-value');
    expect(JSON.stringify(error)).not.toContain('raw-policy-value');
  }
};

describe('parseReviewPlanPolicy', () => {
  it('将 null、undefined 和空白字符串保留为 legacy', () => {
    expect(parseReviewPlanPolicy(null, context)).toBeUndefined();
    expect(parseReviewPlanPolicy(undefined, context)).toBeUndefined();
    expect(parseReviewPlanPolicy('   ', context)).toBeUndefined();
  });

  it('malformed JSON 抛出稳定 invalid 错误且不泄露原始值', () => {
    expectReadError('{"raw-policy-value":', 'review_plan_policy_invalid');
  });

  it('非字符串非空值和非法根形状抛出 invalid 错误', () => {
    expectReadError(
      { policyVersion: 'stage-policy-v1' },
      'review_plan_policy_invalid'
    );
    expectReadError('[]', 'review_plan_policy_invalid');
  });

  it('缺少 policyVersion 或已知版本字段越界抛出 invalid 错误', () => {
    expectReadError(
      JSON.stringify({ template: 'baseline' }),
      'review_plan_policy_invalid'
    );
    expectReadError(
      JSON.stringify({ ...validPolicy, minCoverage: 2 }),
      'review_plan_policy_invalid'
    );
  });

  it('先区分未知版本并抛出 unsupported 错误', () => {
    expectReadError(
      JSON.stringify({
        policyVersion: 'stage-policy-v2',
        raw: 'raw-policy-value',
      }),
      'review_plan_policy_version_unsupported'
    );
  });

  it('返回合法 stage-policy-v1 原样策略', () => {
    expect(parseReviewPlanPolicy(JSON.stringify(validPolicy), context)).toEqual(
      validPolicy
    );
  });
});
