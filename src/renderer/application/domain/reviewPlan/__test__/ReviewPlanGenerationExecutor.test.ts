import { describe, expect, it } from 'vitest';
import { compileReviewPlanStagePolicies } from '../ReviewPlanStagePolicyCompiler';
import { createReviewPlanStageSkeleton } from '../ReviewPlanGenerationExecutor';

describe('ReviewPlanGenerationExecutor', () => {
  it('把程序阶段策略压缩成稳定的 AI 阶段骨架', () => {
    const compilation = compileReviewPlanStagePolicies({
      cardCount: 5,
      durationDays: 7,
      dailyMinutes: 30,
      intensity: 'standard',
    });

    const skeleton = createReviewPlanStageSkeleton(compilation);

    expect(skeleton).toHaveLength(3);
    expect(skeleton.map(stage => stage.order)).toEqual([1, 2, 3]);
    expect(skeleton[0]?.policySummary).toContain('建立复习基线');
    expect(skeleton[2]?.policySummary).toContain('高风险卡通过');
  });
});
