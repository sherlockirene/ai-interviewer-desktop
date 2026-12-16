import { describe, expect, it } from 'vitest';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { resolveReviewPlanCompletenessMode } from '../reviewPlanCompletenessMode';

const createBundle = (
  /** 是否包含程序生成的阶段策略。 */ hasStagePolicy: boolean
): Pick<ReviewPlanVersionBundle, 'stages'> => ({
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '基础复习',
      objective: '建立基础覆盖',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      ...(hasStagePolicy
        ? {
            policy: {
              policyVersion: 'stage-policy-v1',
              template: 'baseline',
              scope: 'all_cards',
              minCoverage: 1,
              minMastery: 55,
              maxWeakCardRate: 1,
              minSpacedRecallCoverage: 0,
              requireRecentPassForRiskCards: false,
              provenance: 'system_policy',
            } as const,
          }
        : {}),
    },
  ],
});

describe('resolveReviewPlanCompletenessMode', () => {
  it('策略版本使用 stage_policy 完整度契约', () => {
    expect(resolveReviewPlanCompletenessMode(createBundle(true))).toBe(
      'stage_policy'
    );
  });

  it('旧版本继续使用 legacy 完整度契约', () => {
    expect(resolveReviewPlanCompletenessMode(createBundle(false))).toBe(
      'legacy'
    );
  });
});
