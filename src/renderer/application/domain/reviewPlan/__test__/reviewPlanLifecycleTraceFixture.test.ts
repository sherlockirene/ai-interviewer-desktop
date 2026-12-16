import { describe, expect, it } from 'vitest';
import { createTraceBundle } from './reviewPlanLifecycleTraceFixture';

describe('reviewPlanLifecycleTraceFixture', () => {
  it.each([
    [5, 3],
    [15, 7],
  ])('创建计划后 %s 张卡都归入基线摸底原始阶段', (cardCount, durationDays) => {
    const bundle = createTraceBundle({ cardCount, durationDays });
    const baselineStageId = `${bundle.plan.id}-stage-1`;

    expect(bundle.cards.map(card => card.stageId)).toEqual(
      Array.from({ length: cardCount }, () => baselineStageId)
    );
  });
});
