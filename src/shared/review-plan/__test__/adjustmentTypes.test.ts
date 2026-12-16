// 计划调整公共契约的动作白名单和最低可用结构测试。
import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  ReviewPlanAdjustmentProposal,
  ValidatedReviewPlanAdjustmentPatch,
} from '../types';
import {
  isReviewPlanAdjustmentActionKind,
  isReviewPlanAdjustmentReference,
  REVIEW_PLAN_ADJUSTMENT_ACTION_KINDS,
} from '../types';

describe('review plan adjustment contract', () => {
  it('只允许调整任务引用卡片或阶段，不接受诊断指标和练习引用', () => {
    expect(isReviewPlanAdjustmentReference('C1')).toBe(true);
    expect(isReviewPlanAdjustmentReference('S2')).toBe(true);
    expect(isReviewPlanAdjustmentReference('A1')).toBe(false);
    expect(isReviewPlanAdjustmentReference('M1')).toBe(false);
  });

  it('只允许声明式计划关系调整，不包含删除事实动作', () => {
    expect(REVIEW_PLAN_ADJUSTMENT_ACTION_KINDS).toEqual([
      'set_card_priority',
      'move_card',
      'create_remedial_stage',
      'add_new_card_intent',
      'change_plan_contract',
      'replace_main_stages',
    ]);
    expect(isReviewPlanAdjustmentActionKind('delete_card')).toBe(false);
    expect(isReviewPlanAdjustmentActionKind('delete_attempt')).toBe(false);
  });

  it('区分AI短引用提案和客户端解析后的真实业务补丁', () => {
    const proposal = {
      summary: '优先补强失败恢复。',
      rationale: 'C1 与 C2 连续困难。',
      actions: [
        {
          kind: 'move_card',
          cardRef: 'C1',
          targetStageRef: 'S2',
          reason: '先集中处理。',
        },
      ],
    } satisfies ReviewPlanAdjustmentProposal;
    const validated = {
      summary: proposal.summary,
      rationale: proposal.rationale,
      actions: [
        {
          kind: 'move_card',
          cardId: 'card-1',
          targetStageId: 'stage-2',
          reason: '先集中处理。',
        },
      ],
    } satisfies ValidatedReviewPlanAdjustmentPatch;

    expectTypeOf(proposal).toMatchTypeOf<ReviewPlanAdjustmentProposal>();
    expectTypeOf(validated).toMatchTypeOf<ValidatedReviewPlanAdjustmentPatch>();
  });
});
