// 计划调整 TaskSpec 的 Schema、弱模型恢复和引用边界测试。
import {
  executeAiTaskWithOutcome,
  type ExecuteAiTaskInput,
} from 'renderer/application/flows/ai/executeAiTask';
import type { ReviewPlanAdjustmentTaskInput } from 'shared/review-plan/types';
import { describe, expect, it } from 'vitest';
import {
  createReviewPlanAdjustmentTaskSpec,
  REVIEW_PLAN_ADJUSTMENT_OUTPUT_JSON_SCHEMA,
} from '../taskSpecs/reviewPlanAdjustmentTaskSpec';

/** 测试专用的结果解包器；生产业务只消费统一 Outcome。 */
const executeAiTask = async <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(
  /** 当前测试任务的公共执行参数。 */
  input: ExecuteAiTaskInput<
    TTaskInput,
    TPreparedInput,
    TRawResult,
    TResult
  >
): Promise<TResult> => {
  const outcome = await executeAiTaskWithOutcome(input);
  if (outcome.status === 'failed') {
    throw outcome.error;
  }
  if (outcome.status === 'discarded') {
    throw new Error(`测试任务被公共层丢弃：${outcome.reason}`);
  }
  return outcome.result;
};

const input: ReviewPlanAdjustmentTaskInput = {
  plan: {
    baseVersionId: 'version-1',
    goal: '稳定说明失败闭环',
    durationDays: 7,
    dailyMinutes: 30,
    intensity: 'standard',
  },
  stages: [
    { stageRef: 'S1', title: '基础', objective: '先讲主路径', kind: 'main' },
    { stageRef: 'S2', title: '边界', objective: '补齐失败恢复', kind: 'main' },
  ],
  cards: [{ cardRef: 'C1', stageRef: 'S1', priority: 'medium' }],
  diagnosis: {
    summary: 'C1 连续缺少失败边界。',
    insights: [
      { title: '边界缺失', detail: '连续两次困难', evidenceRefs: ['C1'] },
    ],
    actionIntents: [
      {
        kind: 'reprioritize_cards',
        summary: '提高 C1 优先级',
        rationale: '连续困难',
        targetRefs: ['C1'],
      },
    ],
  },
};

const spec = () =>
  createReviewPlanAdjustmentTaskSpec({
    validCardRefs: ['C1'],
    validStageRefs: ['S1', 'S2'],
  });

