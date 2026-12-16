// 复习计划 AI 诊断 TaskSpec 测试。

import { createAiContextBudgetTools } from 'lib/ai/context/aiContextBudget';
import {
  executeAiTaskWithOutcome,
  type ExecuteAiTaskInput,
} from 'renderer/application/flows/ai/executeAiTask';
import type { ReviewPlanDiagnosisTaskInput } from 'shared/review-plan/types';
import { describe, expect, it } from 'vitest';

import {
  createReviewPlanDiagnosisTaskSpec,
} from '../taskSpecs/reviewPlanDiagnosisTaskSpec';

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

const snapshot: ReviewPlanDiagnosisTaskInput = {
  plan: {
    title: '表达强化',
    goal: '稳定给出证据',
    durationDays: 7,
    dailyMinutes: 30,
    intensity: 'standard',
    elapsedDays: 2,
    remainingDays: 5,
  },
  execution: {
    planProgress: 50,
    stageTargetProgress: 40,
    todayScheduledCount: 2,
    todayCompletedCount: 1,
    aiReviewCoverage: 80,
    memoryCounts: { new: 1, learning: 1, review: 0, relearning: 0 },
    queue: { readyCount: 1, laterCount: 1, deferredCount: 0, overdueCount: 0 },
  },
  stages: [
    {
      stageRef: 'S1',
      title: '结构',
      objective: '先结论后证据',
      kind: 'main',
      status: 'active',
      progressPercent: 40,
      rules: [
        { type: 'minimum_attempts', currentValue: 1, targetValue: 3, satisfied: false },
      ],
    },
  ],
  triggers: [
    { code: 'repeated_difficulty', tone: 'focus', evidenceRefs: ['C1', 'A1'] },
  ],
  evidenceCards: [
    {
      cardRef: 'C1',
      stageRef: 'S1',
      priority: 'high',
      questionTitle: '如何说明失败边界？',
      attempts: [
        {
          attemptRef: 'A1',
          mode: 'scheduled',
          selfRating: 'hard',
          aiTotalScore: 65,
          dimensionScores: {
            relevance: 80,
            reliability: 65,
            coverage: 55,
            substantiation: 60,
            clarity: 70,
          },
          gaps: ['缺少失败窗口'],
          improvementActions: ['补充补偿动作'],
        },
      ],
    },
  ],
  inputCompleteness: {
    availableCardCount: 1,
    includedCardCount: 1,
    availableAttemptCount: 1,
    includedAttemptCount: 1,
    budgetLimited: false,
  },
};

const createSpec = () =>
  createReviewPlanDiagnosisTaskSpec({
    validEvidenceRefs: ['S1', 'C1', 'A1'],
    validTriggerCodes: ['repeated_difficulty'],
  });

const compactSnapshot = {
  ...snapshot,
  requiredFindings: [
    {
      code: 'repeated_difficulty',
      fact: '至少一张卡最近两次自评为“重来”或“困难”。',
      evidenceRefs: ['C1', 'A1'],
    },
  ],
  triggers: undefined,
} as ReviewPlanDiagnosisTaskInput;

