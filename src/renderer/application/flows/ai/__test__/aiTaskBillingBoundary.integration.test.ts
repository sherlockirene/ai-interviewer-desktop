// 连接真实 Preload execution core 与 Renderer TaskRunner 的计费边界组合测试。
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEstimatedAiTokenTelemetry } from 'lib/ai/aiTokenTelemetry';
import { createInterviewContextResumeTaskSpec } from 'lib/ai/taskSpecs/interviewContextTaskSpecs';
import type {
  AiTextTaskInput,
  AiProviderTransportResult,
} from 'lib/ai/types';
import { executeAiTaskExecutionCore } from 'preload/ai/request/aiTaskExecutionCore';
import type { AiTaskProviderCallInput } from 'preload/ai/request/aiTaskProviderCall';
import {
  buildAiTaskRequestContext,
  normalizeAiTaskInput,
  resolveRequestExecutionMeta,
} from 'preload/ai/request/aiTaskRequestContext';
import type { AiTaskSelection } from 'preload/ai/request/aiTaskSelection';
import type { MutableAiRequestState } from 'preload/ai/request/aiRequestManager';
import {
  getUsageLedgerStore,
  resetUsageLedgerStore,
} from 'preload/ai/usage/UsageLedgerStore';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import { executeInterviewContextExtraction } from 'renderer/application/domain/interview/InterviewContextExtractionApplicationService';
import { ReplayReviewApplicationService } from 'renderer/application/domain/replay/review/ReplayReviewApplicationService';
import type { ReplayAiRuntime } from 'renderer/application/domain/replay/core/ai/replayAiRuntime';
import { createAiTaskRuntimeFactory } from 'renderer/application/runtime/factories/createAiTaskRuntime';
import { createTestAiTaskRequestController } from 'renderer/application/flows/ai/__test__/testAiTaskRequestController';
import {
  readAiTaskBusinessResult,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type {
  CardReviewResult,
  ReviewAiSourceMetadata,
} from 'renderer/application/domain/replay/review/types';
import type { ReplaySessionReviewV2Result } from 'lib/ai/resultInterpreters/interpretReplayReviewResult';
import {
  UnifiedAiRequestOrchestrator,
  type UnifiedAiTaskRequestInput,
} from '../aiRequestExecution';

/**
 * File Size and Split Recommendation
 * 本文件仅承担一个跨层验收场景，辅助函数均服务于同一计费边界。当前不拆分，
 * 避免把 Preload 与 Renderer 的测试装配分散后削弱调用顺序的可读性。
 */

const {
  authorizeEgressCall,
  cancelUsageIntent,
  executeAiTaskProviderCall,
  reportEgressOutcome,
  reportUsageSettle,
  reserveUsageIntent,
} = vi.hoisted(() => ({
  authorizeEgressCall: vi.fn(),
  cancelUsageIntent: vi.fn(),
  executeAiTaskProviderCall: vi.fn(),
  reportEgressOutcome: vi.fn(),
  reportUsageSettle: vi.fn(),
  reserveUsageIntent: vi.fn(),
}));

vi.mock('preload/ai/egress/aiEgressAuthorize', () => ({
  authorizeEgressCall,
}));
vi.mock('preload/ai/request/aiTaskProviderCall', () => ({
  executeAiTaskProviderCall: executeAiTaskProviderCall,
}));
vi.mock('preload/ai/egress/aiEgressReport', () => ({
  reportEgressOutcome,
}));
vi.mock('preload/ai/usage/aiUsageSettle', () => ({
  reportUsageSettle,
}));
vi.mock('preload/ai/usage/aiUsageCancel', () => ({
  cancelUsageIntent,
}));
vi.mock('preload/ai/usage/aiUsageReserve', () => ({
  reserveUsageIntent,
}));

/** 当前组合测试覆盖的 Provider 来源。 */
type BillingSource = 'server' | 'byok';

const lifecycleEvents: string[] = [];
/** 中文：记录业务入口实际交给公共 Facade 的任务类型。 */
const businessRequestTaskTypes: string[] = [];
/** 中文：按任务类型提供稳定原始结果，避免业务解释层依赖真实模型。 */
const rawOutputsByTaskType: Record<string, string> = {};
let requestSequence = 0;

/** 中文：创建可手动推进的异步结果，验证业务交付不等待计费网络。 */
const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(promiseResolve => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
};

/** 中文：计费边界测试的最小运行配置，验证 Server/BYOK 共用同一执行核心。 */
const runtimeProviderConfig = {
  apiKey: '',
  baseUrl: 'https://api.example.com',
  model: 'gpt-4o-mini',
};

/** 创建 Server 或 BYOK 使用的最小真实执行选择。 */
const createSelection = (
  /** 当前任务需要验证的 Provider 来源。 */
  source: BillingSource
): AiTaskSelection => ({
  availableProviders: ['openai'],
  route: {
    domain: 'ai',
    providerId: 'openai',
    source,
    model: 'gpt-4o-mini',
    runtimeProvider: 'openai',
    runtimeProviderConfig,
    requestUrl: 'https://api.example.com/chat',
    requestModel: 'gpt-4o-mini',
    fallbackReason: null,
    selectionKey: `ai:openai:${source}:gpt-4o-mini`,
    serverDualChannelPricingProviders: [],
    serverReserveEstimates: {},
    serverReservePolicies: {},
    reasoningConfig: {},
  },
  binding: {
    /** 中文：绑定只提供计费 Endpoint 判断所需的 Provider 能力。 */
    createRuntimeProvider: vi.fn(),
    streamFallbackPolicy: vi.fn(),
    mapProviderError: vi.fn(),
    supportsServerBindingEndpoint: false,
    resolveRequestTarget: vi.fn(),
  },
});

/** 使用真实 Preload execution core 执行一次文本 Provider 请求。 */
const executePreloadTask = async (
  /** Renderer TaskRunner 已组装完成的统一请求。 */
  input: AiTextTaskInput,
  /** 本次测试选择的 Server 或 BYOK 来源。 */
  source: BillingSource
): Promise<AiProviderTransportResult> => {
  requestSequence += 1;
  const requestKey = `billing-boundary:${source}:${requestSequence}`;
  const normalizedInput = normalizeAiTaskInput(input);
  const selection = createSelection(source);
  const requestContext = buildAiTaskRequestContext({
    normalizedInput,
    selection: selection.route,
    telemetryRequestKey: requestKey,
  });
  const requestState: MutableAiRequestState = { requestsByScope: {} };
  getUsageLedgerStore().create(requestKey);

  const result = await executeAiTaskExecutionCore({
    telemetryRequestKey: requestKey,
    normalizedInput,
    selection,
    envelope: requestContext.envelope,
    requestContext,
    executionTelemetry: {
      /** 中文：等待型 Provider 返回时观察完整原始结果。 */
      observeRawResult: vi.fn(),
      /** 中文：本次测试请求没有正文增量。 */
      getStreamTextObserved: () => false,
      complete: vi.fn(),
      snapshot: () => requestContext.tokenTelemetry,
    },
    reserveApiBaseUrl: 'https://control.example.com',
    requestMeta: resolveRequestExecutionMeta(normalizedInput),
    options: { requestState },
    executionOptions: { mode: 'wait' },
    onReserveError: vi.fn(),
  });

  return result.providerCall;
};

/** 创建把 Renderer 等待请求转交给真实 Preload 核心的进程内 facade。 */
const createPreloadBridgeFacade = (
  /** 当前组合测试使用的 Provider 来源。 */
  source: BillingSource
): AiServiceFacade => ({
  executeAiTask: (input: AiTextTaskInput) =>
    executePreloadTask(input, source),
});

/** 创建实际业务应用服务使用的最小 AI 运行时；请求仍进入真实公共计费核心。 */
const createBusinessRuntime = (source: BillingSource): ReplayAiRuntime => ({
  aiFacade: {
    executeAiTask: async (input: AiTextTaskInput) => {
      const requestMeta =
        typeof input === 'string' ? undefined : input.requestMeta;
      businessRequestTaskTypes.push(requestMeta?.taskType ?? 'unknown');
      return executePreloadTask(input, source);
    },
    streamAiTask: (input, onEvent) => {
      const requestMeta =
        typeof input === 'string' ? undefined : input.requestMeta;
      businessRequestTaskTypes.push(requestMeta?.taskType ?? 'unknown');
      void executePreloadTask(input, source).then(
        result => onEvent({ type: 'done', result }),
        error => onEvent({ type: 'error', error: error as never }),
      );
      return {
        cancelMode: 'hard' as const,
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
    },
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
  getAiRequestTimeoutMs: () => 10_000,
});

/** 业务测试使用的只读 Handler；完成唯一交付后再读取领域结果。 */
const completeAndRead = <TResult>(): AiTaskBusinessResultHandler<
  TResult,
  TResult
> => ({
  handle: async (delivery: AiTaskBusinessDelivery<TResult>) => {
    await delivery.complete({ persist: async () => true });
    return readAiTaskBusinessResult(delivery);
  },
});

/** 创建只依赖进程内 Preload facade 的真实 Renderer TaskRunner。 */
const createTaskRunner = (
  /** 当前组合测试使用的 Provider 来源。 */
  source: BillingSource
): UnifiedAiRequestOrchestrator =>
  new UnifiedAiRequestOrchestrator({
    aiFacade: createPreloadBridgeFacade(source),
    logger: {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
    contextAssembler: {
      assembleAsMessages: vi.fn(),
      assembleStructured: vi.fn(),
      assemble: vi.fn(),
    },
    memoryProvider: { search: vi.fn(), write: vi.fn() },
    interviewCardRepository: {
      getAll: vi.fn(() => []),
      getById: vi.fn(),
      getBefore: vi.fn(() => []),
    } as never,
    getMemoryConfig: () => ({
      shortTermEnabled: false,
      longTermEnabled: false,
      shortTermN: 0,
      longTermTopK: 0,
    }),
    getAiRequestTimeoutMs: () => 10_000,
    requestId: 1,
  });

/** 测试专用的结果解包器；计费边界验证只通过 Outcome 入口执行。 */
const executeTaskForTest = async <TTaskInput, TResult>(
  /** 当前测试使用的统一 TaskRunner。 */
  runner: UnifiedAiRequestOrchestrator,
  /** 当前测试任务的 Prompt、资源和生命周期参数。 */
  input: UnifiedAiTaskRequestInput<TTaskInput, TResult>
): Promise<TResult> => {
  const outcome = await runner.executeWaitTask(input);
  if (outcome.status === 'failed') {
    throw outcome.error;
  }
  if (outcome.status === 'discarded') {
    throw new Error(`计费边界测试请求被公共层丢弃：${outcome.reason}`);
  }
  return outcome.result;
};

/** 创建带解释阶段观测的真实上下文 TaskSpec。 */
const createObservedContextSpec = () => {
  const spec = createInterviewContextResumeTaskSpec();
  const resultContract = spec.resultContract;
  if (!resultContract) {
    throw new Error('Context result contract is required in this test.');
  }
  return {
    ...spec,
    resultContract: {
      ...resultContract,
      resolve: (
        /** Preload 返回的统一 Provider transport 结果。 */
        result: AiProviderTransportResult
      ) => {
        lifecycleEvents.push('renderer_interpret');
        return resultContract.resolve(result);
      },
    },
  };
};

describe('AI TaskRunner 跨层计费边界', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetUsageLedgerStore();
    lifecycleEvents.length = 0;
    businessRequestTaskTypes.length = 0;
    for (const taskType of Object.keys(rawOutputsByTaskType)) {
      delete rawOutputsByTaskType[taskType];
    }
    requestSequence = 0;

    reserveUsageIntent.mockImplementation(async () => {
      lifecycleEvents.push('reserve');
      return { usageIntentId: 'usage-1', traceId: 'trace-1' };
    });
    authorizeEgressCall.mockImplementation(async () => {
      lifecycleEvents.push('authorize');
      return {
        egressTicket: 'ticket-1',
        nonce: 'nonce-1',
        expiresAt: '2026-08-24T00:00:00.000Z',
        binding: {
          provider: 'openai',
          method: 'POST',
          path: '/chat/completions',
          hash: 'hash-1',
          providerType: 'LLM',
          providerId: 'openai',
          operation: 'generate_answer',
          requestDigest: 'digest-1',
        },
        providerAuth: { delivery: 'none' },
      };
    });
    executeAiTaskProviderCall.mockImplementation(
      async (input: AiTaskProviderCallInput) => {
        lifecycleEvents.push('provider');
        return {
          rawText:
            rawOutputsByTaskType[input.taskType ?? ''] ??
            JSON.stringify({
              extractedInfo: {},
              generatedTitle: '',
              compactSummary: '',
              contextPrompt: '',
            }),
          provider: { id: 'openai', displayName: 'OpenAI' },
          model: 'gpt-4o-mini',
          providerRequestId: 'provider-request-1',
          tokenTelemetry: createEstimatedAiTokenTelemetry({
            renderedPrompt: 'resume',
            estimatedOutputTokens: 20,
          }),
          usage: { unit: 'token', inputQuantity: 10, outputQuantity: 5 },
        };
      }
    );
    reportEgressOutcome.mockImplementation(async () => {
      lifecycleEvents.push('report');
      return { ok: true };
    });
    reportUsageSettle.mockImplementation(async () => {
      lifecycleEvents.push('settle');
      return { ok: true, deferred: false };
    });
    cancelUsageIntent.mockImplementation(async () => {
      lifecycleEvents.push('cancel');
      return { ok: true };
    });
  });

  it('Server 完整结果在单次计费生命周期后保留原业务字段', async () => {
    executeAiTaskProviderCall.mockImplementation(async () => {
      lifecycleEvents.push('provider');
      return {
        rawText: JSON.stringify({
          extractedInfo: {
            name: '张三',
            currentPosition: '前端工程师',
            coreSkills: ['React'],
          },
          generatedTitle: '张三的面试',
          compactSummary: '张三，前端工程师',
          contextPrompt: '候选人：张三',
        }),
        provider: { id: 'openai', displayName: 'OpenAI' },
        model: 'gpt-4o-mini',
        providerRequestId: 'provider-request-complete',
        tokenTelemetry: createEstimatedAiTokenTelemetry({
          renderedPrompt: 'resume',
          estimatedOutputTokens: 20,
        }),
        usage: { unit: 'token', inputQuantity: 10, outputQuantity: 5 },
      };
    });

    const result = await executeTaskForTest(createTaskRunner('server'), {
      spec: createObservedContextSpec(),
      input: { text: '简历原文', sessionId: 'server-complete-session' },
    });

    expect(result).toMatchObject({
      extractedInfo: {
        name: '张三',
        currentPosition: '前端工程师',
        coreSkills: ['React'],
      },
      generatedTitle: '张三的面试',
      compactSummary: '张三，前端工程师',
      contextPrompt:
        '候选人上下文\n- 姓名: 张三\n- 当前职位: 前端工程师\n- 核心技能: React',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o-mini',
    });
    expect(lifecycleEvents).toEqual([
      'reserve',
      'authorize',
      'provider',
      'report',
      'settle',
      'renderer_interpret',
    ]);
    expect(reportUsageSettle).toHaveBeenCalledOnce();
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('QA 业务入口沿用公共 Server 计费生命周期并保存唯一回答结果', async () => {
    rawOutputsByTaskType['interview-answer'] = JSON.stringify({
      summary: '回答抓住了核心结论',
      keyPoints: ['说明了缓存失效边界'],
      explanation: '可以进一步补充并发场景。',
    });

    const runtime = createBusinessRuntime('server');
    const factory = createAiTaskRuntimeFactory({
      ...runtime,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });
    const cardStrategy = {
      resolveCardId: vi.fn().mockResolvedValue('qa-card'),
      saveAnswer: vi.fn().mockResolvedValue(undefined),
      savePartial: vi.fn().mockResolvedValue(undefined),
    };
    const service = new InterviewAnswerApplicationService(
      factory.createBusinessAdapter(),
      {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      } as never,
      {
        getRequestTimeoutMs: () => ({ total: 10_000 }),
        getMemoryConfig: () => ({
          enabled: false,
          longTermLimit: 0,
          shortTermLimit: 0,
        }),
        getInterviewContext: () => ({ enabled: false }),
        getMaxConcurrentRequests: () => 2,
      } as never,
      { create: vi.fn().mockReturnValue(cardStrategy) } as never,
    );

    await service.execute({
      source: 'interview',
      question: '如何处理缓存失效？',
      sessionId: 'qa-billing-session',
      requestController: createTestAiTaskRequestController(),
    });

    expect(cardStrategy.saveAnswer).toHaveBeenCalledWith(
      'qa-card',
      expect.objectContaining({
        summary: '回答抓住了核心结论',
        keyPoints: ['说明了缓存失效边界'],
      }),
      expect.anything(),
      expect.anything(),
      'qa-billing-session',
    );
    expect(businessRequestTaskTypes).toContain('interview-answer');
    expect(reserveUsageIntent).toHaveBeenCalledOnce();
    expect(authorizeEgressCall).toHaveBeenCalledOnce();
    expect(reportEgressOutcome).toHaveBeenCalledOnce();
    expect(reportUsageSettle).toHaveBeenCalledOnce();
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('Server 摘要型部分结果成功显示且只结算一次', async () => {
    executeAiTaskProviderCall.mockImplementation(async () => {
      lifecycleEvents.push('provider');
      return {
        rawText: JSON.stringify({
          extractedInfo: {},
          generatedTitle: '',
          compactSummary: '候选人具备多年平台项目经验',
          contextPrompt: '',
        }),
        provider: { id: 'openai', displayName: 'OpenAI' },
        model: 'gpt-4o-mini',
        providerRequestId: 'provider-request-partial',
        tokenTelemetry: createEstimatedAiTokenTelemetry({
          renderedPrompt: 'resume',
          estimatedOutputTokens: 20,
        }),
        usage: { unit: 'token', inputQuantity: 10, outputQuantity: 5 },
      };
    });

    const result = await executeTaskForTest(createTaskRunner('server'), {
      spec: createObservedContextSpec(),
      input: { text: '简历原文', sessionId: 'server-partial-session' },
    });

    expect(result).toMatchObject({
      extractedInfo: {},
      compactSummary: '候选人具备多年平台项目经验',
      quality: { state: 'partial', corePercentage: 0 },
    });
    expect(lifecycleEvents).toEqual([
      'reserve',
      'authorize',
      'provider',
      'report',
      'settle',
      'renderer_interpret',
    ]);
    expect(reportUsageSettle).toHaveBeenCalledOnce();
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('BYOK 摘要型部分结果成功显示且不触发计费动作', async () => {
    executeAiTaskProviderCall.mockImplementation(async () => {
      lifecycleEvents.push('provider');
      return {
        rawText: JSON.stringify({
          extractedInfo: {},
          generatedTitle: '',
          compactSummary: '候选人具备多年平台项目经验',
          contextPrompt: '',
        }),
        provider: { id: 'openai', displayName: 'OpenAI' },
        model: 'gpt-4o-mini',
        providerRequestId: 'provider-request-byok-partial',
        tokenTelemetry: createEstimatedAiTokenTelemetry({
          renderedPrompt: 'resume',
          estimatedOutputTokens: 20,
        }),
        usage: { unit: 'token', inputQuantity: 10, outputQuantity: 5 },
      };
    });

    const result = await executeTaskForTest(createTaskRunner('byok'), {
      spec: createObservedContextSpec(),
      input: { text: '简历原文', sessionId: 'byok-partial-session' },
    });

    expect(result).toMatchObject({
      compactSummary: '候选人具备多年平台项目经验',
      quality: { state: 'partial', corePercentage: 0 },
    });
    expect(lifecycleEvents).toEqual(['provider', 'renderer_interpret']);
    expect(reserveUsageIntent).not.toHaveBeenCalled();
    expect(authorizeEgressCall).not.toHaveBeenCalled();
    expect(reportUsageSettle).not.toHaveBeenCalled();
  });

  it('BYOK 用户中断即使已有累计内容也不触发计费动作', async () => {
    const interruption = Object.assign(new Error('用户主动停止'), {
      name: 'AbortError',
      code: 'cancelled',
      reason: 'cancelled',
      cancelReason: 'user_interrupt',
      streamDebug: {
        accumulatedContent: '{"extractedInfo":{"name":"张三"}',
        completion: { done: false },
      },
    });
    executeAiTaskProviderCall.mockImplementation(async () => {
      lifecycleEvents.push('provider');
      throw interruption;
    });

    await expect(
      executePreloadTask({ question: '提取简历' }, 'byok')
    ).rejects.toMatchObject({
      phase: 'provider_call',
      cause: interruption,
    });

    expect(lifecycleEvents).toEqual(['provider']);
    expect(reserveUsageIntent).not.toHaveBeenCalled();
    expect(authorizeEgressCall).not.toHaveBeenCalled();
    expect(reportEgressOutcome).not.toHaveBeenCalled();
    expect(reportUsageSettle).not.toHaveBeenCalled();
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('Server 结算一次后由 Renderer 拒绝语义空结果', async () => {
    await expect(
      executeTaskForTest(createTaskRunner('server'), {
        spec: createObservedContextSpec(),
        input: { text: '简历原文', sessionId: 'server-session' },
      })
    ).rejects.toMatchObject({
      code: 'invalid_ai_result',
      aiTaskPhase: 'task_interpret',
    });

    expect(lifecycleEvents).toEqual([
      'reserve',
      'authorize',
      'provider',
      'report',
      'settle',
      'renderer_interpret',
    ]);
    expect(reportUsageSettle).toHaveBeenCalledOnce();
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('BYOK 的语义空结果不产生本次任务计费动作', async () => {
    await expect(
      executeTaskForTest(createTaskRunner('byok'), {
        spec: createObservedContextSpec(),
        input: { text: '简历原文', sessionId: 'byok-session' },
      })
    ).rejects.toMatchObject({
      code: 'invalid_ai_result',
      aiTaskPhase: 'task_interpret',
    });

    expect(lifecycleEvents).toEqual(['provider', 'renderer_interpret']);
    expect(reserveUsageIntent).not.toHaveBeenCalled();
    expect(authorizeEgressCall).not.toHaveBeenCalled();
    expect(reportEgressOutcome).not.toHaveBeenCalled();
    expect(reportUsageSettle).not.toHaveBeenCalled();
  });

  it('简历和岗位提取业务入口分别完成 Server 计费生命周期', async () => {
    rawOutputsByTaskType['interview-context-resume'] = JSON.stringify({
      name: '张三',
      generatedTitle: '张三简历',
      compactSummary: '张三，前端工程师',
      contextPrompt: '模型内部简历摘要',
    });
    rawOutputsByTaskType['interview-context-job'] = JSON.stringify({
      title: '前端工程师',
      companyName: '示例公司',
      generatedTitle: '前端工程师@示例公司',
      compactSummary: '招聘前端工程师',
      contextPrompt: '模型内部岗位摘要',
    });

    const runtime = createBusinessRuntime('server');
    const factory = createAiTaskRuntimeFactory({
      ...runtime,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });
    const outcome = await executeInterviewContextExtraction(
      {
        resumeText: '简历原文',
        jobText: '岗位原文',
        sessionId: 'business-context-session',
      },
      { createTaskAdapter: () => factory.createBusinessAdapter() }
    );

    expect(outcome.resumeResult?.extractedInfo).toMatchObject({
      name: '张三',
    });
    expect(outcome.jobResult?.extractedInfo).toMatchObject({
      position: '前端工程师',
      company: '示例公司',
    });
    expect(businessRequestTaskTypes.slice().sort()).toEqual([
      'interview-context-job',
      'interview-context-resume',
    ]);
    expect(reserveUsageIntent).toHaveBeenCalledTimes(2);
    expect(authorizeEgressCall).toHaveBeenCalledTimes(2);
    expect(reportEgressOutcome).toHaveBeenCalledTimes(2);
    expect(reportUsageSettle).toHaveBeenCalledTimes(2);
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('计划、单卡和整轮复盘业务入口共用同一 Server 计费链', async () => {
    rawOutputsByTaskType['review-plan-generation'] = JSON.stringify({
      title: '表达补强',
      goal: '讲清失败闭环',
      rationale: '证据不足',
      suggestedDurationDays: 14,
      suggestedDailyMinutes: 20,
      stages: [
        {
          order: 1,
          title: '边界',
          objective: '识别失败窗口',
          focusAreas: ['失败窗口'],
          relatedEvidenceIds: ['Q1'],
          successCriteria: [],
        },
      ],
      newCardIntents: [],
      successCriteria: [],
    });
    rawOutputsByTaskType['replay-card-review'] = JSON.stringify({
      intent: '考察状态管理',
      expectedCapabilities: ['React'],
      reviewFocus: '复习状态边界',
      priority: 'medium',
    });
    rawOutputsByTaskType['replay-session-review'] = JSON.stringify({
      overallSummary: '整体需要加强边界表达。',
      trendExplanation: '本轮后段回答更稳定。',
      stableStrengths: ['结论清楚'],
      recurringGaps: ['边界不足'],
      dimensionInsights: {},
      priorityCardExplanations: [],
      studyPhases: [],
    });

    const runtime = createBusinessRuntime('server');
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });
    const planDelivery = await service.executeReviewPlanGeneration({
      planId: 'plan-business-entry',
      directionProposalId: 'direction-business-entry',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '讲清闭环',
        focusDimensions: ['完整度'],
        priority: 'high',
      },
      evidence: [
        {
          evidenceId: 'Q1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });
    await planDelivery.complete({ persist: async () => true });
    expect(readAiTaskBusinessResult(planDelivery).title).toBe('表达补强');

    const cardResult = await service.executeCardReview(
      {
        sessionId: 'business-review-session',
        cardId: 'business-card',
        questionText: '解释 useState',
        referenceAnswer: {
          summary: '本地状态',
          keyPoints: ['组件内状态'],
        },
        inputCompleteness: 'with_reference',
        inputHash: 'business-card-hash',
      },
      completeAndRead<CardReviewResult>()
    );
    expect(cardResult.intent).toBe('考察状态管理');

    const sessionResult = await service.executeSessionReview(
      {
        sessionId: 'business-review-session',
        aggregate: { validCardCount: 1, overallScore: 72 },
        reviewedCards: [
          {
            evidenceId: 'Q1',
            order: 1,
            questionTitle: '解释 useState',
            totalScore: 72,
            dimensions: { relevance: { score: 80, evidence: '回答切题' } },
            summary: '方向正确但边界不足。',
            reviewFocus: '补齐状态边界',
            priority: 'medium',
          },
        ],
        excludedCards: [],
      },
      completeAndRead<
        ReplaySessionReviewV2Result & ReviewAiSourceMetadata
      >()
    );
    expect(sessionResult.overallSummary).toBe('整体需要加强边界表达。');
    expect(businessRequestTaskTypes).toEqual([
      'review-plan-generation',
      'replay-card-review',
      'replay-session-review',
    ]);
    expect(reserveUsageIntent).toHaveBeenCalledTimes(3);
    expect(authorizeEgressCall).toHaveBeenCalledTimes(3);
    expect(reportEgressOutcome).toHaveBeenCalledTimes(3);
    expect(reportUsageSettle).toHaveBeenCalledTimes(3);
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });

  it('Server 计费 report 失败不阻断计划业务结果且仍只结算一次', async () => {
    rawOutputsByTaskType['review-plan-generation'] = JSON.stringify({
      title: '表达补强',
      goal: '讲清失败闭环',
      rationale: '证据不足',
      stages: [],
      newCardIntents: [],
      successCriteria: [],
    });
    const reportDeferred = createDeferred<{ ok: boolean }>();
    reportEgressOutcome.mockImplementationOnce(async () => {
      lifecycleEvents.push('report');
      return reportDeferred.promise;
    });

    const runtime = createBusinessRuntime('server');
    const service = new ReplayReviewApplicationService({
      runtime,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      getCards: () => [],
    });
    const deliveryPromise = service.executeReviewPlanGeneration({
      planId: 'plan-report-failure',
      direction: {
        title: '表达补强',
        reason: '证据不足',
        expectedOutcome: '讲清闭环',
        focusDimensions: ['完整度'],
        priority: 'high',
      },
      evidence: [],
    });

    await vi.waitFor(() => {
      expect(reportEgressOutcome).toHaveBeenCalledOnce();
    });
    const delivery = await deliveryPromise;
    expect(readAiTaskBusinessResult(delivery).title).toBe('表达补强');
    reportDeferred.resolve({ ok: false });
    await delivery.complete({ persist: async () => true });
    expect(reserveUsageIntent).toHaveBeenCalledOnce();
    expect(authorizeEgressCall).toHaveBeenCalledOnce();
    expect(reportEgressOutcome).toHaveBeenCalledOnce();
    expect(reportUsageSettle).toHaveBeenCalledOnce();
    expect(cancelUsageIntent).not.toHaveBeenCalled();
  });
});
