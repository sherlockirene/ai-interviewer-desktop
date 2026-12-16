// AI 调整候选的引用、边界和机械补齐测试。
import { describe, expect, it } from 'vitest';
import type { ReviewPlanAdjustmentProposal } from 'shared/review-plan/types';
import { validateReviewPlanAdjustment } from '../ReviewPlanAdjustmentValidator';

const refs = {
  cards: { C1: 'card-1', C2: 'card-2', C3: 'card-3', C4: 'card-4' },
  stages: { S1: 'stage-1', S2: 'stage-2' },
  attempts: {},
  metrics: {},
};

const currentPlan = {
  goal: '准备后端面试',
  durationDays: 7,
  dailyMinutes: 30,
  intensity: 'standard' as const,
};

const currentCards = [
  { cardId: 'card-1', stageId: 'stage-1', priority: 'medium' as const },
  { cardId: 'card-2', stageId: 'stage-2', priority: 'high' as const },
];

const validate = (proposal: ReviewPlanAdjustmentProposal) =>
  validateReviewPlanAdjustment({ proposal, referenceMap: refs });

const validateWithCurrentState = (proposal: ReviewPlanAdjustmentProposal) =>
  validateReviewPlanAdjustment({
    proposal,
    referenceMap: refs,
    currentPlan,
    currentCards,
  });

const validateWithStageKinds = (proposal: ReviewPlanAdjustmentProposal) =>
  validateReviewPlanAdjustment({
    proposal,
    referenceMap: refs,
    currentPlan,
    currentCards,
    currentStages: [
      { stageId: 'stage-1', kind: 'main' },
      { stageId: 'stage-2', kind: 'remedial' },
    ],
  });