describe('reviewPlanAdjustmentTaskSpec', () => {
  it('声明完整Schema、简明示例和后台资源策略', () => {
    const request = spec().composeRequest({ planId: 'plan-secret', input });
    const { baseVersionId: _baseVersionId, ...promptPlan } = input.plan;
    expect(JSON.parse(request.question)).toEqual({ ...input, plan: promptPlan });
    expect(request.question).not.toContain('plan-secret');
    expect(request.question).not.toContain('version-1');
    expect(request.systemPrompt).toContain('完整输出示例');
    expect(request.outputJsonSchema).toBe(REVIEW_PLAN_ADJUSTMENT_OUTPUT_JSON_SCHEMA);
    expect(request.requestMeta).toEqual(
      expect.objectContaining({
        taskType: 'review-plan-adjustment',
        cancelPolicy: 'supersede',
      })
    );
    expect(request.resourcePolicy).toEqual({ latencyClass: 'background' });
  });

  it('示例引用跟随本次输入边界，不向弱模型展示不存在的阶段', () => {
    const request = createReviewPlanAdjustmentTaskSpec({
      validCardRefs: ['C1'],
      validStageRefs: ['S1'],
    }).composeRequest({ planId: 'plan-1', input });

    expect(request.systemPrompt).toContain('"cardRef":"C1"');
    expect(request.systemPrompt).toContain('"targetStageRef":"S1"');
    expect(request.systemPrompt).not.toContain('"targetStageRef":"S2"');
  });

  it('没有可用引用时示例不伪造卡片或阶段编号', () => {
    const request = createReviewPlanAdjustmentTaskSpec({
      validCardRefs: [],
      validStageRefs: [],
    }).composeRequest({ planId: 'plan-1', input });

    expect(request.systemPrompt).toContain('"actions":[]');
    expect(request.systemPrompt).not.toContain('"cardRef":"C1"');
    expect(request.systemPrompt).not.toContain('"targetStageRef":"S1"');
  });

  it('预算选择前过滤诊断中未进入本次上下文的引用', () => {
    const invalidInput: ReviewPlanAdjustmentTaskInput = {
      ...input,
      diagnosis: {
        ...input.diagnosis,
        insights: [{
          title: '缺失引用',
          detail: '不应发送',
          evidenceRefs: ['C9'],
        }],
        actionIntents: [{
          kind: 'reprioritize_cards',
          summary: '不应发送',
          rationale: '不应发送',
          targetRefs: ['C9'],
        }],
      },
    };
    const selected = spec().contextPolicy?.selectInput(
      { planId: 'plan-1', input: invalidInput },
      {
        inputBudgetTokens: 10_000,
        tools: {
          estimateTokens: value => value.length,
          assertWithinBudget: (value, budget) => {
            if (value.length > budget) throw new Error('budget_exceeded');
            return value.length;
          },
          selectWithinBudget: () => [],
        },
      }
    );

    expect(selected?.input.diagnosis.insights).toEqual([]);
    expect(selected?.input.diagnosis.actionIntents).toEqual([]);
  });

  it('恢复完整合法补丁并丢弃未知引用', async () => {
    const result = await executeAiTask({
      spec: spec(),
      input: { planId: 'plan-1', input },
      resourcePolicy: { inputBudgetTokens: 10_000 },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '优先处理失败边界',
          rationale: 'C1 连续困难',
          actions: [
            { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
            { kind: 'move_card', cardRef: 'C9', targetStageRef: 'S2' },
          ],
        }),
        answer: { summary: '', explanation: '', keyPoints: [] },
      }),
    });

    expect(result).toEqual({
      status: 'partial',
      proposal: {
        summary: '优先处理失败边界',
        rationale: 'C1 连续困难',
        actions: [
          { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
        ],
      },
      errorCode: 'invalid_adjustment_reference_discarded',
    });
  });

  it('统一结果契约把丢弃无效引用的补丁映射为 partial 状态', () => {
    /** 模拟保留合法动作、丢弃越界动作的结构化结果。 */
    const rawResult = {
      rawText: JSON.stringify({
        summary: '优先处理失败边界',
        rationale: 'C1 连续困难',
        actions: [
          { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
          { kind: 'move_card', cardRef: 'C9', targetStageRef: 'S2' },
        ],
      }),
      answer: { summary: '', explanation: '', keyPoints: [] },
    };

    const resolution = spec().resultContract.resolve(rawResult);

    expect(resolution).toMatchObject({
      state: 'partial',
      result: { status: 'partial' },
    });
  });

  it('缺少摘要或没有有效动作时失败，不允许部分诊断触发补丁', async () => {
    const invalid = await executeAiTask({
      spec: spec(),
      input: { planId: 'plan-1', input },
      execute: async () => ({
        rawText: JSON.stringify({ summary: '', rationale: '不足', actions: [] }),
        answer: { summary: '', explanation: '', keyPoints: [] },
      }),
    });
    expect(invalid).toEqual({
      status: 'failed',
      errorCode: 'invalid_review_plan_adjustment',
    });
  });

  it('阶段重构缺少承接引用时不恢复为可执行动作', async () => {
    const invalid = await executeAiTask({
      spec: spec(),
      input: { planId: 'plan-1', input },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '重排阶段',
          rationale: '缺少旧阶段承接关系',
          actions: [{
            kind: 'replace_main_stages',
            stages: [{ title: '基础阶段', objective: '统一训练节奏' }],
          }],
        }),
        answer: { summary: '', explanation: '', keyPoints: [] },
      }),
    });
    expect(invalid).toEqual({
      status: 'failed',
      errorCode: 'invalid_review_plan_adjustment',
    });
  });
});
