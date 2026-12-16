// 复习计划阶段与总进度的确定性计算测试。
import { describe, expect, it } from 'vitest';
import type {
  ReviewPlanProgressInput,
  ReviewPlanStage,
  StageRuleEvaluation,
} from '../types';
import { calculateReviewPlanProgress } from '../types';

const successRule = {
  type: 'minimum_attempts',
  count: 1,
} as const;

const createStage = (
  /** 阶段标识。 */ id: string,
  /** 阶段顺序。 */ order: number,
  /** 阶段成功规则数量。 */ ruleCount: number,
  /** 主阶段或补救阶段。 */ kind: 'main' | 'remedial' = 'main'
): ReviewPlanStage => ({
  id,
  planVersionId: 'version-1',
  order,
  title: id,
  objective: `${id} objective`,
  focusAreas: [],
  successCriteria: Array.from({ length: ruleCount }, () => successRule),
  kind,
  ...(kind === 'remedial' ? { returnToStageId: 'stage-2' } : {}),
});

const createEvaluation = (
  /** 阶段标识。 */ stageId: string,
  /** 规则在阶段中的索引。 */ ruleIndex: number,
  /** 是否已经满足规则。 */ satisfied: boolean
): StageRuleEvaluation => ({
  stageId,
  ruleIndex,
  satisfied,
  currentValue: satisfied ? 1 : 0,
  targetValue: 1,
  explanation: satisfied ? '已达成' : '尚未达成',
  evidenceAttemptIds: satisfied ? [`attempt-${stageId}-${ruleIndex}`] : [],
  evaluatedAt: 200,
});

const stages = [
  createStage('stage-1', 1, 2),
  createStage('stage-2', 2, 3),
  createStage('stage-3', 3, 1),
  createStage('remedial-1', 1, 2, 'remedial'),
];

const ruleEvaluations = [
  createEvaluation('stage-1', 0, true),
  createEvaluation('stage-1', 1, true),
  createEvaluation('stage-2', 0, true),
  createEvaluation('stage-2', 1, false),
  createEvaluation('stage-2', 2, false),
  createEvaluation('stage-3', 0, false),
  createEvaluation('remedial-1', 0, true),
  createEvaluation('remedial-1', 1, false),
];

const createInput = (
  /** 可选的当前补救阶段。 */ activeRemedialStageId?: string
): ReviewPlanProgressInput => ({
  planVersionId: 'version-1',
  stages,
  ruleEvaluations,
  activeRemedialStageId,
  evaluatedAt: 300,
});

describe('calculateReviewPlanProgress', () => {
  it('uses satisfied main-stage rules and activates the first incomplete stage', () => {
    const result = calculateReviewPlanProgress(createInput());

    expect(result.currentStageId).toBe('stage-2');
    expect(result.satisfiedRuleCount).toBe(3);
    expect(result.totalRuleCount).toBe(6);
    expect(result.progressPercent).toBe(50);
    expect(result.stages).toEqual([
      {
        stageId: 'stage-1',
        satisfiedRuleCount: 2,
        totalRuleCount: 2,
        progressPercent: 100,
        status: 'completed',
      },
      {
        stageId: 'stage-2',
        satisfiedRuleCount: 1,
        totalRuleCount: 3,
        progressPercent: 33,
        status: 'active',
      },
      {
        stageId: 'stage-3',
        satisfiedRuleCount: 0,
        totalRuleCount: 1,
        progressPercent: 0,
        status: 'pending',
      },
      {
        stageId: 'remedial-1',
        satisfiedRuleCount: 1,
        totalRuleCount: 2,
        progressPercent: 50,
        status: 'pending',
      },
    ]);
  });

  it('makes an active remedial branch current without double-counting it', () => {
    const result = calculateReviewPlanProgress(createInput('remedial-1'));

    expect(result.currentStageId).toBe('remedial-1');
    expect(result.progressPercent).toBe(50);
    expect(
      result.stages.find(stage => stage.stageId === 'stage-2')?.status
    ).toBe('pending');
    expect(
      result.stages.find(stage => stage.stageId === 'remedial-1')?.status
    ).toBe('active');
  });

  it('keeps a stage without success rules pending and finite', () => {
    const emptyStage = createStage('empty-stage', 1, 0);
    const result = calculateReviewPlanProgress({
      ...createInput(),
      stages: [emptyStage],
      ruleEvaluations: [],
    });

    expect(result.progressPercent).toBe(0);
    expect(result.stages[0]).toMatchObject({
      progressPercent: 0,
      status: 'active',
      totalRuleCount: 0,
    });
  });
});
