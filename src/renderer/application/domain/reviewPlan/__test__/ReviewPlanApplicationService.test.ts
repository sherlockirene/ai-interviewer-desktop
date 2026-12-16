// 复盘计划业务应用服务测试。

import { writeAiTaskDebugFile } from 'lib/debug/aiTaskDebug';
import type { ReplayAiRuntime } from 'renderer/application/domain/replay/core/ai/replayAiRuntime';
import { UnifiedAiRequestOrchestrator } from 'renderer/application/flows/ai/aiRequestExecution';
import { createAiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type {
  ReviewPlanAdjustmentTaskInput,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanAdjustmentResult,
  ReviewPlanAiDiagnosisResult,
} from 'shared/review-plan/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ReviewPlanApplicationService } from '../ReviewPlanApplicationService';

vi.mock('lib/debug/aiTaskDebug', async importOriginal => {
  const actual = await importOriginal<typeof import('lib/debug/aiTaskDebug')>();
  return {
    ...actual,
    writeAiTaskDebugFile: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock(
  'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings',
  () => ({
    resolveAiTaskExecutionPolicyFromSettings: vi.fn(() => ({
      resourcePolicy: {
        generationLimitScope: 'total',
        maxOutputTokens: 1024,
        inputBudgetTokens: 7000,
        contextWindowTokens: 12000,
        latencyClass: 'background',
      },
      diagnostics: {
        source: 'custom',
        configuredOverride: { inputCeilingTokens: 7000 },
        modelCapabilityKnown: true,
        clamped: false,
        runtimeContextWindowConfigurable: true,
      },
    })),
  })
);

const snapshot = {
  plan: {
    title: '计划',
    goal: '目标',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard',
    elapsedDays: 1,
    remainingDays: 6,
  },
  execution: {
    planProgress: 20,
    stageTargetProgress: 10,
    todayScheduledCount: 1,
    todayCompletedCount: 0,
    aiReviewCoverage: 100,
    memoryCounts: { new: 1, learning: 0, review: 0, relearning: 0 },
    queue: { readyCount: 1, laterCount: 0, deferredCount: 0, overdueCount: 0 },
  },
  stages: [],
  triggers: [
    { code: 'repeated_difficulty', tone: 'focus', evidenceRefs: ['C1'] },
  ],
  evidenceCards: [
    {
      cardRef: 'C1',
      stageRef: 'S1',
      priority: 'high',
      questionTitle: '题目',
      attempts: [],
    },
  ],
  inputCompleteness: {
    availableCardCount: 1,
    includedCardCount: 1,
    availableAttemptCount: 0,
    includedAttemptCount: 0,
    budgetLimited: false,
  },
} satisfies ReviewPlanDiagnosisTaskInput;

const createRuntime = (): ReplayAiRuntime => ({
  aiFacade: {
    executeAiTask: vi.fn(async input => ({
      rawText: JSON.stringify({
        summary: '需要集中补齐失败闭环。',
        confidence: { level: 'medium', reason: '只有一张卡' },
        insights: [
          {
            title: '失败闭环不足',
            detail: '需要补充边界。',
            tone: 'focus',
            triggerCodes: ['repeated_difficulty'],
            evidenceRefs: ['C1'],
          },
        ],
        actionIntents: [],
      }),
      requestMeta: input.requestMeta,
    })),
    cancelAiTask: vi.fn(),
  },
  contextAssembler: {
    assembleAsMessages: vi.fn(),
    assembleStructured: vi.fn(),
    assemble: vi.fn(),
  },
  memoryProvider: { search: vi.fn(), write: vi.fn() },
  getMemoryConfig: () => ({
    shortTermEnabled: false,
    longTermEnabled: false,
    shortTermN: 0,
    longTermTopK: 0,
  }),
  getAiRequestTimeoutMs: () => 10000,
});

const logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

const adjustmentInput: ReviewPlanAdjustmentTaskInput = {
  plan: {
    baseVersionId: 'version-1',
    goal: '补齐失败恢复',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard',
  },
  stages: [
    {
      stageRef: 'S1',
      title: '基础闭环',
      objective: '说清失败补偿',
      kind: 'main',
    },
  ],
  cards: [{ cardRef: 'C1', stageRef: 'S1', priority: 'medium' }],
  diagnosis: {
    summary: '失败恢复证据不足',
    insights: [
      {
        title: '失败闭环不完整',
        detail: '多次回答没有给出补偿路径。',
        evidenceRefs: ['C1'],
      },
    ],
    actionIntents: [
      {
        kind: 'raise_priority',
        summary: '优先复习 C1',
        rationale: '连续困难',
        targetRefs: ['C1'],
      },
    ],
  },
};

/** 读取计划诊断测试中的统一业务交付，模拟真实业务 Handler。 */
const diagnosisHandler: AiTaskBusinessResultHandler<
  ReviewPlanAiDiagnosisResult,
  ReviewPlanAiDiagnosisResult
> = {
  handle: async delivery => {
    if (delivery.outcome.status === 'failed') {
      throw delivery.outcome.error;
    }
    return delivery.outcome.result;
  },
};

/** 读取计划调整测试中的统一业务交付，模拟真实业务 Handler。 */
const adjustmentHandler: AiTaskBusinessResultHandler<
  ReviewPlanAdjustmentResult,
  ReviewPlanAdjustmentResult
> = {
  handle: async delivery => {
    if (delivery.outcome.status === 'failed') {
      throw delivery.outcome.error;
    }
    return delivery.outcome.result;
  },
};

describe('ReviewPlanApplicationService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('业务层只消费统一 Outcome，不再调用裸结果入口', async () => {
    const runtime = createRuntime();
    const service = new ReviewPlanApplicationService({
      runtime,
      logger,
      getCards: () => [],
    });
    /** 测试用的已交付计划诊断结果，验证业务不读取 Provider 原文。 */
    const deliveredResult = {
      status: 'ready',
      proposal: {
        summary: '已识别主要复习缺口。',
        confidence: { level: 'medium', reason: '证据足够' },
        insights: [],
        actionIntents: [],
      },
      coverage: {
        requiredTriggerCodes: [],
        coveredTriggerCodes: [],
        uncoveredTriggerCodes: [],
        coveragePercent: 100,
      },
    } satisfies ReviewPlanAiDiagnosisResult;
    const outcomeEntry = vi
      .spyOn(UnifiedAiRequestOrchestrator.prototype, 'executeWaitTask')
      .mockImplementation(async request => {
        // 中文：模拟真实 Runner 先发布生命周期，Delivery 才能绑定请求作用域。
        request.onLifecycle?.(
          createAiTaskLifecycle({
            taskType: request.spec.taskType,
            requestId: 1,
          })
        );
        return {
          status: 'complete',
          result: deliveredResult,
          terminalReason: 'completed',
        };
      });

    try {
      await expect(
        service.executeDiagnosis(
          { planId: 'plan-outcome', snapshot },
          diagnosisHandler
        )
      ).resolves.toBe(deliveredResult);
      expect(outcomeEntry).toHaveBeenCalledTimes(1);
    } finally {
      outcomeEntry.mockRestore();
    }
  });

  it('复用统一请求、结构化解析、预算和 debug 链路执行诊断', async () => {
    const runtime = createRuntime();
    const service = new ReviewPlanApplicationService({
      runtime,
      logger,
      getCards: () => [],
    });

    const result = await service.executeDiagnosis(
      { planId: 'plan-1', snapshot },
      diagnosisHandler
    );

    expect(result.status).toBe('ready');
    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'review-plan-diagnosis',
        }),
        resourcePolicy: expect.objectContaining({
          generationLimitScope: 'total',
          maxOutputTokens: 1024,
          inputBudgetTokens: 7000,
          contextWindowTokens: 12000,
          latencyClass: 'background',
        }),
        outputJsonSchema: expect.objectContaining({ type: 'object' }),
      }),
      expect.any(Object)
    );
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({
          taskType: 'review-plan-diagnosis',
        }),
        rawInput: expect.stringContaining('repeated_difficulty'),
        interpretation: expect.objectContaining({
          parsedResult: expect.objectContaining({ status: 'ready' }),
        }),
        promptDiagnostics: expect.objectContaining({
          taskType: 'review-plan-diagnosis',
          promptContractVersion: 'review-plan-diagnosis-v3',
          resourcePolicy: expect.objectContaining({
            final: expect.objectContaining({ inputBudgetTokens: 7000 }),
          }),
        }),
      })
    );
  });

  it('诊断失败 debug 保留统一任务阶段和原错误字段', async () => {
    const runtime = createRuntime();
    const error = Object.assign(new Error('schema failed'), {
      code: 'invalid_ai_result',
      reason: 'invalid_review_plan_diagnosis',
      aiTaskPhase: 'task_schema',
    });
    vi.mocked(runtime.aiFacade.executeAiTask!).mockRejectedValueOnce(error);
    const service = new ReviewPlanApplicationService({
      runtime,
      logger,
      getCards: () => [],
    });

    await expect(
      service.executeDiagnosis(
        { planId: 'plan-debug-error', snapshot },
        diagnosisHandler
      )
    ).rejects.toBe(error);

    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({
          taskType: 'review-plan-diagnosis',
        }),
        error: {
          name: 'Error',
          message: 'schema failed',
          code: 'invalid_ai_result',
          reason: 'invalid_review_plan_diagnosis',
          aiTaskPhase: 'task_schema',
        },
      })
    );
  });

  it('仅在完整诊断上执行调整请求并复用统一链路', async () => {
    const runtime = createRuntime();
    vi.mocked(runtime.aiFacade.executeAiTask!).mockResolvedValueOnce({
      rawText: JSON.stringify({
        summary: '提高失败恢复卡片优先级。',
        rationale: 'C1 连续困难。',
        actions: [
          { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
        ],
      }),
    });
    const service = new ReviewPlanApplicationService({
      runtime,
      logger,
      getCards: () => [],
    });

    const result = await service.executeAdjustment(
      {
        planId: 'plan-1',
        diagnosisStatus: 'ready',
        input: adjustmentInput,
      },
      adjustmentHandler
    );

    expect(result.status).toBe('ready');
    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'review-plan-adjustment',
        }),
        resourcePolicy: expect.objectContaining({
          inputBudgetTokens: 7000,
          latencyClass: 'background',
        }),
        outputJsonSchema: expect.objectContaining({ type: 'object' }),
      }),
      expect.any(Object)
    );
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({
          taskType: 'review-plan-adjustment',
        }),
        interpretation: expect.objectContaining({
          parsedResult: expect.objectContaining({ status: 'ready' }),
        }),
      })
    );
  });

  it('拒绝从不完整诊断生成调整候选', async () => {
    const runtime = createRuntime();
    const service = new ReviewPlanApplicationService({
      runtime,
      logger,
      getCards: () => [],
    });

    await expect(
      service.executeAdjustment(
        {
          planId: 'plan-1',
          diagnosisStatus: 'partial',
          input: adjustmentInput,
        },
        adjustmentHandler
      )
    ).rejects.toThrow('review_plan_diagnosis_incomplete');
    expect(runtime.aiFacade.executeAiTask).not.toHaveBeenCalled();
  });
});
