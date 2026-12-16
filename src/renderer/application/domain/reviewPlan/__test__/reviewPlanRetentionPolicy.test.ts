// 多计划复习强度策略必须只考虑包含当前卡片的激活计划。
import { describe, expect, it } from 'vitest';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { resolveHighestActiveReviewIntensity } from '../reviewPlanRetentionPolicy';

const createBundle = (input: {
  /** 计划标识。 */ planId: string;
  /** 计划是否参与正式排期。 */ status: 'active' | 'paused' | 'completed';
  /** 当前计划要求的复习强度。 */
  intensity: 'light' | 'standard' | 'intensive';
  /** 当前版本引用的卡片标识。 */ cardIds: string[];
}): ReviewPlanVersionBundle => ({
  plan: {
    id: input.planId,
    status: input.status,
    currentVersionId: `version-${input.planId}`,
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  version: {
    id: `version-${input.planId}`,
    planId: input.planId,
    versionNumber: 1,
    title: input.planId,
    goal: '提升能力',
    rationale: '测试',
    durationDays: 7,
    dailyMinutes: 30,
    intensity: input.intensity,
    successCriteria: [],
    createdBy: 'ai',
    createdAt: 1,
  },
  stages: [],
  cards: input.cardIds.map(cardId => ({
    planVersionId: `version-${input.planId}`,
    stageId: `stage-${input.planId}`,
    cardId,
    priority: 'medium',
    reason: '测试',
    source: 'existing_card',
  })),
  newCardIntents: [],
});

describe('resolveHighestActiveReviewIntensity', () => {
  it('同一卡片只使用激活计划中的最高复习强度', () => {
    const bundles = [
      createBundle({
        planId: 'light',
        status: 'active',
        intensity: 'light',
        cardIds: ['card-1'],
      }),
      createBundle({
        planId: 'intensive',
        status: 'active',
        intensity: 'intensive',
        cardIds: ['card-1'],
      }),
      createBundle({
        planId: 'paused',
        status: 'paused',
        intensity: 'intensive',
        cardIds: ['card-2'],
      }),
    ];

    expect(resolveHighestActiveReviewIntensity('card-1', bundles)).toBe(
      'intensive'
    );
  });

  it('暂停或结束计划不参与，找不到有效计划时使用标准强度', () => {
    const bundles = [
      createBundle({
        planId: 'paused',
        status: 'paused',
        intensity: 'intensive',
        cardIds: ['card-1'],
      }),
      createBundle({
        planId: 'completed',
        status: 'completed',
        intensity: 'intensive',
        cardIds: ['card-1'],
      }),
    ];

    expect(resolveHighestActiveReviewIntensity('card-1', bundles)).toBe(
      'standard'
    );
  });
});
