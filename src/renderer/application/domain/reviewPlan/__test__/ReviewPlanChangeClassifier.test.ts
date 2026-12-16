// 计划调整的小改、重大变更和无有效变化分级测试。
import { describe, expect, it } from 'vitest';
import type { ValidatedReviewPlanAdjustmentPatch } from 'shared/review-plan/types';
import { classifyReviewPlanChange } from '../ReviewPlanChangeClassifier';

const classify = (
  /** 要执行确定性分类的已校验动作。 */
  actions: ValidatedReviewPlanAdjustmentPatch['actions']
) => classifyReviewPlanChange({ summary: '调整', rationale: '诊断', actions });

describe('classifyReviewPlanChange', () => {
  it('少量优先级、最多三卡移动、合规补救和新卡意图属于小调整', () => {
    expect(
      classify([
        { kind: 'set_card_priority', cardId: 'c1', priority: 'high', reason: 'a' },
        { kind: 'move_card', cardId: 'c2', targetStageId: 's2', reason: 'b' },
        {
          kind: 'create_remedial_stage',
          title: '补救',
          objective: '补齐',
          durationDays: 3,
          cardIds: ['c1', 'c2'],
          returnToStageId: 's2',
        },
        {
          kind: 'add_new_card_intent',
          stageId: 's2',
          topic: '失败恢复',
          questionGoal: '验证边界',
          expectedEvidence: ['失败条件'],
          difficulty: 'medium',
        },
      ])
    ).toBe('minor');
  });

  it('改变目标、阶段、周期强度或移动超过三张卡属于重大调整', () => {
    expect(
      classify([
        { kind: 'change_plan_contract', goal: '新目标', durationDays: 30 },
      ])
    ).toBe('major');
    expect(
      classify([
        {
          kind: 'replace_main_stages',
          stages: [{ title: '新主阶段', objective: '重构', sourceStageIds: [] }],
        },
      ])
    ).toBe('major');
    expect(
      classify(
        Array.from({ length: 4 }, (_, index) => ({
          kind: 'move_card' as const,
          cardId: `c${index}`,
          targetStageId: 's2',
          reason: '集中处理',
        }))
      )
    ).toBe('major');
  });

  it('空动作不伪造调整', () => {
    expect(classify([])).toBe('none');
  });

  it('超过少量优先级动作时必须等待确认', () => {
    expect(
      classify(
        Array.from({ length: 4 }, (_, index) => ({
          kind: 'set_card_priority' as const,
          cardId: `c${index}`,
          priority: 'high' as const,
          reason: '集中处理',
        }))
      )
    ).toBe('major');
  });

  it('多个补救阶段或新卡意图不得静默自动应用', () => {
    expect(
      classify([
        {
          kind: 'create_remedial_stage',
          title: '补救一',
          objective: '补齐一',
          durationDays: 2,
          cardIds: ['c1'],
          returnToStageId: 's1',
        },
        {
          kind: 'create_remedial_stage',
          title: '补救二',
          objective: '补齐二',
          durationDays: 2,
          cardIds: ['c2'],
          returnToStageId: 's1',
        },
      ])
    ).toBe('major');
    expect(
      classify(
        Array.from({ length: 4 }, (_, index) => ({
          kind: 'add_new_card_intent' as const,
          stageId: 's1',
          topic: `主题${index}`,
          questionGoal: '验证边界',
          expectedEvidence: ['证据'],
          difficulty: 'medium' as const,
        }))
      )
    ).toBe('major');
  });
});