describe('reviewPlanDiagnosisTaskSpec', () => {
  it('发送紧凑触发器清单并把合法 code/ref 写入动态 Schema', () => {
    const request = createSpec().composeRequest({
      planId: 'plan-secret',
      snapshot: compactSnapshot,
    });
    const schema = request.outputJsonSchema as Record<string, any>;
    const findings = (schema.properties as Record<string, any>).findings;
    const findingCode = findings.items.properties.code;
    const evidenceRefs = findings.items.properties.evidenceRefs.items;

    expect(JSON.parse(request.question)).not.toHaveProperty('triggers');
    expect(request.systemPrompt).toContain(
      'requiredFindings 是唯一必须覆盖的清单'
    );
    expect(request.systemPrompt).toContain('baselineScore');
    expect(request.systemPrompt).toContain('只能使用本次输入的触发器 code');
    expect(findingCode.enum).toEqual(['repeated_difficulty']);
    expect(evidenceRefs.enum).toEqual(['S1', 'C1', 'A1']);
    expect(schema.required).toEqual(
      expect.arrayContaining(['summary', 'confidence', 'findings', 'actionIntents'])
    );
    expect(findings.items.additionalProperties).toBe(false);
  });

  it('每个触发器各有一条 finding 时返回完整诊断', async () => {
    const result = await executeAiTask({
      spec: createSpec(),
      input: { planId: 'plan-1', snapshot: compactSnapshot },
      resourcePolicy: { inputBudgetTokens: 10_000 },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '多次回答共同缺少失败闭环。',
          confidence: { level: 'high', reason: '证据覆盖完整' },
          findings: [
            {
              code: 'repeated_difficulty',
              title: '失败边界表达不足',
              detail: '同一卡片连续出现相同缺口。',
              tone: 'focus',
              evidenceRefs: ['C1', 'A1'],
            },
          ],
          actionIntents: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toMatchObject({
      status: 'ready',
      proposal: {
        insights: [
          expect.objectContaining({
            triggerCodes: ['repeated_difficulty'],
            evidenceRefs: ['C1', 'A1'],
          }),
        ],
      },
      coverage: {
        requiredTriggerCodes: ['repeated_difficulty'],
        coveredTriggerCodes: ['repeated_difficulty'],
        uncoveredTriggerCodes: [],
        coveragePercent: 100,
      },
    });
  });

  it('模型把阶段门控误当触发器时丢弃该 finding 并标记 partial', async () => {
    const result = await executeAiTask({
      spec: createSpec(),
      input: { planId: 'plan-1', snapshot: compactSnapshot },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '发现阶段门控指标。',
          confidence: { level: 'medium', reason: '存在可核对证据' },
          findings: [
            {
              code: 'weak_card_rate',
              title: '低掌握卡比例',
              detail: '阶段门控中的低掌握卡比例需要关注。',
              tone: 'watch',
              evidenceRefs: ['C1'],
            },
          ],
          actionIntents: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toMatchObject({
      status: 'partial',
      proposal: { insights: [], actionIntents: [] },
      discardedTriggerCodes: ['weak_card_rate'],
      coverage: {
        uncoveredTriggerCodes: ['repeated_difficulty'],
        coveragePercent: 0,
      },
    });
  });

  it('统一结果契约把业务 partial 映射为 partial 状态', () => {
    /** 模拟只返回总结、但没有覆盖必检触发器的结构化结果。 */
    const rawResult = {
      rawText: JSON.stringify({
        summary: '只覆盖了部分事实。',
        confidence: { level: 'medium', reason: '仍有触发器未覆盖' },
        findings: [],
        actionIntents: [],
      }),
      answer: { summary: '', keyPoints: [], explanation: '' },
    };

    const resolution = createSpec().resultContract.resolve(rawResult);

    expect(resolution).toMatchObject({
      state: 'partial',
      result: { status: 'partial' },
    });
  });

  it('只发送预算化快照并声明完整 JSON Schema', () => {
    const request = createSpec().composeRequest({
      planId: 'plan-secret',
      snapshot,
    });

    const compactQuestion = JSON.parse(request.question);
    expect(compactQuestion).toMatchObject({
      requiredFindings: [
        {
          code: 'repeated_difficulty',
          evidenceRefs: ['C1', 'A1'],
        },
      ],
    });
    expect(compactQuestion).not.toHaveProperty('triggers');
    expect(request.question).not.toContain('plan-secret');
    expect(request.systemPrompt).toContain('只输出一个 JSON 对象');
    expect(request.systemPrompt).toContain('完整输出示例');
    expect(request.systemPrompt).toContain('每个 code 必须各返回一条 finding');
    expect(request.systemPrompt).toContain('覆盖不完整由客户端标记为 partial');
    expect(request.requestMeta).toEqual({
      taskType: 'review-plan-diagnosis',
      scopeKey: 'review-plan-diagnosis:plan:plan-secret',
      cancelPolicy: 'supersede',
    });
    expect(request.resourcePolicy).toEqual({ latencyClass: 'background' });
    expect(request.outputJsonSchema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['summary', 'confidence', 'findings', 'actionIntents'],
    });
  });

  it('使用统一上下文工具拒绝超过任务预算的核心快照', () => {
    const spec = createSpec();
    const tools = createAiContextBudgetTools({
      estimateTokens: content => content.length,
    });

    expect(() =>
      spec.contextPolicy?.selectInput(
        { planId: 'plan-1', snapshot },
        { inputBudgetTokens: 1, tools }
      )
    ).toThrowError(expect.objectContaining({ code: 'ai_context_budget_exceeded' }));
  });

  it('保留完整、有证据的诊断与行动意图', async () => {
    const result = await executeAiTask({
      spec: createSpec(),
      input: { planId: 'plan-1', snapshot },
      resourcePolicy: { inputBudgetTokens: 10_000 },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '多次回答共同缺少失败闭环。',
          confidence: { level: 'high', reason: '证据覆盖完整' },
          insights: [
            {
              title: '失败边界表达不足',
              detail: '同一卡片连续出现相同缺口。',
              tone: 'focus',
              triggerCodes: ['repeated_difficulty'],
              evidenceRefs: ['C1', 'A1'],
            },
          ],
          actionIntents: [
            {
              kind: 'remedial_branch',
              summary: '短期补救失败闭环',
              rationale: '连续困难需要集中练习',
              targetRefs: ['C1'],
            },
          ],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toEqual({
      status: 'ready',
      proposal: {
        summary: '多次回答共同缺少失败闭环。',
        confidence: { level: 'high', reason: '证据覆盖完整' },
        insights: [
          {
            title: '失败边界表达不足',
            detail: '同一卡片连续出现相同缺口。',
            tone: 'focus',
            triggerCodes: ['repeated_difficulty'],
            evidenceRefs: ['C1', 'A1'],
          },
        ],
        actionIntents: [
          {
            kind: 'remedial_branch',
            summary: '短期补救失败闭环',
            rationale: '连续困难需要集中练习',
            targetRefs: ['C1'],
          },
        ],
      },
      coverage: {
        requiredTriggerCodes: ['repeated_difficulty'],
        coveredTriggerCodes: ['repeated_difficulty'],
        uncoveredTriggerCodes: [],
        coveragePercent: 100,
      },
    });
  });

  it('模型只覆盖部分确定性触发器时保留洞察并标记覆盖不足', async () => {
    const result = await executeAiTask({
      spec: createReviewPlanDiagnosisTaskSpec({
        validEvidenceRefs: ['S1', 'C1', 'A1'],
        validTriggerCodes: ['repeated_difficulty', 'ai_coverage_gap'],
      }),
      input: { planId: 'plan-1', snapshot },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '优先处理连续困难卡。',
          confidence: { level: 'medium', reason: '只覆盖部分触发事实' },
          insights: [
            {
              title: '失败边界表达不足',
              detail: '同一卡片连续出现相同缺口。',
              tone: 'focus',
              triggerCodes: ['repeated_difficulty'],
              evidenceRefs: ['C1', 'A1'],
            },
          ],
          actionIntents: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toMatchObject({
      status: 'partial',
      proposal: {
        insights: [
          expect.objectContaining({ triggerCodes: ['repeated_difficulty'] }),
        ],
      },
      coverage: {
        requiredTriggerCodes: ['repeated_difficulty', 'ai_coverage_gap'],
        coveredTriggerCodes: ['repeated_difficulty'],
        uncoveredTriggerCodes: ['ai_coverage_gap'],
        coveragePercent: 50,
      },
    });
  });

  it('只有总结而没有有效证据洞察时保留 partial，但不产生行动意图', async () => {
    const result = await executeAiTask({
      spec: createSpec(),
      input: { planId: 'plan-1', snapshot },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '可能存在共同表达问题。',
          confidence: { level: 'low', reason: '只有总结，缺少可核对洞察' },
          insights: [],
          actionIntents: [
            {
              kind: 'reprioritize_cards',
              summary: '调整优先级',
              rationale: '缺少证据，不能执行',
              targetRefs: ['C1'],
            },
          ],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toMatchObject({
      status: 'partial',
      proposal: {
        summary: '可能存在共同表达问题。',
        insights: [],
        actionIntents: [],
      },
    });
  });

  it('弱模型缺字段或引用非法时保留部分结果并禁止行动意图', async () => {
    const result = await executeAiTask({
      spec: createSpec(),
      input: { planId: 'plan-1', snapshot },
      execute: async () => ({
        rawText: JSON.stringify({
          summary: '可能存在共同表达问题。',
          insights: [
            {
              title: '缺少证据',
              detail: '模型引用了不存在的练习。',
              tone: 'focus',
              evidenceRefs: ['A99'],
            },
          ],
          actionIntents: [
            {
              kind: 'reprioritize_cards',
              summary: '调整优先级',
              rationale: '引用无效',
              targetRefs: ['C99'],
            },
          ],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toMatchObject({
      status: 'partial',
      proposal: {
        summary: '可能存在共同表达问题。',
        confidence: { level: 'low' },
        insights: [],
        actionIntents: [],
      },
      discardedEvidenceRefs: ['A99', 'C99'],
    });
  });

  it('没有非空总结时返回失败而不是脑补内容', async () => {
    const result = await executeAiTask({
      spec: createSpec(),
      input: { planId: 'plan-1', snapshot },
      execute: async () => ({
        rawText: JSON.stringify({ insights: [] }),
        answer: { summary: '', keyPoints: [], explanation: '' },
      }),
    });

    expect(result).toEqual({
      status: 'failed',
      errorCode: 'invalid_review_plan_diagnosis',
    });
  });
});
