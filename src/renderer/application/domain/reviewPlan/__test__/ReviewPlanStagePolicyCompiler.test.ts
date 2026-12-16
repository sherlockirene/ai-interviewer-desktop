import { describe, expect, it } from 'vitest';
import { compileReviewPlanStagePolicies } from '../ReviewPlanStagePolicyCompiler';

describe('ReviewPlanStagePolicyCompiler', () => {
  it('按首次覆盖所需天数和剩余窗口生成阶段骨架', () => {
    const result = compileReviewPlanStagePolicies({
      cardCount: 5,
      durationDays: 3,
      dailyMinutes: 30,
      intensity: 'standard',
    });

    expect(result.dailyCapacity).toBe(7);
    expect(result.baselineDays).toBe(1);
    expect(result.stages.map(stage => stage.template)).toEqual([
      'baseline',
      'stabilize',
      'transfer',
    ]);
  });

  it('时间紧张也保留完整三关，天数只作为建议窗口', () => {
    const result = compileReviewPlanStagePolicies({
      cardCount: 30,
      durationDays: 4,
      dailyMinutes: 30,
      intensity: 'standard',
    });

    expect(result.baselineDays).toBe(5);
    expect(result.stages.map(stage => stage.template)).toEqual([
      'baseline',
      'stabilize',
      'transfer',
    ]);
  });

  it('一天短计划也保留完整三关，不把计划天数作为解锁条件', () => {
    const result = compileReviewPlanStagePolicies({
      cardCount: 5,
      durationDays: 1,
      dailyMinutes: 30,
      intensity: 'standard',
    });

    expect(result.stages.map(stage => stage.template)).toEqual([
      'baseline',
      'stabilize',
      'transfer',
    ]);
  });

  it('策略阈值由程序固定，不随强度改变阶段语义', () => {
    const light = compileReviewPlanStagePolicies({
      cardCount: 5,
      durationDays: 3,
      dailyMinutes: 30,
      intensity: 'light',
    });
    const intensive = compileReviewPlanStagePolicies({
      cardCount: 5,
      durationDays: 3,
      dailyMinutes: 30,
      intensity: 'intensive',
    });

    expect(light.stages.map(stage => stage.policy)).toEqual(
      intensive.stages.map(stage => stage.policy)
    );
  });
});
