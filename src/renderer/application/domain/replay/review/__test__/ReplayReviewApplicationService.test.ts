import { describe, expect, it, vi } from 'vitest';

import { ReplayReviewApplicationService } from '../ReplayReviewApplicationService';
import type { ReplayAiRuntime } from '../../core/ai/replayAiRuntime';
import { UnifiedAiRequestOrchestrator } from 'renderer/application/flows/ai/aiRequestExecution';
import { createAiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import {
  readAiTaskBusinessResult,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type { CardReviewInput, CardReviewResult } from '../types';
import type { ReplaySessionReviewV2Result } from 'lib/ai/resultInterpreters/interpretReplayReviewResult';
import type { ReviewAiSourceMetadata } from '../types';

vi.mock('lib/debug/aiTaskDebug', async importOriginal => {
  const actual = await importOriginal<typeof import('lib/debug/aiTaskDebug')>();
  return {
    ...actual,
    writeAiTaskDebugFile: vi.fn().mockResolvedValue(undefined),
  };
});

import { writeAiTaskDebugFile } from 'lib/debug/aiTaskDebug';

const createRuntime = (rawText: string): ReplayAiRuntime => ({
  aiFacade: {
    executeAiTask: vi.fn(async input => ({
      rawText,
      answer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      requestMeta: input.requestMeta,
    })),
    cancelAiTask: vi.fn(),
  },
  contextAssembler: {
    assembleAsMessages: vi.fn(),
    assembleStructured: vi.fn(),
    assemble: vi.fn(),
  },
  memoryProvider: {
    search: vi.fn(),
    write: vi.fn(),
  },
  getMemoryConfig: () => ({
    shortTermEnabled: false,
    longTermEnabled: false,
    shortTermN: 0,
    longTermTopK: 0,
  }),
  getAiRequestTimeoutMs: () => 10000,
});

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

/** 测试用的只读业务 Handler；验证 ApplicationService 透传统一 delivery。 */
const passThrough = <TResult>(): AiTaskBusinessResultHandler<
  TResult,
  TResult
> => ({
  handle: (delivery: AiTaskBusinessDelivery<TResult>) =>
    readAiTaskBusinessResult(delivery),
});

describe('ReplayReviewApplicationService', () => {
  it('业务 Handler 完成统一提交后，Debug 从同一个 delivery 收口', async () => {
    vi.mocked(writeAiTaskDebugFile).mockClear();
    const runtime = createRuntime(
      JSON.stringify({
        intent: '考察状态管理',
        expectedCapabilities: ['React'],
        reviewFocus: '复习状态边界',
        priority: 'medium',
      })
    );
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });
    const input: CardReviewInput = {
      sessionId: 'session-debug-order',
      cardId: 'card-debug-order',
      questionText: '解释 useState',
      referenceAnswer: { summary: '本地状态', keyPoints: ['组件内状态'] },
      inputCompleteness: 'with_reference',
      inputHash: 'hash-debug-order',
    };
    let delivery: AiTaskBusinessDelivery<CardReviewResult> | undefined;
    await service.executeCardReview(input, {
      handle: async currentDelivery => {
        delivery = currentDelivery;
        await currentDelivery.complete({ persist: async () => true });
        return readAiTaskBusinessResult(currentDelivery);
      },
    });

    expect(delivery).toBeDefined();
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({ taskType: 'replay-card-review' }),
      })
    );
  });

  it('业务层只消费统一 Outcome，不再调用裸结果入口', async () => {
    const runtime = createRuntime('{}');
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });
    /** 测试用的已交付卡片复盘结果，验证业务不读取 Provider 原文。 */
    const deliveredResult = {
      intent: '考察状态管理',
      expectedCapabilities: ['React'],
      reviewFocus: '复习状态边界',
      priority: 'medium',
    } satisfies CardReviewResult;
    const outcomeEntry = vi
      .spyOn(UnifiedAiRequestOrchestrator.prototype, 'executeWaitTask')
      .mockImplementation(async request => {
        // 中文：模拟真实 Runner 先发布生命周期，Delivery 才能绑定统一交付作用域。
        request.onLifecycle?.(
          createAiTaskLifecycle({
            taskType: 'replay-card-review',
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
        service.executeCardReview({
          sessionId: 'session-outcome',
          cardId: 'card-outcome',
          questionText: '解释 useState',
          referenceAnswer: {
            summary: '本地状态',
            keyPoints: ['组件内状态'],
          },
          inputCompleteness: 'with_reference',
          inputHash: 'hash-outcome',
          candidateAnswerText: 'useState 管理组件状态。',
        }, passThrough<CardReviewResult>())
      ).resolves.toBe(deliveredResult);
      expect(outcomeEntry).toHaveBeenCalledTimes(1);
    } finally {
      outcomeEntry.mockRestore();
    }
  });

  it('计划生成返回可延迟提交的统一 delivery，并在提交后写 debug', async () => {
    const runtime = createRuntime(JSON.stringify({
      title: '表达补强', goal: '讲清失败闭环', rationale: '证据不足',
      suggestedDurationDays: 14, suggestedDailyMinutes: 20,
      stages: [
        { order: 1, title: '边界', objective: '识别失败窗口', focusAreas: ['失败窗口'], relatedEvidenceIds: ['Q1'], successCriteria: [{ type: 'minimum_attempts', count: 2 }] },
        { order: 2, title: '验证', objective: '说明验证指标', focusAreas: ['验证'], relatedEvidenceIds: ['Q1'], successCriteria: [{ type: 'minimum_attempts', count: 2 }] },
      ],
      cardAssignments: [{ evidenceId: 'Q1', stageOrder: 1, priority: 'high', reason: '关键证据' }],
      newCardIntents: [], successCriteria: [{ type: 'card_coverage', rate: 1 }],
    }));
    const service = new ReplayReviewApplicationService({ runtime, logger: createLogger(), getCards: () => [] });

    const delivery = await service.executeReviewPlanGeneration({
      planId: 'plan-1', directionProposalId: 'direction-1',
      direction: { title: '表达补强', reason: '证据不足', expectedOutcome: '讲清闭环', focusDimensions: ['完整度'], priority: 'high' },
      evidence: [{ evidenceId: 'Q1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high' }],
    });

    await expect(
      delivery.complete({ persist: async () => true })
    ).resolves.toMatchObject({
      status: 'completed',
      persistence: 'succeeded',
    });
    const result = readAiTaskBusinessResult(delivery);

    expect(result.title).toBe('表达补强');
    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(expect.objectContaining({
      requestMeta: expect.objectContaining({ taskType: 'review-plan-generation' }),
      resourcePolicy: expect.objectContaining({
        latencyClass: 'background',
        maxOutputTokens: 8192,
        generationLimitScope: 'total',
        inputEstimateScope: 'text_only',
        estimatedInputTokens: expect.any(Number),
        contextWindowTokens: expect.any(Number),
      }),
    }), expect.any(Object));
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(expect.objectContaining({
      requestContext: expect.objectContaining({ taskType: 'review-plan-generation' }),
      promptDiagnostics: expect.objectContaining({ taskType: 'review-plan-generation' }),
    }));
  });

  it('preserves structured selection error fields in review-plan debug payload', async () => {
    const runtime = createRuntime('');
    const error = {
      name: 'Error',
      message: 'provider_not_configured',
      code: 'provider_not_configured',
      reason: 'missing_model',
      phase: 'selection',
    };
    if (!runtime.aiFacade.executeAiTask) {
      throw new Error('executeAiTask mock is required');
    }
    vi.mocked(runtime.aiFacade.executeAiTask).mockRejectedValueOnce(
      error
    );
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    const failedDelivery = await service.executeReviewPlanGeneration({
      planId: 'plan-debug-selection',
      directionProposalId: 'direction-1',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '讲清闭环',
        focusDimensions: ['完整度'],
        priority: 'high',
      },
      evidence: [],
    });
    expect(failedDelivery.outcome).toMatchObject({
      status: 'failed',
      error: { ...error, aiTaskPhase: 'provider_transport' },
    });
    await failedDelivery.discard();

    const debugPayload = vi.mocked(writeAiTaskDebugFile).mock.calls.at(-1)?.[0];
    expect(debugPayload?.error).toMatchObject({
      name: 'Error',
      message: 'provider_not_configured',
      code: 'provider_not_configured',
      reason: 'missing_model',
      phase: 'selection',
      aiTaskPhase: 'provider_transport',
    });
  });

  it('executes card review through shared raw-result AI path', async () => {
    const runtime = createRuntime(
      JSON.stringify({
        intent: '考察状态管理',
        expectedCapabilities: ['React'],
        reviewFocus: '复习状态边界',
        priority: 'medium',
      })
    );
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    const input: CardReviewInput = {
      sessionId: 'session-1',
      cardId: 'card-1',
      questionText: '解释 useState',
      referenceAnswer: {
        summary: '本地状态',
        keyPoints: ['组件内状态'],
      },
      inputCompleteness: 'with_reference',
      inputHash: 'hash-1',
    };

    const result = await service.executeCardReview(
      input,
      passThrough<CardReviewResult>()
    );

    expect(result.intent).toBe('考察状态管理');
    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'replay-card-review',
          scopeKey: 'replay-card-review:session:session-1:card:card-1',
        }),
        resourcePolicy: expect.objectContaining({
          latencyClass: 'background',
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
          inputEstimateScope: 'text_only',
          estimatedInputTokens: expect.any(Number),
          contextWindowTokens: expect.any(Number),
        }),
        outputJsonSchema: expect.objectContaining({
          type: 'object',
          required: [
            'intent',
            'expectedCapabilities',
            'reviewFocus',
            'priority',
          ],
        }),
      })
      , expect.any(Object)
    );
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({ taskType: 'replay-card-review' }),
        rawInput: expect.stringContaining('解释 useState'),
        rawOutput: expect.stringContaining('考察状态管理'),
        interpretation: expect.objectContaining({
          parsedResult: expect.objectContaining({ intent: '考察状态管理' }),
        }),
        promptDiagnostics: expect.objectContaining({
          taskType: 'replay-card-review',
          systemPromptPresent: true,
          systemPromptLength: expect.any(Number),
          systemPromptHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          resourcePolicy: expect.objectContaining({
            final: expect.objectContaining({ latencyClass: 'background' }),
            estimatedInputTokens: expect.any(Number),
          }),
        }),
      })
    );
    const debugPayload = vi.mocked(writeAiTaskDebugFile).mock.calls.at(-1)?.[0];
    expect(debugPayload).not.toHaveProperty('systemPrompt');
  });

  it('executes session review through shared raw-result AI path', async () => {
    const runtime = createRuntime(
      JSON.stringify({
        overallSummary: '整体需要加强边界表达。',
        trendExplanation: '本轮后段回答更稳定。',
        stableStrengths: ['结论清楚'],
        recurringGaps: ['边界不足'],
        dimensionInsights: {},
        priorityCardExplanations: [{ evidenceId: 'Q1', reason: '边界缺口明显' }],
        studyPhases: [],
      })
    );
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });
    const reviewedCards = [
      {
        evidenceId: 'Q1',
        order: 1,
        questionTitle: '解释 useState',
        totalScore: 72,
        dimensions: { relevance: { score: 80, evidence: '回答切题' } },
        summary: '方向正确但边界不足。',
        reviewFocus: '补齐状态边界',
        priority: 'medium' as const,
      },
    ];

    const result = await service.executeSessionReview({
      sessionId: 'session-1',
      aggregate: {
        validCardCount: 1,
        overallScore: 72,
      },
      reviewedCards,
      excludedCards: [{ evidenceId: 'Q2', reason: 'unreviewed' }],
    }, passThrough<ReplaySessionReviewV2Result & ReviewAiSourceMetadata>());

    expect(result.overallSummary).toBe('整体需要加强边界表达。');
    expect(result.trendExplanation).toBe('本轮后段回答更稳定。');
    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'replay-session-review',
          scopeKey: 'replay-session-review:session:session-1',
        }),
        resourcePolicy: expect.objectContaining({
          latencyClass: 'background',
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
          inputEstimateScope: 'text_only',
          estimatedInputTokens: expect.any(Number),
          contextWindowTokens: expect.any(Number),
        }),
      }),
      expect.any(Object)
    );
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({ taskType: 'replay-session-review' }),
        rawInput: expect.stringContaining('Q1'),
        rawOutput: expect.stringContaining('整体需要加强边界表达'),
        interpretation: expect.objectContaining({
          parsedResult: expect.objectContaining({
            overallSummary: '整体需要加强边界表达。',
          }),
        }),
      })
    );
    const debugPayload = vi.mocked(writeAiTaskDebugFile).mock.calls.at(-1)?.[0];
    expect(debugPayload?.rawInput).toContain('overallScore');
    expect(debugPayload?.rawInput).toContain('Q2');
    expect(debugPayload?.rawInput).not.toContain('session-1');
    expect(debugPayload?.rawInput).not.toContain('card-1');
  });

  it('保留供应商 length 结束原因供整轮复盘标记截断', async () => {
    const runtime = createRuntime(
      JSON.stringify({
        overallSummary: '已恢复截断前的有效总结。',
        trendExplanation: '',
        stableStrengths: [],
        recurringGaps: [],
        dimensionInsights: {},
        priorityCardExplanations: [],
        studyPhases: [],
      })
    );
    if (!runtime.aiFacade.executeAiTask) {
      throw new Error('executeAiTask mock is required');
    }
    vi.mocked(runtime.aiFacade.executeAiTask).mockResolvedValueOnce({
      rawText: JSON.stringify({
        overallSummary: '已恢复截断前的有效总结。',
      }),
      _streamDebug: {
        completion: {
          done: true,
          doneReason: 'length',
          promptTokenCount: 3707,
          outputTokenCount: 389,
        },
      },
    });
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    const result = await service.executeSessionReview({
      sessionId: 'session-truncated',
      aggregate: {},
      reviewedCards: [],
      excludedCards: [],
    }, passThrough<ReplaySessionReviewV2Result & ReviewAiSourceMetadata>());

    expect(result.completionReason).toBe('length');
  });

  it('writes debug file with raw output when card review parsing fails', async () => {
    const runtime = createRuntime('不是 JSON');
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    await expect(
      service.executeCardReview({
        sessionId: 'session-1',
        cardId: 'card-1',
        questionText: '解释 useState',
        referenceAnswer: {
          summary: '本地状态',
          keyPoints: ['组件内状态'],
        },
        inputCompleteness: 'with_reference',
        inputHash: 'hash-1',
      }, passThrough<CardReviewResult>())
    ).rejects.toThrow('invalid_replay_card_review');

    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({ taskType: 'replay-card-review' }),
        rawInput: expect.stringContaining('解释 useState'),
        rawOutput: '不是 JSON',
        error: expect.objectContaining({
          message: 'invalid_replay_card_review',
        }),
      })
    );
  });
});
