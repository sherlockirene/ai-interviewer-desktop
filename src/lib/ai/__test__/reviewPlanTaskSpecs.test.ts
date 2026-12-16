// 独立完整复习计划 AI 请求契约测试。
import { describe, expect, it } from 'vitest';
import { createAiContextBudgetTools } from '../context/aiContextBudget';
import { createReviewPlanGenerationTaskSpec } from '../taskSpecs/reviewPlanTaskSpecs';

describe('createReviewPlanGenerationTaskSpec', () => {
  it('只发送已确认方向和短证据，不泄露真实卡片标识或空上下文', () => {
    const spec = createReviewPlanGenerationTaskSpec();
    const request = spec.composeRequest({
      planId: 'plan-real-1',
      directionProposalId: 'direction-real-1',
      direction: {
        title: '补齐失败恢复表达',
        reason: '多题缺少失败边界',
        expectedOutcome: '形成完整恢复闭环',
        focusDimensions: ['可靠性', '完整度'],
        priority: 'high',
      },
      evidence: [
        {
          evidenceId: 'Q1',
          questionTitle: '缓存一致性',
          reviewFocus: '补齐失败窗口和补偿机制',
          priority: 'high',
        },
      ],
      optionalContext: { resumeSummary: '', jobSummary: '' },
    });

    expect(spec.taskType).toBe('review-plan-generation');
    expect(request.requestMeta?.scopeKey).toBe(
      'review-plan-generation:plan:plan-real-1'
    );
    expect(request.question).toContain('Q1');
    expect(request.question).not.toContain('plan-real-1');
    expect(request.question).not.toContain('direction-real-1');
    expect(request.question).not.toContain('resumeSummary');
    expect(request.question).not.toContain('jobSummary');
  });

  it('提供完整示例并明确新卡只生成意图', () => {
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-1',
      directionProposalId: 'direction-1',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '更可信',
        focusDimensions: ['说服力'],
        priority: 'high',
      },
      evidence: [],
    });
    const prompt = request.systemPrompt ?? '';
    const exampleText = prompt
      .split('完整输出示例：')[1]
      ?.split('\n示例结束。')[0];
    const example = JSON.parse(exampleText ?? '{}') as Record<string, unknown>;

    expect(Object.keys(example)).toEqual([
      'title',
      'goal',
      'rationale',
      'suggestedDurationDays',
      'suggestedDailyMinutes',
      'stages',
      'newCardIntents',
      'successCriteria',
    ]);
    expect(prompt).toContain('不得直接生成新卡题目或参考答案');
    expect(prompt).toContain('successCriteria 仅用于追溯');
    expect(prompt).toContain('newCardIntents 每项必须包含 stageOrder');
    expect(prompt).toContain('只输出一个 JSON 对象');
    expect(prompt).toContain('输出前自检');
    expect(prompt).toContain('relatedEvidenceIds 只是重点卡建议');
    const exampleEvidenceIds = (
      example.stages as Array<{ relatedEvidenceIds: string[] }>
    ).flatMap(stage => stage.relatedEvidenceIds);
    expect(exampleEvidenceIds).toEqual(['Q1', 'Q2']);
    expect(
      (example.newCardIntents as Array<{ stageOrder?: number }>)[0]?.stageOrder
    ).toBe(1);
  });

  it('修复请求明确携带确定性缺失项并允许一阶段计划', () => {
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-1',
      directionProposalId: 'direction-1',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '更可信',
        focusDimensions: ['说服力'],
        priority: 'high',
      },
      evidence: [],
      repairRequirements: ['训练阶段', '计划成功标准'],
    });

    expect(JSON.parse(request.question)).toMatchObject({
      repairRequirements: ['训练阶段', '计划成功标准'],
    });
    expect(request.systemPrompt).toContain(
      '阶段数量和顺序必须与 stageSkeleton 完全一致'
    );
    expect(request.systemPrompt).toContain('repairRequirements');
  });

  it('使用完整 JSON Schema 并声明后台任务资源等级', () => {
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-schema',
      direction: {
        title: '系统设计训练',
        reason: '需要覆盖多张证据卡',
        expectedOutcome: '形成可执行训练路径',
        focusDimensions: ['完整度', '可靠性'],
        priority: 'high',
      },
      evidence: [],
    });

    expect(request.resourcePolicy).toEqual({ latencyClass: 'background' });
    expect(request.outputJsonSchema).toMatchObject({
      type: 'object',
      required: [
        'title',
        'goal',
        'rationale',
        'stages',
        'newCardIntents',
      ],
      properties: {
        stages: {
          type: 'array',
          items: {
            required: [
              'order',
              'title',
              'objective',
              'focusAreas',
              'relatedEvidenceIds',
            ],
          },
        },
        newCardIntents: {
          type: 'array',
          items: {
            required: [
              'stageOrder',
              'topic',
              'reason',
              'difficulty',
              'evaluationFocus',
              'suggestedCount',
            ],
          },
        },
      },
    });
    expect(request.outputJsonSchema?.properties).not.toHaveProperty(
      'cardAssignments'
    );
  });

  it('模型不返回程序负责的时长字段时仍允许结构化计划请求', () => {
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-without-timing',
      direction: {
        title: '系统设计训练',
        reason: '证据不足',
        expectedOutcome: '形成可执行训练路径',
        focusDimensions: ['完整度'],
        priority: 'medium',
      },
      evidence: [],
    });

    expect(request.outputJsonSchema?.required).not.toContain(
      'suggestedDurationDays'
    );
    expect(request.outputJsonSchema?.required).not.toContain(
      'suggestedDailyMinutes'
    );
  });

  it('创建请求不把每日分钟作为用户或 AI 的可覆盖输入', () => {
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-derived-budget',
      direction: {
        title: '系统设计训练',
        reason: '证据不足',
        expectedOutcome: '更可信',
        focusDimensions: ['完整度'],
        priority: 'medium',
      },
      evidence: [],
      userOverrides: {
        durationDays: 7,
        dailyMinutes: 99,
        intensity: 'standard',
      },
    });

    const input = JSON.parse(request.question) as {
      userOverrides?: Record<string, unknown>;
    };
    expect(input.userOverrides).toEqual({
      durationDays: 7,
      intensity: 'standard',
    });
  });

  it('计划生成保留方向和修复状态，再按优先级选择完整卡片证据', () => {
    const spec = createReviewPlanGenerationTaskSpec();
    const highEvidence = {
      evidenceId: 'Q2',
      questionTitle: '高优先级题',
      reviewFocus: '关键缺口',
      priority: 'high' as const,
    };
    const lowEvidence = {
      evidenceId: 'Q1',
      questionTitle: '低优先级题',
      reviewFocus: 'L'.repeat(200),
      priority: 'low' as const,
    };
    const taskInput = {
      planId: 'plan-budget',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '更可信',
        focusDimensions: ['说服力'],
        priority: 'high' as const,
      },
      evidence: [lowEvidence, highEvidence],
      optionalContext: { resumeSummary: '很长的可选简历上下文' },
    };
    const tools = createAiContextBudgetTools({
      estimateTokens: text => text.length,
    });
    const coreTokens = JSON.stringify({ direction: taskInput.direction }).length;

    const selected = spec.contextPolicy?.selectInput(taskInput, {
      inputBudgetTokens: coreTokens + JSON.stringify(highEvidence).length,
      tools,
    });

    expect(selected?.evidence).toEqual([highEvidence]);
    expect(selected?.optionalContext).toBeUndefined();
  });

  it('修复请求携带上一版候选计划以保留已正确内容', () => {
    const previousProposal = {
      title: '已有标题',
      goal: '已有目标',
      rationale: '已有依据',
      suggestedDurationDays: 7,
      suggestedDailyMinutes: 30,
      stages: [],
      cardAssignments: [],
      newCardIntents: [],
      successCriteria: [],
    };
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-repair',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '更可信',
        focusDimensions: ['说服力'],
        priority: 'high',
      },
      evidence: [],
      repairRequirements: ['训练阶段'],
      previousProposal,
    });

    expect(JSON.parse(request.question)).toMatchObject({
      repairRequirements: ['训练阶段'],
      previousProposal,
    });
  });

  it('把程序生成的阶段骨架作为受信输入，并要求 AI 只补充语义', () => {
    const stageSkeleton = [
      {
        order: 1,
        template: 'baseline' as const,
        policySummary: '建立全部卡片的初始基线',
      },
      {
        order: 2,
        template: 'stabilize' as const,
        policySummary: '通过间隔回忆稳定整体掌握',
      },
    ];
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-skeleton',
      direction: {
        title: '系统设计训练',
        reason: '需要稳定回答',
        expectedOutcome: '能说明边界和验证',
        focusDimensions: ['可靠性'],
        priority: 'high',
      },
      stageSkeleton,
      evidence: [
        {
          evidenceId: 'Q1',
          questionTitle: '缓存一致性',
          reviewFocus: '补齐边界',
          priority: 'high',
        },
      ],
    });

    expect(JSON.parse(request.question)).toMatchObject({ stageSkeleton });
    expect(request.systemPrompt).toContain(
      '阶段数量和顺序必须与 stageSkeleton 完全一致'
    );
    expect(request.systemPrompt).toContain('relatedEvidenceIds 只是重点卡建议');
    expect(request.systemPrompt).toContain('successCriteria 仅用于追溯');
  });

  it('阶段示例跟随程序骨架数量而变化，避免弱模型照抄固定阶段', () => {
    const stageSkeleton = [
      {
        order: 1,
        template: 'baseline' as const,
        policySummary: '建立基线',
      },
      {
        order: 2,
        template: 'stabilize' as const,
        policySummary: '稳定掌握',
      },
      {
        order: 3,
        template: 'transfer' as const,
        policySummary: '迁移验证',
      },
    ];
    const request = createReviewPlanGenerationTaskSpec().composeRequest({
      planId: 'plan-stage-example',
      direction: {
        title: '阶段训练',
        reason: '需要完整推进',
        expectedOutcome: '稳定掌握',
        focusDimensions: ['完整度'],
        priority: 'high',
      },
      stageSkeleton,
      evidence: [],
    });
    const exampleText = request.systemPrompt
      ?.split('完整输出示例：')[1]
      ?.split('\n示例结束。')[0];
    const example = JSON.parse(exampleText ?? '{}') as {
      stages?: Array<{ order: number }>;
    };

    expect(example.stages?.map(stage => stage.order)).toEqual([1, 2, 3]);
  });

  it('弱模型缺少非关键区块时保留已有内容供客户端计算完整度', () => {
    const spec = createReviewPlanGenerationTaskSpec();
    const result = spec.resultContract.resolve({
      rawText: JSON.stringify({
        title: '表达补强',
        goal: '提升回答可信度',
        suggestedDurationDays: 10,
        stages: [{ order: 1, title: '证据训练', objective: '补齐事实链' }],
      }),
    }).result;

    expect(result).toMatchObject({
      title: '表达补强',
      goal: '提升回答可信度',
      suggestedDurationDays: 10,
      stages: [{ order: 1, title: '证据训练', objective: '补齐事实链' }],
      cardAssignments: [],
      newCardIntents: [],
      successCriteria: [],
    });
  });

  it('不把缺少覆盖率的 AI 分数规则用零值修补成合法规则', () => {
    const result = createReviewPlanGenerationTaskSpec().resultContract.resolve({
      rawText: JSON.stringify({
        title: '表达补强',
        goal: '提升回答可信度',
        suggestedDurationDays: 10,
        suggestedDailyMinutes: 20,
        stages: [
          {
            order: 1,
            title: '证据训练',
            objective: '补齐事实链',
            successCriteria: [{ type: 'ai_score_threshold', score: 80 }],
          },
        ],
        cardAssignments: [],
        newCardIntents: [],
        successCriteria: [{ type: 'ai_score_threshold', score: 80 }],
      }),
    }).result;

    expect(result.stages[0]?.successCriteria).toEqual([]);
    expect(result.successCriteria).toEqual([]);
  });

  it('保留新卡意图的主阶段顺序供持久化映射', () => {
    const result = createReviewPlanGenerationTaskSpec().resultContract.resolve({
      rawText: JSON.stringify({
        title: '表达补强',
        goal: '提升回答可信度',
        suggestedDurationDays: 10,
        suggestedDailyMinutes: 20,
        stages: [],
        cardAssignments: [],
        newCardIntents: [
          {
            stageOrder: 2,
            topic: '补偿机制对比',
            reason: '现有卡片未覆盖',
            difficulty: 'intermediate',
            evaluationFocus: ['适用边界'],
            suggestedCount: 1,
          },
        ],
        successCriteria: [],
      }),
    }).result;

    expect(result.newCardIntents[0]?.stageOrder).toBe(2);
  });
});
