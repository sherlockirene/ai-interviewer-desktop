// 面试官首题应用服务测试，验证复用共享上下文和原始结果请求链路。

import { describe, expect, it, vi } from 'vitest';
import { InterviewerReviewApplicationService } from '../InterviewerReviewApplicationService';
import { UnifiedAiRequestOrchestrator } from 'renderer/application/flows/ai/aiRequestExecution';
import { createAiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';

describe('InterviewerReviewApplicationService first question', () => {
  it('业务层只消费统一 Outcome，不再调用裸结果入口', async () => {
    const executeAiTask = vi.fn();
    const service = new InterviewerReviewApplicationService({
      runtime: {
        aiFacade: { executeAiTask: executeAiTask } as never,
        contextAssembler: { assemble: vi.fn() },
        memoryProvider: {} as never,
        getMemoryConfig: () => ({
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermN: 3,
          longTermTopK: 3,
          knowledgeBaseIds: [],
        }),
        getAiRequestTimeoutMs: () => 60_000,
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });
    /** 测试用的已交付首题结果，验证业务只依赖领域结果。 */
    const deliveredResult = {
      questionText: '解释 C++20 协程帧何时创建和销毁。',
      referenceAnswer: {
        summary: '说明协程帧生命周期。',
        keyPoints: ['创建时机', '销毁责任'],
        explanation: '应覆盖调用方分配、final_suspend 与 destroy。',
      },
      evaluationFocus: ['语言机制', '资源安全'],
      difficulty: 'advanced',
      rationale: '用户指定 C++，岗位关注高并发。',
    };
    const outcomeEntry = vi
      .spyOn(UnifiedAiRequestOrchestrator.prototype, 'executeWaitTask')
      .mockImplementation(async request => {
        // 中文：模拟真实 Runner 先提供生命周期，Delivery 才能发布终态。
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
      const delivery = await service.generateFirstQuestion({
        sessionId: 'session-outcome',
        userDirection: 'C++20 协程',
      });
      expect(delivery.outcome).toEqual({
        status: 'complete',
        result: deliveredResult,
        terminalReason: 'completed',
      });
      await delivery.discard();
      expect(outcomeEntry).toHaveBeenCalledTimes(1);
    } finally {
      outcomeEntry.mockRestore();
    }
  });

  it('exposes first-question generation on the interviewer application service', () => {
    const service = new InterviewerReviewApplicationService({
      runtime: {
        aiFacade: {} as never,
        contextAssembler: { assemble: vi.fn() },
        memoryProvider: {} as never,
        getMemoryConfig: () => ({
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermN: 3,
          longTermTopK: 3,
          knowledgeBaseIds: [],
        }),
        getAiRequestTimeoutMs: () => 60_000,
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });

    expect(
      (
        service as unknown as {
          generateFirstQuestion?: unknown;
        }
      ).generateFirstQuestion
    ).toBeTypeOf('function');
  });

  it('assembles enabled knowledge and interview context before one shared AI request', async () => {
    const assembleStructured = vi.fn().mockResolvedValue({
      question: 'C++20 协程',
      context: '知识库命中：协程帧与 promise_type。',
      prompt: 'unused',
    });
    const executeAiTask = vi.fn().mockResolvedValue({
      rawText: JSON.stringify({
        questionText: '解释 C++20 协程帧何时创建和销毁。',
        referenceAnswer: {
          summary: '说明协程帧生命周期。',
          keyPoints: ['创建时机', '销毁责任'],
          explanation: '应覆盖调用方分配、final_suspend 与 destroy。',
        },
        evaluationFocus: ['语言机制', '资源安全'],
        difficulty: 'advanced',
        rationale: '用户指定 C++，岗位关注高并发。',
      }),
    });
    const service = new InterviewerReviewApplicationService({
      runtime: {
        aiFacade: { executeAiTask: executeAiTask } as never,
        contextAssembler: {
          assemble: vi.fn(),
          assembleStructured,
        },
        memoryProvider: { search: vi.fn() } as never,
        getMemoryConfig: () => ({
          shortTermEnabled: true,
          longTermEnabled: true,
          shortTermN: 6,
          longTermTopK: 4,
          knowledgeBaseIds: ['kb-cpp'],
        }),
        getAiRequestTimeoutMs: () => 60_000,
        getInterviewContext: () => ({
          enabled: true,
          promptContext: '候选人有后端经验；岗位要求 C++ 高并发。',
        }),
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });

    const result = await service.generateFirstQuestion({
      sessionId: 'session-1',
      userDirection: 'C++20 协程',
    });

    expect(assembleStructured).toHaveBeenCalledWith(
      expect.objectContaining({
        question: expect.stringContaining('C++20 协程'),
        shortTermEntries: [],
        shortTermEnabled: false,
        longTermEnabled: true,
        longTermTopK: 4,
        knowledgeBaseIds: ['kb-cpp'],
      })
    );
    expect(executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: expect.stringMatching(
          /<resume_job_context>\n候选人有后端经验；岗位要求 C\+\+ 高并发。[\s\S]*<knowledge_context>\n知识库命中：协程帧与 promise_type。[\s\S]*<user_direction>\nC\+\+20 协程/
        ),
        requestMeta: expect.objectContaining({
          taskType: 'interviewer-first-question',
          scopeKey: 'interviewer-first-question:session:session-1',
        }),
        resourcePolicy: expect.objectContaining({
          latencyClass: 'interactive',
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
          inputEstimateScope: 'text_only',
          estimatedInputTokens: expect.any(Number),
          contextWindowTokens: expect.any(Number),
        }),
        outputJsonSchema: expect.objectContaining({ type: 'object' }),
      }),
      expect.any(Object)
    );
    expect(result.outcome).toMatchObject({
      status: 'complete',
      result: {
        questionText: '解释 C++20 协程帧何时创建和销毁。',
      },
    });
    await result.discard();
  });

  it('设置更新后，首题知识检索使用新的记忆依赖', async () => {
    /** 中文：设置更新前的上下文组装器，必须不再被后续请求使用。 */
    const firstContextAssembler = {
      assembleStructured: vi.fn().mockResolvedValue({
        question: '旧上下文',
        context: '旧知识库内容',
        prompt: 'unused',
      }),
      assemble: vi.fn(),
    };
    /** 中文：设置更新后的上下文组装器，代表新的 Embedding 路由。 */
    const secondContextAssembler = {
      assembleStructured: vi.fn().mockResolvedValue({
        question: '新上下文',
        context: '新知识库内容',
        prompt: 'unused',
      }),
      assemble: vi.fn(),
    };
    /** 中文：首题请求所需的有效结构化结果。 */
    const executeAiTask = vi.fn().mockResolvedValue({
      rawText: JSON.stringify({
        questionText: '解释新的 Embedding 路由',
        referenceAnswer: {
          summary: '说明路由更新',
          keyPoints: ['依赖刷新'],
          explanation: '后续请求应使用新依赖。',
        },
        evaluationFocus: ['架构边界'],
        difficulty: 'intermediate',
        rationale: '验证设置变更后的运行时更新。',
      }),
    });
    const service = new InterviewerReviewApplicationService({
      runtime: {
        aiFacade: { executeAiTask: executeAiTask } as never,
        contextAssembler: firstContextAssembler,
        memoryProvider: { search: vi.fn() } as never,
        getMemoryConfig: () => ({
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 0,
          longTermTopK: 3,
          knowledgeBaseIds: ['kb-new'],
        }),
        getAiRequestTimeoutMs: () => 60_000,
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });

    service.updateMemoryDeps(
      { search: vi.fn() } as never,
      secondContextAssembler
    );

    const result = await service.generateFirstQuestion({
      sessionId: 'session-updated-deps',
      userDirection: 'Embedding 路由',
    });

    expect(firstContextAssembler.assembleStructured).not.toHaveBeenCalled();
    expect(secondContextAssembler.assembleStructured).toHaveBeenCalledTimes(1);
    await result.discard();
  });

  it('requires a direction when all effective first-question contexts are empty', async () => {
    const executeAiTask = vi.fn().mockResolvedValue({
      rawText: '{}',
    });
    const service = new InterviewerReviewApplicationService({
      runtime: {
        aiFacade: { executeAiTask: executeAiTask } as never,
        contextAssembler: { assemble: vi.fn() },
        memoryProvider: {} as never,
        getMemoryConfig: () => ({
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermN: 3,
          longTermTopK: 3,
          knowledgeBaseIds: [],
        }),
        getAiRequestTimeoutMs: () => 60_000,
        getInterviewContext: () => ({
          enabled: true,
          promptContext: '   ',
        }),
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });

    await expect(
      service.generateFirstQuestion({
        sessionId: 'session-empty',
        userDirection: '   ',
      })
    ).rejects.toThrow('interviewer_first_question_direction_required');
    expect(executeAiTask).not.toHaveBeenCalled();
  });

  it('requires a direction when enabled knowledge retrieval degrades to empty', async () => {
    const executeAiTask = vi.fn();
    const service = new InterviewerReviewApplicationService({
      runtime: {
        aiFacade: { executeAiTask: executeAiTask } as never,
        contextAssembler: {
          assemble: vi.fn(),
          assembleStructured: vi.fn().mockRejectedValue(new Error('offline')),
        },
        memoryProvider: {} as never,
        getMemoryConfig: () => ({
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 3,
          longTermTopK: 3,
          knowledgeBaseIds: ['kb-enabled'],
        }),
        getAiRequestTimeoutMs: () => 60_000,
        getInterviewContext: () => ({ enabled: false }),
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });

    await expect(
      service.generateFirstQuestion({ sessionId: 'session-kb-offline' })
    ).rejects.toThrow('interviewer_first_question_direction_required');
    expect(executeAiTask).not.toHaveBeenCalled();
  });
});

it('模拟出题调用独立任务并携带当前回答和难度', async () => {
  const service = new InterviewerReviewApplicationService({
    runtime: { aiFacade: {} as never, contextAssembler: { assemble: vi.fn() }, memoryProvider: {} as never, getMemoryConfig: () => ({ shortTermEnabled: false, longTermEnabled: false, shortTermN: 0, longTermTopK: 0, knowledgeBaseIds: [] }), getAiRequestTimeoutMs: () => 60000, getInterviewContext: () => ({ enabled: true, promptContext: '后端岗位' }) },
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }, getCards: () => [],
  });
  const run = vi.spyOn(UnifiedAiRequestOrchestrator.prototype, 'executeWaitTask').mockImplementation(async request => {
    request.onLifecycle?.(createAiTaskLifecycle({ taskType: request.spec.taskType, requestId: 1 }));
    return { status: 'complete', result: { questionText: '如何保证一致性？', referenceAnswer: { summary: '重试', keyPoints: ['对账'], explanation: '补偿' }, evaluationFocus: ['一致性'], difficulty: 'advanced', rationale: '相关' }, terminalReason: 'completed' } as never;
  });
  try {
    const operation = (service as unknown as { generateMockQuestion?: (input: { sessionId: string; difficulty: 'challenge'; previousQuestion: string; candidateAnswer: string }) => Promise<{ discard: () => Promise<void> }> }).generateMockQuestion;
    expect(operation).toBeTypeOf('function');
    if (!operation) return;
    const delivery = await operation.call(service, { sessionId: 's1', difficulty: 'challenge', previousQuestion: '缓存如何更新？', candidateAnswer: '删除后重试' });
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ spec: expect.objectContaining({ taskType: 'mock-interview-question' }), input: expect.objectContaining({ interviewContext: '后端岗位', candidateAnswer: '删除后重试', difficulty: 'challenge' }) }));
    await delivery.discard();
  } finally { run.mockRestore(); }
});

it('模拟出题使用本场资料，即使实时面试上下文开关关闭', async () => {
  const service = new InterviewerReviewApplicationService({
    runtime: { aiFacade: {} as never, contextAssembler: { assemble: vi.fn() }, memoryProvider: {} as never, getMemoryConfig: () => ({ shortTermEnabled: false, longTermEnabled: false, shortTermN: 0, longTermTopK: 0, knowledgeBaseIds: [] }), getAiRequestTimeoutMs: () => 60000, getInterviewContext: () => ({ enabled: false, promptContext: '候选人简历及目标岗位' }) },
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }, getCards: () => [],
  });
  const run = vi.spyOn(UnifiedAiRequestOrchestrator.prototype, 'executeWaitTask').mockImplementation(async request => {
    request.onLifecycle?.(createAiTaskLifecycle({ taskType: request.spec.taskType, requestId: 1 }));
    return { status: 'complete', result: { questionText: '项目中如何设计缓存？', referenceAnswer: { summary: '缓存', keyPoints: ['一致性'], explanation: '说明' }, evaluationFocus: ['设计'], difficulty: 'intermediate', rationale: '相关' }, terminalReason: 'completed' } as never;
  });
  try {
    const delivery = await service.generateMockQuestion({ sessionId: 's1', difficulty: 'standard' });
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ input: expect.objectContaining({ interviewContext: '候选人简历及目标岗位' }) }));
    await delivery.discard();
  } finally { run.mockRestore(); }
});
