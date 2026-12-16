// 阶段 AI 复盘要求的真相源测试。
import { describe, expect, it } from 'vitest';
import { requiresAiReviewForStage } from '../reviewPlanAiReviewRequirement';

const aiScoreRule = {
  type: 'ai_score_threshold' as const,
  score: 80,
  minimumCoverage: 1,
};

describe('requiresAiReviewForStage', () => {
  it('legacy 阶段读取 AI 评分条件', () => {
    expect(
      requiresAiReviewForStage({
        id: 'stage-1',
        planVersionId: 'version-1',
        order: 1,
        title: '旧阶段',
        objective: '旧规则',
        focusAreas: [],
        successCriteria: [aiScoreRule],
        kind: 'main',
      })
    ).toBe(true);
  });

  it('系统策略阶段忽略 AI successCriteria', () => {
    expect(
      requiresAiReviewForStage({
        id: 'stage-1',
        planVersionId: 'version-1',
        order: 1,
        title: '策略阶段',
        objective: '程序门控',
        focusAreas: [],
        successCriteria: [aiScoreRule],
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'baseline',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 60,
          maxWeakCardRate: 0.5,
          minSpacedRecallCoverage: 0,
          requireRecentPassForRiskCards: false,
          provenance: 'system_policy',
        },
        kind: 'main',
      })
    ).toBe(false);
  });
});