describe('validateReviewPlanAdjustment', () => {
  it('解析合法卡片和阶段引用并为非语义字段补默认原因', () => {
    const result = validate({
      summary: '调整当前阶段优先级。',
      rationale: '连续困难。',
      actions: [
        { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
        { kind: 'move_card', cardRef: 'C2', targetStageRef: 'S2' },
      ],
    });

    expect(result.status).toBe('valid');
    if (result.status !== 'valid') throw new Error('expected_valid_patch');
    expect(result.patch?.actions).toEqual([
      expect.objectContaining({ cardId: 'card-1', reason: '连续困难。' }),
      expect.objectContaining({
        cardId: 'card-2',
        targetStageId: 'stage-2',
        reason: '连续困难。',
      }),
    ]);
  });

  it('拒绝未知引用、删除动作和越界补救阶段', () => {
    const unknown = validate({
      summary: '未知引用',
      rationale: '无效',
      actions: [
        { kind: 'move_card', cardRef: 'C9', targetStageRef: 'S2' },
      ],
    });
    const deletion = validate({
      summary: '删除',
      rationale: '无效',
      actions: [{ kind: 'delete_card', cardRef: 'C1' } as never],
    });
    const oversized = validate({
      summary: '过大补救',
      rationale: '无效',
      actions: [
        {
          kind: 'create_remedial_stage',
          title: '补救',
          objective: '集中复习',
          durationDays: 4,
          cardRefs: ['C1', 'C2', 'C3', 'C4'],
          returnToStageRef: 'S2',
        },
      ],
    });

    expect(unknown).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'invalid_reference' })
    );
    expect(deletion).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'unsupported_action' })
    );
    expect(oversized).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'remedial_stage_limit_exceeded' })
    );
  });

  it('允许三天三卡补救阶段和受约束的新卡意图', () => {
    const result = validate({
      summary: '建立短期补救。',
      rationale: '现有卡仍缺少边界证据。',
      actions: [
        {
          kind: 'create_remedial_stage',
          title: '失败恢复补救',
          objective: '连续讲清补偿路径',
          durationDays: 3,
          cardRefs: ['C1', 'C2', 'C3'],
          returnToStageRef: 'S2',
        },
        {
          kind: 'add_new_card_intent',
          stageRef: 'S2',
          topic: '补偿失败',
          questionGoal: '验证人工兜底',
          expectedEvidence: ['触发条件', '操作步骤'],
          difficulty: 'medium',
        },
      ],
    });

    expect(result.status).toBe('valid');
    if (result.status !== 'valid') throw new Error('expected_valid_patch');
    expect(result.patch?.actions).toHaveLength(2);
  });

  it('拒绝没有有效字段或越界的计划合同', () => {
    const empty = validate({
      summary: '空合同',
      rationale: '无效',
      actions: [{ kind: 'change_plan_contract' }],
    });
    const invalidDuration = validate({
      summary: '越界合同',
      rationale: '无效',
      actions: [{ kind: 'change_plan_contract', durationDays: 0 }],
    });
    const invalidDailyMinutes = validate({
      summary: '越界投入',
      rationale: '无效',
      actions: [{ kind: 'change_plan_contract', dailyMinutes: 1_441 }],
    });

    expect(empty).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'empty_adjustment' })
    );
    expect(invalidDuration).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'invalid_plan_contract' })
    );
    expect(invalidDailyMinutes).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'invalid_plan_contract' })
    );
  });

  it('拒绝同一张卡重复或冲突的调整动作', () => {
    const duplicate = validate({
      summary: '重复',
      rationale: '无效',
      actions: [
        { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
        { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
      ],
    });
    const conflict = validate({
      summary: '冲突',
      rationale: '无效',
      actions: [
        { kind: 'move_card', cardRef: 'C1', targetStageRef: 'S1' },
        { kind: 'move_card', cardRef: 'C1', targetStageRef: 'S2' },
      ],
    });

    expect(duplicate).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'duplicate_adjustment' })
    );
    expect(conflict).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'conflicting_adjustment' })
    );
  });

  it('过滤无效的无变化动作，全部无变化时不生成补丁', () => {
    const noOp = validateWithCurrentState({
      summary: '无变化',
      rationale: '当前已经满足',
      actions: [
        { kind: 'set_card_priority', cardRef: 'C2', priority: 'high' },
        { kind: 'move_card', cardRef: 'C1', targetStageRef: 'S1' },
      ],
    });

    expect(noOp).toEqual(
      expect.objectContaining({ status: 'invalid', errorCode: 'empty_adjustment' })
    );
  });

  it('阶段重构必须显式承接已有卡片所在阶段', () => {
    const valid = validateReviewPlanAdjustment({
      proposal: {
        summary: '重排阶段',
        rationale: '保持已有卡片归属',
        actions: [{
          kind: 'replace_main_stages',
          stages: [{
            title: '基础阶段',
            objective: '稳定基础',
            sourceStageRefs: ['S1', 'S2'],
          }],
        }],
      },
      referenceMap: refs,
      currentCards,
    });
    expect(valid).toMatchObject({
      status: 'valid',
      patch: {
        actions: [{
          kind: 'replace_main_stages',
          stages: [{ sourceStageIds: ['stage-1', 'stage-2'] }],
        }],
      },
    });

    const missing = validateReviewPlanAdjustment({
      proposal: {
        summary: '重排阶段',
        rationale: '没有承接关系',
        actions: [{
          kind: 'replace_main_stages',
          stages: [{
            title: '基础阶段',
            objective: '稳定基础',
            sourceStageRefs: [],
          }],
        }],
      },
      referenceMap: refs,
      currentCards,
    });
    expect(missing).toEqual({
      status: 'invalid',
      errorCode: 'stage_mapping_required',
    });
  });

  it('阶段重构只允许承接主阶段，补救阶段由程序保留', () => {
    const result = validateWithStageKinds({
      summary: '重排阶段',
      rationale: '保持补救阶段独立',
      actions: [{
        kind: 'replace_main_stages',
        stages: [{
          title: '错误阶段',
          objective: '不应承接补救阶段',
          sourceStageRefs: ['S1', 'S2'],
        }],
      }],
    });

    expect(result).toEqual({
      status: 'invalid',
      errorCode: 'stage_kind_invalid',
    });
  });

  it('拒绝重复计划级动作和卡片移动与补救冲突', () => {
    const duplicateContract = validate({
      summary: '重复合同',
      rationale: '只允许一个合同变更',
      actions: [
        { kind: 'change_plan_contract', durationDays: 14 },
        { kind: 'change_plan_contract', dailyMinutes: 45 },
      ],
    });
    const moveAndRemedial = validate({
      summary: '冲突动作',
      rationale: '同一卡片不能有两个归属',
      actions: [
        { kind: 'move_card', cardRef: 'C1', targetStageRef: 'S2' },
        {
          kind: 'create_remedial_stage',
          title: '补救',
          objective: '补齐',
          durationDays: 2,
          cardRefs: ['C1'],
          returnToStageRef: 'S1',
        },
      ],
    });

    expect(duplicateContract).toEqual({
      status: 'invalid',
      errorCode: 'duplicate_adjustment',
    });
    expect(moveAndRemedial).toEqual({
      status: 'invalid',
      errorCode: 'conflicting_adjustment',
    });
  });

  it('拒绝同一卡片被放入多个补救阶段', () => {
    const result = validate({
      summary: '重复补救归属',
      rationale: '一张卡只能属于一个补救阶段',
      actions: [
        {
          kind: 'create_remedial_stage',
          title: '补救一',
          objective: '补齐一',
          durationDays: 2,
          cardRefs: ['C1'],
          returnToStageRef: 'S1',
        },
        {
          kind: 'create_remedial_stage',
          title: '补救二',
          objective: '补齐二',
          durationDays: 2,
          cardRefs: ['C1'],
          returnToStageRef: 'S2',
        },
      ],
    });

    expect(result).toEqual({
      status: 'invalid',
      errorCode: 'duplicate_adjustment',
    });
  });
});
