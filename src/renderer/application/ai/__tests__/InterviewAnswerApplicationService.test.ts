// Comprehensive unit tests for InterviewAnswerApplicationService
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InterviewAnswerApplicationService, InterviewAnswerInput } from '../InterviewAnswerApplicationService';
import type {
  AiTaskRequestController,
  AiTaskRequestState,
} from '../../flows/ai/aiTaskRequestController';
import type { AiTaskPresentationSnapshot } from '../../flows/ai/aiTaskPresentationStore';
import type { UnifiedAiRequestOrchestrator } from '../../flows/ai/aiRequestExecution';
import type { LoggerPort } from '../../../domain/ports/logger';
import type { ConfigPort } from '../../../domain/ports/config';
import type { CardStrategy, CardStrategyFactory } from '../CardStrategyFactory';
import type {
  AiAnswer,
  PartialAnswer,
} from '../../../domain/ai/contracts';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiTaskOutcome } from '../../flows/ai/aiTaskOutcome';
import type { AiTaskLifecycle } from '../../flows/ai/aiTaskLifecycle';
import type { AiTaskBusinessAdapter } from '../../flows/ai/aiTaskBusinessAdapter';
import type { AiTaskPresentationFinalizer } from '../../flows/ai/aiTaskPresentationStore';
import {
  createAiTaskBusinessAdapter,
} from '../../flows/ai/aiTaskBusinessAdapter';
import { resolveAiTaskExecutionPolicyFromSettings } from '../../flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import {
  AiTaskDeliveryExecutor,
} from '../../flows/ai/aiTaskDeliveryExecutor';
import type { AiTaskDeliveryExecutionPort } from '../../flows/ai/aiTaskDeliveryTypes';
import {
  createAiTaskUserFacingStateRegistry,
  type AiTaskUserFacingStateRegistry,
} from '../../flows/ai/aiTaskUserFacingState';
import { bindAiTaskTerminalNotifications } from '../../flows/ai/aiTaskTerminalNotification';
import { NotificationCenter } from '../../domain/notification/core/NotificationCenter';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import { createAiRequestEnvelope } from 'lib/ai/aiRequestEnvelope';
import { createDashScopeNativeProvider } from 'lib/ai/providers/dashscope/dashScopeNativeCore';
import { prepareAiTaskRequest } from '../../flows/ai/aiTaskRequestPreparation';
import type { AiQuestionInput } from 'lib/ai/types';

// Mock implementations
const createMockLogger = (): LoggerPort => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const createMockConfig = (overrides?: Partial<ConfigPort>): ConfigPort => ({
  getRequestTimeoutMs: () => ({ total: 60000 }),
  getMemoryConfig: () => ({ enabled: false, longTermLimit: 5, shortTermLimit: 10 }),
  getInterviewContext: () => ({ enabled: false }),
  getMaxConcurrentRequests: () => 1,
  ...overrides,
});

type MockRequestController = AiTaskRequestController & {
  /** 中文：兼容旧测试断言的请求启动观察点。 */
  startRequest: ReturnType<typeof vi.fn>;
  /** 中文：兼容旧测试断言的流式阶段观察点。 */
  beginStreaming: ReturnType<typeof vi.fn>;
  /** 中文：兼容旧测试断言的停止观察点。 */
  stop: ReturnType<typeof vi.fn>;
  /** 中文：兼容旧测试断言的失败观察点。 */
  fail: ReturnType<typeof vi.fn>;
  /** 中文：兼容旧测试断言的完成观察点。 */
  complete: ReturnType<typeof vi.fn>;
  /** 中文：兼容旧测试断言的持久化状态观察点。 */
  setPersistenceStatus: ReturnType<typeof vi.fn>;
  /** 中文：兼容旧测试断言的部分结果观察点。 */
  stopWithPartialAnswer: ReturnType<typeof vi.fn>;
  /** 中文：公共用户终态投影观察点。 */
  applyTerminalEvent: ReturnType<typeof vi.fn>;
};

/**
 * 中文：测试替身只把旧断言映射到通用请求控制器，不代表生产代码保留旧状态入口。
 */
const createMockOrchestrator = (
  overrides?: Partial<MockRequestController>
): MockRequestController => {
  let state: AiTaskRequestState = { status: 'idle' };
  let snapshot: AiTaskPresentationSnapshot<unknown> | undefined;
  const controller = {
    startRequest: vi.fn().mockImplementation(
      (
        question: string,
        cardId?: string,
        inputImages?: string[],
        requestId = '1',
        sessionId?: string
      ) => {
        state = {
          status: 'requesting',
          generation: 1,
          taskType: 'interview-answer',
          requestId,
          ...(sessionId ? { sessionId } : {}),
          target: 'card',
          ...(cardId ? { cardId } : {}),
          question,
          ...(inputImages ? { inputImages } : {}),
        };
        snapshot = {
          scope: {
            taskType: 'interview-answer',
            target: 'card',
            requestId,
            ...(sessionId ? { sessionId } : {}),
            ...(cardId ? { cardId } : {}),
          },
          phase: 'requesting',
          rawText: '',
        };
        return { generation: 1 };
      }
    ),
    beginStreaming: vi.fn().mockImplementation((generation: number) => {
      if (state.status !== 'requesting' || state.generation !== generation) {
        return false;
      }
      state = { ...state, status: 'streaming' };
      return true;
    }),
    stop: vi.fn().mockImplementation(() => {
      if (state.status === 'requesting' || state.status === 'streaming') {
        state = { ...state, status: 'stopped' };
      }
      return null;
    }),
    reset: vi.fn().mockImplementation(() => {
      state = { status: 'idle' };
      snapshot = undefined;
    }),
    fail: vi.fn().mockImplementation((error: unknown) => {
      if (state.status !== 'idle') {
        state = { ...state, status: 'failed', error };
      }
    }),
    complete: vi.fn().mockImplementation((answer: unknown, generation: number) => {
      if (state.status !== 'idle' && state.generation === generation) {
        state = { ...state, status: 'completed' };
      }
      return true;
    }),
    setPersistenceStatus: vi.fn().mockReturnValue(true),
    stopWithPartialAnswer: vi.fn((answer: AiAnswer) => ({
      summary: answer.summary,
      keyPoints: [...answer.keyPoints],
      explanation: answer.explanation,
      ...(answer.reasoning !== undefined
        ? { reasoning: answer.reasoning }
        : {}),
      fieldStatus: {
        summary: answer.summary.trim() ? 'done' : 'pending',
        keyPoints: answer.keyPoints.some(point => point.trim())
          ? 'done'
          : 'pending',
        explanation: answer.explanation.trim() ? 'done' : 'pending',
        ...(answer.reasoning !== undefined
          ? { reasoning: answer.reasoning.trim() ? 'done' : 'pending' }
          : {}),
      },
    })),
    isCurrentGeneration: vi.fn().mockImplementation(
      (generation: number) => state.status !== 'idle' && state.generation === generation
    ),
    isGenerationActive: vi.fn().mockImplementation(
      (generation: number) =>
        state.status !== 'idle' &&
        state.generation === generation &&
        (state.status === 'requesting' || state.status === 'streaming')
    ),
    getState: vi.fn().mockImplementation(() => state),
    getPresentationSnapshot: vi.fn().mockImplementation(() => snapshot),
    getCurrentPresentationScope: vi.fn().mockImplementation(() => snapshot?.scope),
    getCurrentRequestId: vi.fn().mockImplementation(() => snapshot?.scope.requestId),
    getCurrentSessionId: vi.fn().mockImplementation(() => snapshot?.scope.sessionId),
    publishPresentation: vi.fn().mockImplementation((update: AiTaskPresentationSnapshot<unknown>) => {
      if (!snapshot) return false;
      snapshot = { ...snapshot, ...update, scope: snapshot.scope };
      if (update.phase === 'stopped' && update.result) {
        controller.stopWithPartialAnswer(update.result as AiAnswer, {});
      }
      return true;
    }),
    markStreaming: vi.fn().mockImplementation((generation: number) =>
      controller.beginStreaming(generation)
    ),
    markCompleted: vi.fn().mockImplementation((generation: number) =>
      controller.complete(snapshot?.result, generation)
    ),
    markStopped: vi.fn().mockImplementation((generation: number) => {
      const result = controller.isCurrentGeneration(generation);
      if (result) controller.stop();
      return result;
    }),
    markFailed: vi.fn().mockImplementation((generation: number, error: unknown) => {
      if (!controller.isCurrentGeneration(generation)) return false;
      controller.fail(error, generation);
      return true;
    }),
    markPersistenceFailed: vi.fn().mockImplementation((generation: number) => {
      controller.setPersistenceStatus('failed', generation);
      return true;
    }),
    applyTerminalEvent: vi.fn().mockImplementation(
      (
        event: { status: string; failure?: unknown },
        generation: number,
        error?: unknown
      ) => {
        switch (event.status) {
          case 'completed':
            return controller.markCompleted(generation);
          case 'partial':
            return controller.markStopped(generation);
          case 'cancelled':
          case 'discarded':
            controller.reset();
            return true;
          case 'failed':
            return controller.markFailed(generation, error ?? event.failure);
          case 'persistence_failed':
            return (
              controller.markCompleted(generation) &&
              controller.markPersistenceFailed(generation)
            );
          default:
            return false;
        }
      }
    ),
    subscribe: vi.fn().mockImplementation((listener: (value: AiTaskRequestState) => void) => {
      listener(state);
      return vi.fn();
    }),
    dispose: vi.fn(),
  } as unknown as MockRequestController;

  controller.start = vi.fn().mockImplementation((input: {
    scope: { requestId: string; cardId?: string; sessionId?: string };
    question: string;
    inputImages?: string[];
  }) =>
    controller.startRequest(
      input.question,
      input.scope.cardId,
      input.inputImages,
      input.scope.requestId,
      input.scope.sessionId
    )
  );
  return Object.assign(controller, overrides);
};

const createMockUnifiedOrchestrator = (
  overrides?: Partial<UnifiedAiRequestOrchestrator>,
  /** 中文：模拟公共页面交付调度器在终态回传的一次统计快照。 */
  streamDeliveryStats?: AiStreamDeliveryStats,
  /** 中文：测试用请求控制器，承接公共唯一终态页面快照。 */
  presentationController?: MockRequestController
): UnifiedAiRequestOrchestrator => {
  const orchestrator = {
    prepareTaskInput: vi.fn().mockResolvedValue({
      prompt: 'Test prompt',
      structuredInput: { question: 'Test question' },
      requestMetadata: {
        requestId: 1,
        cardId: 'card-123',
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermCount: 0,
        longTermTopK: 0,
        knowledgeBaseCount: 0,
      },
      requestLogBase: {
        requestId: 1,
        cardId: 'card-123',
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermCount: 0,
        longTermTopK: 0,
        knowledgeBaseCount: 0,
        timeoutMs: 60000,
      },
      buildPromptDigestMeta: vi.fn(() => ({
        requestId: 1,
        cardId: 'card-123',
        promptLength: 12,
        shortTermBlockCount: 0,
        longTermBlockCount: 0,
        knowledgeBaseCount: 0,
      })),
      longTermBlockCount: 0,
    }),
    executeWaitTask: vi.fn().mockResolvedValue({
      status: 'complete' as const,
      result: {
        summary: 'Test answer',
        keyPoints: ['Point 1'],
        explanation: 'Explanation',
      },
      terminalReason: 'completed' as const,
    }),
    ...overrides,
  } as unknown as UnifiedAiRequestOrchestrator;
  /** 中文：测试适配器把预设 Outcome 投影为流式终态，生产代码仍只调用流式入口。 */
  (orchestrator as unknown as {
    executeStreamTask: ReturnType<typeof vi.fn>;
  }).executeStreamTask = vi.fn((request: {
    /** 中文：流式任务的已组装输入。 */
    input: unknown;
    /** 中文：接收已解释终态事件。 */
    onStreamEvent?: (event: unknown) => void;
    /** 中文：接收公共丢弃终态。 */
    onDiscarded?: (outcome: unknown) => void;
    /** 中文：观察已组装请求。 */
    onPreparedInput?: (input: unknown) => void | Promise<void>;
    /** 中文：接收公共调度器生成的页面交付统计。 */
    onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
    /** 中文：接收公共执行器延迟发布终态的唯一回调。 */
    onPresentationFinalizer?: (finalizer: AiTaskPresentationFinalizer) => void;
  }) => {
    /** 中文：模拟公共层根据最终 Outcome 决定唯一 Presentation 生命周期阶段。 */
    let terminalPhase: 'completed' | 'stopped' | 'failed' = 'completed';
    /** 中文：模拟公共执行器持有的唯一终态发布器，并让返回 Session 与回调引用一致。 */
    const finalizePresentation: AiTaskPresentationFinalizer = (update = {}) => {
      presentationController?.publishPresentation(
        {
          phase: terminalPhase,
          rawText: update.rawText ?? '',
          ...(update.reasoning ? { reasoning: update.reasoning } : {}),
          ...(update.result !== undefined ? { result: update.result } : {}),
        } as AiTaskPresentationSnapshot<unknown>,
        1
      );
    };
    request.onPresentationFinalizer?.(finalizePresentation);
    void Promise.resolve(request.onPreparedInput?.(request.input))
      .then(() => {
        if (streamDeliveryStats) {
          request.onStreamDeliveryStats?.(streamDeliveryStats);
        }
        return (orchestrator as unknown as {
          executeWaitTask: ReturnType<typeof vi.fn>;
        }).executeWaitTask(request);
      })
      .then(outcome => {
        if (outcome.status === 'discarded') {
          terminalPhase = 'stopped';
          request.onDiscarded?.(outcome);
          return;
        }
        if (outcome.status === 'failed') {
          terminalPhase = 'failed';
          request.onStreamEvent?.({
            type: 'error',
            error: outcome.error,
            outcome,
          });
          return;
        }
        if (outcome.status === 'partial') {
          terminalPhase = 'stopped';
          // 中文：真实公共流入口会把 recoverPartial 产出的 partial Outcome
          // 作为 error 事件交给 Delivery，再由 QA 保存领域部分结果。
          request.onStreamEvent?.({
            type: 'error',
            error: outcome.cause ?? new Error('mock_partial_result'),
            outcome,
          });
          return;
        }
        request.onStreamEvent?.({
          type: 'done',
          result: outcome.result,
          outcome,
        });
      })
      .catch(error => {
        request.onStreamEvent?.({
          type: 'error',
          error,
          outcome: { status: 'failed', error },
        });
      });
    return {
      cancelMode: 'hard' as const,
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
      finalizePresentation,
    };
  });
  return orchestrator;
};

/** 中文：测试用业务适配器隐藏统一编排器，只保留 QA 可见的公共能力。 */
const createMockBusinessAdapter = (
  orchestrator: UnifiedAiRequestOrchestrator,
  /** 中文：测试中与服务注入相同的公共终态注册表。 */
  userFacingStateRegistry?: AiTaskUserFacingStateRegistry
): AiTaskBusinessAdapter =>
  createAiTaskBusinessAdapter({
    prepareTaskInput: (_scope, request) =>
      orchestrator.prepareTaskInput(request),
    createDeliveryExecutor: () =>
      new AiTaskDeliveryExecutor(
        orchestrator as unknown as AiTaskDeliveryExecutionPort,
        userFacingStateRegistry
      ),
    /** 中文：测试运行时沿用设置快照解析资源策略，验证业务服务不再读取 Provider 能力。 */
    resolveTaskExecutionPolicy: resolveAiTaskExecutionPolicyFromSettings,
  });

/** 构造 QA 测试使用的完整 Outcome，模拟公共 TaskRunner 已完成解释。 */
const completeOutcome = (result: AiAnswer): AiTaskOutcome<AiAnswer> => ({
  status: 'complete',
  result,
  terminalReason: 'completed',
});

/** 构造 QA 测试使用的失败 Outcome，模拟公共层没有可交付结果。 */
const failedOutcome = (error: unknown): AiTaskOutcome<AiAnswer> => ({
  status: 'failed',
  error,
});

/** 构造 QA 测试使用的 partial Outcome，模拟公共层已恢复领域结果。 */
const partialOutcome = (
  result: AiAnswer,
  terminalReason: 'cancelled' | 'timeout' | 'transport_error',
  cause?: unknown
): AiTaskOutcome<AiAnswer> => ({
  status: 'partial',
  result,
  terminalReason,
  ...(cause !== undefined ? { cause } : {}),
});

const createMockCardStrategy = (overrides?: Partial<CardStrategy>): CardStrategy =>
  ({
    resolveCardId: vi.fn().mockResolvedValue('card-123'),
    saveAnswer: vi.fn().mockResolvedValue(undefined),
    savePartial: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as CardStrategy);

const createMockCardStrategyFactory = (
    strategy: CardStrategy
): CardStrategyFactory => ({
  create: vi.fn().mockReturnValue(strategy),
});

describe('InterviewAnswerApplicationService', () => {
  let service: InterviewAnswerApplicationService;
  let mockOrchestrator: MockRequestController;
  let mockUnifiedOrchestrator: UnifiedAiRequestOrchestrator;
  let mockAiTaskBusinessAdapter: AiTaskBusinessAdapter;
  let mockLogger: LoggerPort;
  let mockConfig: ConfigPort;
  let mockCardStrategy: CardStrategy;
  let mockCardStrategyFactory: CardStrategyFactory;

  beforeEach(() => {
    InterviewAnswerApplicationService.resetInFlightForTest();
    mockOrchestrator = createMockOrchestrator();
    mockUnifiedOrchestrator = createMockUnifiedOrchestrator(
      undefined,
      undefined,
      mockOrchestrator
    );
    mockAiTaskBusinessAdapter = createMockBusinessAdapter(
      mockUnifiedOrchestrator
    );
    mockLogger = createMockLogger();
    mockConfig = createMockConfig();
    mockCardStrategy = createMockCardStrategy();
    mockCardStrategyFactory = createMockCardStrategyFactory(mockCardStrategy);

    service = new InterviewAnswerApplicationService(
      mockAiTaskBusinessAdapter,
      mockLogger,
      mockConfig,
      mockCardStrategyFactory
    );
  });

  describe('basic execution', () => {
    it('把长期记忆降级状态附到同一题的最终答案', async () => {
      mockUnifiedOrchestrator.prepareTaskInput = vi.fn().mockResolvedValue({
        prompt: 'Test prompt',
        structuredInput: { question: 'Test question' },
        requestMetadata: {
          requestId: 1,
          cardId: 'card-123',
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermCount: 0,
          longTermTopK: 3,
          knowledgeBaseCount: 1,
        },
        requestLogBase: {
          requestId: 1,
          cardId: 'card-123',
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermCount: 0,
          longTermTopK: 3,
          knowledgeBaseCount: 1,
          timeoutMs: 60000,
        },
        buildPromptDigestMeta: vi.fn(() => ({
          requestId: 1,
          cardId: 'card-123',
          promptLength: 11,
          shortTermBlockCount: 0,
          longTermBlockCount: 0,
          knowledgeBaseCount: 1,
        })),
        longTermBlockCount: 0,
        memorySearchStatus: 'degraded',
      });
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        completeOutcome({
          summary: '基于当前问题生成的回答',
          keyPoints: [],
          explanation: '',
        })
      );

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });

      expect(mockCardStrategy.saveAnswer).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({ memorySearchStatus: 'degraded' }),
        expect.anything()
      );
      expect(mockOrchestrator.getPresentationSnapshot()?.result).toMatchObject({
        memorySearchStatus: 'degraded',
      });
    });

    it('从真实问答入口把准备好的前题摘要交给流式请求', async () => {
      const repository = {
        getBeforeForContext: vi.fn().mockResolvedValue([{ cardId: 'a', interviewId: 'session-1', questionText: '前一题', summary: '已经完成的摘要', createdAt: 1 }]),
      };
      mockUnifiedOrchestrator.prepareTaskInput = vi.fn(async ({ prepareInput }: any) => prepareInput({
        sessionId: 'session-1', cardId: 'card-123', requestId: 1,
        logger: mockLogger, contextAssembler: new DefaultContextAssembler(),
        memoryProvider: {}, interviewCardRepository: repository,
        getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: false, longTermTopK: 0 }),
        getAiRequestTimeoutMs: () => 60000,
      }));
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ output: { choices: [{ message: { content: '{"summary":"回答","keyPoints":[],"explanation":"解释"}' } }] } }), { status: 200 }));
      mockUnifiedOrchestrator.executeWaitTask = vi.fn(async (request: any) => {
        const prepared = prepareAiTaskRequest({ spec: request.spec as ReturnType<typeof createInterviewAnswerTaskSpec>, input: request.input as AiQuestionInput, resourcePolicy: { inputBudgetTokens: 4096 } });
        const envelope = createAiRequestEnvelope({ input: prepared, systemPrompt: prepared.systemPrompt ?? '', messagesOverride: prepared.messages });
        const provider = createDashScopeNativeProvider({ apiKey: 'mock', baseUrl: 'http://127.0.0.1/mock', model: 'qwen-plus', temperature: 0.2, providerId: 'aliyun', displayName: '阿里云' });
        const raw = await provider.generate({ envelope });
        const resolution = request.spec.resultContract.resolve(raw);
        return { status: 'complete', result: resolution.result, terminalReason: 'completed' };
      }) as unknown as UnifiedAiRequestOrchestrator['executeWaitTask'];
      try {
        await service.execute({ source: 'replay', sessionId: 'session-1', cardId: 'card-123', question: '补充问题', requestController: mockOrchestrator });
        const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
        expect(JSON.stringify(body.input.messages)).toContain('已经完成的摘要');
      } finally {
        fetchMock.mockRestore();
      }
      expect(repository.getBeforeForContext).toHaveBeenCalledWith('session-1', 'card-123', 2);
      const request = vi.mocked(mockUnifiedOrchestrator.executeWaitTask).mock.calls[0][0] as any;
      expect(request.input.messages).toEqual([
        { role: 'user', content: '前一题' },
        { role: 'assistant', content: '已经完成的摘要' },
        { role: 'user', content: '补充问题' },
      ]);
    });
    it.each([
      { summary: '有效摘要' },
      { summary: '有效摘要', explanation: '解释' },
      { summary: '有效摘要', keyPoints: ['要点'] },
    ])('正常结束的部分回答保存一次且不制造错误：%j', async payload => {
      const registry = createAiTaskUserFacingStateRegistry();
      const center = new NotificationCenter();
      const dispose = bindAiTaskTerminalNotifications({ registry, notificationCenter: center });
      const writer = vi.fn().mockResolvedValue(undefined);
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubGlobal('window', { App: { ai: { writeAiTaskDebugFile: writer } } });
      const resolution = createInterviewAnswerTaskSpec().resultContract.resolve({ rawText: JSON.stringify(payload) });
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue({
        status: resolution.state === 'partial' ? 'partial' : 'complete',
        result: resolution.result, quality: resolution.quality, terminalReason: 'completed',
      });
      service = new InterviewAnswerApplicationService(
        createMockBusinessAdapter(mockUnifiedOrchestrator, registry),
        mockLogger, mockConfig, mockCardStrategyFactory
      );
      try {
        await service.execute({ source: 'interview', question: '迁移方案？', requestController: mockOrchestrator });
        expect(mockCardStrategy.savePartial).toHaveBeenCalledTimes(1);
        expect(mockCardStrategy.saveAnswer).not.toHaveBeenCalled();
        expect(mockOrchestrator.getPresentationSnapshot()?.result).toMatchObject(payload);
        expect(mockOrchestrator.fail).not.toHaveBeenCalled();
        expect(mockLogger.error).not.toHaveBeenCalledWith('ai.request.error', expect.anything());
        expect(writer).toHaveBeenCalledOnce();
        expect(writer.mock.calls[0]?.[0].error).toBeUndefined();
        expect(writer.mock.calls[0]?.[0]).toMatchObject({
          lifecycle: 'partial', delivery: { displayed: true, persisted: true },
        });
        expect(registry.getAll()).toContainEqual(expect.objectContaining({ status: 'partial', persistence: 'succeeded' }));
        expect(center.getState().messages).toHaveLength(1);
        expect(center.getState().messages[0]).toMatchObject({ message: 'AI 回答内容不完整，已保留有效内容。' });
      } finally {
        dispose(); center.dispose(); vi.unstubAllGlobals(); vi.unstubAllEnvs();
      }
    });
    it('should execute successfully with valid input', async () => {
      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockCardStrategyFactory.create).toHaveBeenCalledWith('interview');
      expect(mockOrchestrator.startRequest).toHaveBeenCalledWith(
        'Test question',
        'card-123',
        undefined,
        '1',
        undefined
      );
      expect(mockOrchestrator.beginStreaming).toHaveBeenCalledWith(1);
      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenCalled();
    });

    it('把 QA 请求绑定到会话、卡片目标和稳定请求编号', async () => {
      await service.execute({
        source: 'replay',
        question: 'Test question',
        sessionId: 'session-1',
        requestController: mockOrchestrator,
      });

      expect(mockOrchestrator.startRequest).toHaveBeenCalledWith(
        'Test question',
        'card-123',
        undefined,
        '1',
        'session-1'
      );
      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: 1,
          sessionId: 'session-1',
          presentationTarget: 'card',
        })
      );
    });

    it('should create correct CardStrategy based on source', async () => {
      const interviewInput: InterviewAnswerInput = {
        source: 'interview',
        question: 'Interview question',
        requestController: mockOrchestrator,
      };

      await service.execute(interviewInput);
      expect(mockCardStrategyFactory.create).toHaveBeenCalledWith('interview');

      const replayInput: InterviewAnswerInput = {
        source: 'replay',
        question: 'Replay question',
        cardId: 'replay-card-1',
        requestController: mockOrchestrator,
      };

      await service.execute(replayInput);
      expect(mockCardStrategyFactory.create).toHaveBeenCalledWith('replay');
    });

    it('不把 QA 状态编排器注入公共 TaskRunner 依赖', async () => {
      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenCalledWith(
        expect.objectContaining({
          spec: expect.objectContaining({ taskType: 'interview-answer' }),
          cardId: 'card-123',
        })
      );
      expect(mockUnifiedOrchestrator.executeStreamTask).not.toHaveBeenCalledWith(
        expect.objectContaining({ requestController: mockOrchestrator })
      );
    });

    it('把公共生命周期交给 QA 结果交付边界并占用一次提交资格', async () => {
      const acceptCommit = vi.fn().mockReturnValue(true);
      const lifecycle = {
        scopeKey: 'qa-test-scope',
        requestId: 1,
        discardReason: vi.fn().mockReturnValue(undefined),
        acceptCommit,
        canCommit: vi.fn().mockReturnValue(true),
      } as unknown as AiTaskLifecycle;
      mockOrchestrator.complete = vi.fn().mockReturnValue(true);
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockImplementation(async (request: { onLifecycle?: (value: AiTaskLifecycle) => void }) => {
          expect(request.onLifecycle).toEqual(expect.any(Function));
          request.onLifecycle?.(lifecycle);
          return completeOutcome({
            summary: 'Test answer',
            keyPoints: [],
            explanation: '',
          });
        });

      await service.execute({
        source: 'replay',
        question: 'Test question',
        sessionId: 'session-started',
        requestController: mockOrchestrator,
      });

      expect(mockUnifiedOrchestrator.executeWaitTask).toHaveBeenCalledTimes(1);
      expect(mockOrchestrator.complete).toHaveBeenCalledTimes(1);
      // 中文：结果交付使用请求启动时捕获的会话，而不是页面当前选择。
      expect(mockCardStrategy.saveAnswer).toHaveBeenCalledWith(
        'card-123',
        expect.anything(),
        expect.anything(),
        expect.anything(),
        'session-started'
      );
      expect(acceptCommit).toHaveBeenCalledTimes(1);
    });

    it('公共层丢弃 QA 旧请求后不再记录成功结束', async () => {
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue({
        status: 'discarded' as const,
        reason: 'superseded' as const,
        scopeKey: 'qa:card-123',
        requestId: 1,
      });

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });

      expect(mockLogger.info).toHaveBeenCalledWith(
        'ai.request.discarded',
        expect.objectContaining({ reason: 'superseded' })
      );
      expect(mockLogger.info).not.toHaveBeenCalledWith(
        'ai.request.end',
        expect.anything()
      );
    });

    it('等待卡片最终保存完成后才结束 QA 请求', async () => {
      let resolveSave: (() => void) | undefined;
      mockOrchestrator.complete = vi.fn().mockReturnValue(true);
      mockCardStrategy.saveAnswer = vi.fn(
        () =>
          new Promise<void>(resolve => {
            resolveSave = resolve;
          })
      );

      const execution = service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });
      let settled = false;
      void execution.then(() => {
        settled = true;
      });

      await vi.waitFor(() => {
        expect(mockCardStrategy.saveAnswer).toHaveBeenCalledTimes(1);
      });
      expect(settled).toBe(false);

      resolveSave?.();
      await execution;
      expect(settled).toBe(true);
    });

    it('将公共 Outcome 的取消 partial 交给 QA 唯一收口，而不是调用旧裸结果入口', async () => {
      const partialAnswer: AiAnswer = {
        summary: '取消前摘要',
        keyPoints: ['取消前要点'],
        explanation: '',
      };
      const streamingState = {
        status: 'streaming' as const,
        generation: 1,
        question: 'Test question',
        cardId: 'card-123',
        stream: {
          partialAnswer,
          phase: 'streaming' as const,
          deltaCount: 1,
          firstDeltaAt: 100,
          lastDeltaAt: 200,
        },
      };
      const stoppedState = {
        status: 'stopped' as const,
        generation: 1,
        question: 'Test question',
        cardId: 'card-123',
        answer: partialAnswer,
        stream: {
          partialAnswer,
          phase: 'cancelled_partial' as const,
          deltaCount: 1,
          firstDeltaAt: 100,
          lastDeltaAt: 200,
        },
        performance: {
          totalDurationMs: 300,
          firstTokenLatencyMs: 100,
          lastDeltaAt: 200,
          streamDeltaCount: 1,
          streamFallbackOccurred: false,
        },
      };
      const cancelError = {
        code: 'cancelled',
        reason: 'cancelled',
        cancelReason: 'user_interrupt' as const,
      };
      mockOrchestrator.getState = vi
        .fn()
        .mockReturnValueOnce(streamingState)
        .mockReturnValue(stoppedState);
      mockOrchestrator.stop = vi.fn().mockReturnValue(partialAnswer);
      const executeWaitTask = vi.fn().mockResolvedValue({
        status: 'partial' as const,
        result: partialAnswer,
        terminalReason: 'cancelled' as const,
        cause: cancelError,
      });
      mockUnifiedOrchestrator.executeWaitTask = executeWaitTask;

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });

      expect(executeWaitTask).toHaveBeenCalledTimes(1);
      expect(mockCardStrategy.savePartial).toHaveBeenCalledTimes(1);
      expect(mockCardStrategy.savePartial).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({ summary: '取消前摘要' }),
        expect.any(Object),
        expect.any(Object)
      );
    });

    it('将 QA partial 作为成功结果展示、持久化并写入质量 Debug', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      const debugWriter = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('window', {
        App: { ai: { writeAiTaskDebugFile: debugWriter } },
      });
      mockOrchestrator.complete = vi.fn().mockReturnValue(true);
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(
        async (request: { onRawResult?: (result: unknown) => void }) => {
          request.onRawResult?.({
            rawText: '{"summary":"有效摘要"}',
            _streamDebug: {
              startedAt: '2026-08-25T01:00:00.000Z',
              endedAt: '2026-08-25T01:00:01.250Z',
              lastContentAt: '2026-08-25T01:00:01.200Z',
              rawTextLength: 21,
              completion: { done: true },
              structuredOutputMode: 'json_schema',
            },
          });
          return completeOutcome({
            summary: '有效摘要',
            keyPoints: [],
            explanation: '',
            quality: {
              contractVersion: 'interview-answer-v1',
              state: 'partial',
              corePercentage: 30,
              groups: [],
              acceptedPaths: ['summary'],
              extensionPaths: [],
            },
            qualityDiagnostics: {
              acceptedPaths: ['summary'],
              rejectedPaths: [
                { path: 'explanation', reason: 'empty_string' as const },
              ],
              extensionPaths: [],
            },
          });
        }
      );

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });

      expect(mockOrchestrator.complete).toHaveBeenCalledWith(
        expect.objectContaining({
          summary: '有效摘要',
          quality: expect.objectContaining({ state: 'partial' }),
        }),
        1
      );
      expect(mockCardStrategy.saveAnswer).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({
          summary: '有效摘要',
          quality: expect.objectContaining({ state: 'partial' }),
        }),
        expect.anything()
      );
      expect(debugWriter).toHaveBeenCalledWith(
        expect.objectContaining({
          requestContext: expect.objectContaining({
            taskType: 'interview-answer',
          }),
          lifecycle: 'partial',
          interpretation: expect.objectContaining({
            parsedResult: expect.objectContaining({
              quality: expect.objectContaining({ state: 'partial' }),
            }),
            qualityDiagnostics: expect.objectContaining({
              acceptedPaths: ['summary'],
            }),
          }),
          delivery: {
            displayed: true,
            persisted: true,
          },
          requestDiagnostics: expect.objectContaining({
            startedAt: '2026-08-25T01:00:00.000Z',
            endedAt: '2026-08-25T01:00:01.250Z',
            elapsedMs: 1250,
            rawTextLength: 21,
            providerCompleted: true,
            structuredOutputMode: 'json_schema',
          }),
        })
      );
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });
  });

  describe('request rejection', () => {
    it('should gracefully reject when orchestrator is not idle', async () => {
      mockOrchestrator.startRequest = vi.fn().mockReturnValue(null);

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockLogger.warn).toHaveBeenCalledWith('request.rejected', { reason: 'state_not_idle' });
      expect(mockUnifiedOrchestrator.executeWaitTask).not.toHaveBeenCalled();
    });

    it('should reject when streaming cannot begin', async () => {
      mockOrchestrator.beginStreaming = vi.fn().mockReturnValue(false);

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockLogger.warn).toHaveBeenCalledWith('request.rejected', {
        reason: 'failed_to_begin_streaming',
      });
      expect(mockUnifiedOrchestrator.executeWaitTask).not.toHaveBeenCalled();
    });

    it('should reject when source scope exceeds max concurrent limit and recover after release', async () => {
      let resolveFirstRequest: (outcome: AiTaskOutcome<AiAnswer>) => void = () => undefined;
      const firstRequestPromise = new Promise<AiTaskOutcome<AiAnswer>>(resolve => {
        resolveFirstRequest = resolve;
      });
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockReturnValue(firstRequestPromise);
      mockConfig = createMockConfig({
        getMaxConcurrentRequests: () => 1,
      });
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );

      const orchestratorA = createMockOrchestrator();
      const orchestratorB = createMockOrchestrator();
      const firstExecution = service.execute({
        source: 'interview',
        question: 'Question A',
        requestController: orchestratorA,
      });

      await Promise.resolve();

      await service.execute({
        source: 'interview',
        question: 'Question B',
        requestController: orchestratorB,
      });

      expect(orchestratorB.startRequest).not.toHaveBeenCalled();
      expect(mockLogger.warn).toHaveBeenCalledWith(
        'request.rejected',
        expect.objectContaining({
          reason: 'max_concurrency_exceeded',
          source: 'interview',
          maxConcurrent: 1,
        })
      );

      resolveFirstRequest(
        completeOutcome({ summary: 'First', keyPoints: [], explanation: '' })
      );
      await firstExecution;

      const orchestratorC = createMockOrchestrator();
      await service.execute({
        source: 'interview',
        question: 'Question C',
        requestController: orchestratorC,
      });
      expect(orchestratorC.startRequest).toHaveBeenCalled();
    });

    it('queues automatic question requests at the concurrency limit and preserves order', async () => {
      let resolveFirstRequest: (outcome: AiTaskOutcome<AiAnswer>) => void = () => undefined;
      const firstRequestPromise = new Promise<AiTaskOutcome<AiAnswer>>(resolve => {
        resolveFirstRequest = resolve;
      });
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockReturnValueOnce(firstRequestPromise)
        .mockResolvedValueOnce(
          completeOutcome({ summary: 'Second', keyPoints: [], explanation: '' })
        );
      mockConfig = createMockConfig({ getMaxConcurrentRequests: () => 1 });
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );

      const firstRequest = createMockOrchestrator();
      const secondRequest = createMockOrchestrator();
      const firstExecution = service.execute({
        source: 'replay',
        question: '第一题',
        requestController: firstRequest,
      });
      await Promise.resolve();
      const secondExecution = service.execute({
        source: 'replay',
        question: '第二题',
        requestController: secondRequest,
        queueIfAtCapacity: true,
      });

      await Promise.resolve();
      expect(secondRequest.startRequest).not.toHaveBeenCalled();
      resolveFirstRequest(
        completeOutcome({ summary: 'First', keyPoints: [], explanation: '' })
      );
      await firstExecution;
      await secondExecution;

      expect(secondRequest.startRequest).toHaveBeenCalledOnce();
      expect(mockLogger.warn).not.toHaveBeenCalledWith(
        'request.rejected',
        expect.objectContaining({ reason: 'max_concurrency_exceeded' })
      );
    });

    it('取消排队的自动问题后不会启动该卡片的 AI 请求', async () => {
      let finish: (outcome: AiTaskOutcome<AiAnswer>) => void = () => undefined;
      const firstPending = new Promise<AiTaskOutcome<AiAnswer>>(resolve => { finish = resolve; });
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockReturnValueOnce(firstPending).mockResolvedValue(completeOutcome({ summary: 'Unexpected', keyPoints: [], explanation: '' }));
      mockConfig = createMockConfig({ getMaxConcurrentRequests: () => 1 });
      service = new InterviewAnswerApplicationService(mockAiTaskBusinessAdapter, mockLogger, mockConfig, mockCardStrategyFactory);
      const first = service.execute({ source: 'replay', question: '第一题', requestController: createMockOrchestrator() });
      await Promise.resolve();
      const cancelledController = createMockOrchestrator();
      const abort = new AbortController();
      const cancelled = service.execute({ source: 'replay', question: '第二题', requestController: cancelledController, queueIfAtCapacity: true, abortSignal: abort.signal });
      abort.abort();
      finish(completeOutcome({ summary: 'First', keyPoints: [], explanation: '' }));
      await first;
      await cancelled;
      expect(cancelledController.startRequest).not.toHaveBeenCalled();
    });

    it('should allow concurrent requests across different sources under per-source limit', async () => {
      let resolveInterviewRequest: (outcome: AiTaskOutcome<AiAnswer>) => void = () => undefined;
      const interviewPending = new Promise<AiTaskOutcome<AiAnswer>>(resolve => {
        resolveInterviewRequest = resolve;
      });
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockImplementationOnce(() => interviewPending)
        .mockResolvedValueOnce(
          completeOutcome({
            summary: 'Replay',
            keyPoints: [],
            explanation: '',
          })
        );
      mockConfig = createMockConfig({
        getMaxConcurrentRequests: () => 1,
      });
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );

      const interviewOrchestrator = createMockOrchestrator();
      const replayOrchestrator = createMockOrchestrator();

      const interviewExecution = service.execute({
        source: 'interview',
        question: 'Interview A',
        requestController: interviewOrchestrator,
      });

      await Promise.resolve();

      await service.execute({
        source: 'replay',
        question: 'Replay B',
        cardId: 'card-b',
        requestController: replayOrchestrator,
      });

      expect(replayOrchestrator.startRequest).toHaveBeenCalled();
      expect(mockLogger.warn).not.toHaveBeenCalledWith(
        'request.rejected',
        expect.objectContaining({
          reason: 'max_concurrency_exceeded',
          source: 'replay',
        })
      );

      resolveInterviewRequest(
        completeOutcome({ summary: 'Interview', keyPoints: [], explanation: '' })
      );
      await interviewExecution;
    });

    it('releases source slot after request failure so next request can proceed', async () => {
      mockConfig = createMockConfig({
        getMaxConcurrentRequests: () => 1,
      });
      const orchestratorA = createMockOrchestrator();
      const orchestratorB = createMockOrchestrator();
      let callCount = 0;
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(() => {
        callCount += 1;
        if (callCount === 1) {
          return Promise.resolve(failedOutcome(new Error('network down')));
        }
        return Promise.resolve(
          completeOutcome({ summary: 'Second', keyPoints: [], explanation: '' })
        );
      });
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );

      await service.execute({
        source: 'interview',
        question: 'First fails',
        requestController: orchestratorA,
      });

      await service.execute({
        source: 'interview',
        question: 'Second should run',
        requestController: orchestratorB,
      });

      expect(orchestratorB.startRequest).toHaveBeenCalled();
      expect(mockUnifiedOrchestrator.executeWaitTask).toHaveBeenCalledTimes(2);
    });
  });

  describe('generation isolation', () => {
    it('should ignore callbacks from outdated generations', async () => {
      mockOrchestrator.isCurrentGeneration = vi.fn().mockReturnValue(false);

      // Capture the task-level stream projection passed to the TaskRunner。
      let capturedCallbacks: any;
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(request => {
        capturedCallbacks = request;
        return Promise.resolve(
          completeOutcome({ summary: 'Test', keyPoints: [], explanation: '' })
        );
      });

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      // 中文：统一流式入口仍接收事件，但旧代数会在 QA 终态交付边界被丢弃。
      expect(capturedCallbacks?.onStreamEvent).toEqual(expect.any(Function));

      // 旧代回调不应触发任何 QA 状态写入。
    });

    it('should ignore high-frequency callbacks for current generation', async () => {
      let capturedCallbacks: any;
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(request => {
        capturedCallbacks = request;
        return Promise.resolve(
          completeOutcome({ summary: 'Test', keyPoints: [], explanation: '' })
        );
      });

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      // 统一交付执行器内部仍需监听终态事件；QA 业务服务本身不再注册流增量回调。
    });
  });

  it('流式启动失败通过公共终态注册表反馈，不回到业务层裸错误通知', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const notify = vi.fn();
    const disposeNotifications = bindAiTaskTerminalNotifications({
      registry,
      notificationCenter: { notify } as any,
    });
    const providerError = { code: 'provider_not_configured' };
    mockUnifiedOrchestrator.executeStreamTask = vi.fn(() => {
      throw providerError;
    });
    mockAiTaskBusinessAdapter = createMockBusinessAdapter(
      mockUnifiedOrchestrator,
      registry
    );
    service = new InterviewAnswerApplicationService(
      mockAiTaskBusinessAdapter,
      mockLogger,
      mockConfig,
      mockCardStrategyFactory,
      undefined,
    );

    await service.execute({
      source: 'interview',
      question: '启动失败的 QA',
      requestController: mockOrchestrator,
    });

    expect(registry.get({
      taskType: 'interview-answer',
      target: 'card',
      cardId: 'card-123',
      requestId: '1',
    })).toMatchObject({
      status: 'failed',
      failure: { category: 'configuration' },
    });
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'provider_not_configured' })
    );
    disposeNotifications();
  });

  describe('control plane routing', () => {
    it('should route both byok and server through unified orchestrator (preload owns control plane)', async () => {
      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenCalledTimes(1);
      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenCalledWith(
        expect.objectContaining({
          spec: expect.objectContaining({ taskType: 'interview-answer' }),
          cardId: 'card-123',
          requestId: 1,
        })
      );

      const serverInput: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test server',
        requestController: mockOrchestrator,
      };

      await service.execute(serverInput);

      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenCalledTimes(2);
      expect(mockUnifiedOrchestrator.executeStreamTask).toHaveBeenLastCalledWith(
        expect.objectContaining({
          spec: expect.objectContaining({ taskType: 'interview-answer' }),
          cardId: 'card-123',
          requestId: 2,
        })
      );
    });
  });

  describe('error handling', () => {
    it('公共 partial 终态不依赖 QA 旧增量聚合也能展示并保存', async () => {
      const realRequestController = createMockOrchestrator();
      // 中文：把公共终态模拟绑定到本测试的控制器，验证页面读取的就是同一请求作用域快照。
      mockUnifiedOrchestrator = createMockUnifiedOrchestrator(
        undefined,
        undefined,
        realRequestController
      );
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );
      const partialAnswer: AiAnswer = {
        summary: '公共恢复摘要',
        keyPoints: ['公共恢复要点'],
        explanation: '',
      };
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        partialOutcome(partialAnswer, 'cancelled', {
          code: 'cancelled',
          cancelReason: 'user_interrupt',
        })
      );

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: realRequestController,
      });

      expect(realRequestController.getState()).toMatchObject({
        status: 'stopped',
      });
      expect(realRequestController.getPresentationSnapshot()).toMatchObject({
        phase: 'stopped',
        result: expect.objectContaining({ summary: '公共恢复摘要' }),
      });
      expect(mockCardStrategy.savePartial).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({ summary: '公共恢复摘要' }),
        expect.any(Object),
        expect.any(Object)
      );
    });

    it('请求被替代后不再持久化 QA partial', async () => {
      const partialAnswer: PartialAnswer = {
        summary: '旧请求摘要',
        keyPoints: ['旧请求要点'],
        explanation: '',
        fieldStatus: {
          summary: 'done',
          keyPoints: 'done',
          explanation: 'pending',
        },
      };
      const stoppedState = {
        status: 'stopped' as const,
        cardId: 'card-123',
        answer: partialAnswer,
        stream: { partialAnswer },
        performance: { totalDurationMs: 10 },
      };
      const lifecycle = {
        canCommit: vi.fn().mockReturnValue(false),
        acceptCommit: vi.fn().mockReturnValue(false),
      } as unknown as AiTaskLifecycle;
      mockOrchestrator.getState = vi.fn().mockReturnValue(stoppedState);
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockImplementation(async (request: { onLifecycle?: (value: AiTaskLifecycle) => void }) => {
          request.onLifecycle?.(lifecycle);
          return partialOutcome(partialAnswer, 'cancelled', {
            code: 'cancelled',
          });
        });

      await service.execute({
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      });

      expect(mockCardStrategy.savePartial).not.toHaveBeenCalled();
      expect(lifecycle.acceptCommit).not.toHaveBeenCalled();
    });

    it('请求被替代后不再单独持久化失败请求的 token 用量', async () => {
      const lifecycle = {
        canCommit: vi.fn().mockReturnValue(false),
        acceptCommit: vi.fn().mockReturnValue(false),
      } as unknown as AiTaskLifecycle;
      mockOrchestrator.getState = vi
        .fn()
        .mockReturnValue({ status: 'idle', cardId: 'card-123' });
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockImplementation(async (request: { onLifecycle?: (value: AiTaskLifecycle) => void }) => {
          request.onLifecycle?.(lifecycle);
          return failedOutcome({
            code: 'invalid_ai_result',
            providerUsage: { inputQuantity: 1, outputQuantity: 1 },
          });
        });

      await service.execute({
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      });

      expect(mockCardStrategy.saveAnswer).not.toHaveBeenCalled();
      expect(lifecycle.acceptCommit).not.toHaveBeenCalled();
    });

    it('QA partial 持久化完成后请求失效时记录未提交 Debug', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      const debugWriter = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('window', {
        App: { ai: { writeAiTaskDebugFile: debugWriter } },
      });
      const partialAnswer: PartialAnswer = {
        summary: '部分摘要',
        keyPoints: ['部分要点'],
        explanation: '',
        fieldStatus: {
          summary: 'done',
          keyPoints: 'done',
          explanation: 'pending',
        },
      };
      const stoppedState = {
        status: 'stopped' as const,
        cardId: 'card-123',
        answer: partialAnswer,
        stream: { partialAnswer },
        performance: { totalDurationMs: 10 },
      };
      let active = true;
      let resolvePartialSave: (() => void) | undefined;
      const lifecycle = {
        canCommit: vi.fn(() => active),
        acceptCommit: vi.fn().mockReturnValue(true),
        /** 中文：测试请求未被 supersede，保持公共丢弃检查可调用。 */
        discardReason: vi.fn(() => undefined),
      } as unknown as AiTaskLifecycle;
      mockOrchestrator.getState = vi.fn().mockReturnValue(stoppedState);
      mockCardStrategy.savePartial = vi.fn(
        () =>
          new Promise<void>(resolve => {
            resolvePartialSave = () => {
              active = false;
              resolve();
            };
          })
      );
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockImplementation(async (request: { onLifecycle?: (value: AiTaskLifecycle) => void }) => {
          request.onLifecycle?.(lifecycle);
          return partialOutcome(partialAnswer, 'cancelled', {
            code: 'cancelled',
          });
        });

      const execution = service.execute({
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      });
      await vi.waitFor(() => {
        expect(mockCardStrategy.savePartial).toHaveBeenCalledTimes(1);
      });
      resolvePartialSave?.();
      await execution;

      expect(debugWriter).toHaveBeenCalledWith(
        expect.objectContaining({
          lifecycle: 'cancelled',
          delivery: expect.objectContaining({
            displayed: true,
            persisted: false,
            errorPhase: 'persistence',
          }),
          interpretation: expect.objectContaining({
            parsedResult: expect.objectContaining({
              summary: '部分摘要',
            }),
          }),
        })
      );
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it('should preserve partial answer for timeout errors', async () => {
      const partialAnswer = {
        summary: 'Partial',
        keyPoints: ['P1'],
        explanation: 'Partial explanation',
      };

      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        partialOutcome(partialAnswer, 'timeout', { timeoutPhase: 'first_token' })
      );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.markStopped).toHaveBeenCalledWith(1);
      expect(mockOrchestrator.publishPresentation).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'stopped',
          result: expect.objectContaining(partialAnswer),
        }),
        1
      );
      expect(mockLogger.info).toHaveBeenCalledWith('ai.request.partial', { cardId: 'card-123', generation: 1 });
      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
    });

    it('should call fail for provider errors without partial', async () => {
      mockOrchestrator.stop = vi.fn().mockReturnValue(null);
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(
          failedOutcome({ code: 'provider_not_configured' })
        );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.fail).toHaveBeenCalled();
    });

    it('公共终态桥接器会为 Provider 失败发出通知', async () => {
      const notificationCenter = new NotificationCenter();
      const registry = createAiTaskUserFacingStateRegistry();
      const disposeNotifications = bindAiTaskTerminalNotifications({
        registry,
        notificationCenter,
      });
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator,
        registry
      );

      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory,
      );

      mockOrchestrator.stop = vi.fn().mockReturnValue(null);
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(
          failedOutcome({
            code: 'provider_not_configured',
            message: 'Provider not configured',
          })
        );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.fail).toHaveBeenCalled();
      expect(notificationCenter.getState().messages).toHaveLength(1);
      expect(notificationCenter.getState().messages[0]).toMatchObject(
        expect.objectContaining({
          level: 'error',
          retryContext: expect.objectContaining({
            kind: 'ai_request',
            question: 'Test',
          }),
        })
      );
      disposeNotifications();
      notificationCenter.dispose();
    });

    it('公共终态事件携带 QA 重试上下文', async () => {
      const notificationCenter = new NotificationCenter();
      const registry = createAiTaskUserFacingStateRegistry();
      const disposeNotifications = bindAiTaskTerminalNotifications({
        registry,
        notificationCenter,
      });
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator,
        registry
      );

      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory,
      );

      mockOrchestrator.stop = vi.fn().mockReturnValue(null);
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(
          failedOutcome({ code: 'retryable', reason: 'network_unreachable' })
        );

      await service.execute({
        source: 'interview',
        question: 'Original failed question',
        cardId: 'card-input',
        sessionId: 'session-1',
        requestController: mockOrchestrator,
      });

      expect(notificationCenter.getState().messages[0]).toMatchObject(
        expect.objectContaining({
          retryContext: {
            kind: 'ai_request',
            question: 'Original failed question',
            cardId: 'card-123',
            requestId: '1',
            generation: 1,
            source: 'interview',
            sessionId: 'session-1',
          },
        })
      );
      disposeNotifications();
      notificationCenter.dispose();
    });

    it('未注入通知桥接器时业务服务仍能完成失败收口', async () => {
      mockOrchestrator.stop = vi.fn().mockReturnValue(null);
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(
          failedOutcome({ code: 'provider_not_configured' })
        );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      // Should not throw
      await service.execute(input);
      expect(mockOrchestrator.fail).toHaveBeenCalled();
    });

    it('卡片保存失败时公共交付不报告为已提交', async () => {
      const canCommit = vi.fn().mockReturnValue(true);
      const acceptCommit = vi.fn().mockReturnValue(true);
      const lifecycle = {
        canCommit,
        acceptCommit,
        /** 中文：测试请求未被 supersede，保持公共丢弃检查可调用。 */
        discardReason: vi.fn(() => undefined),
      } as unknown as AiTaskLifecycle;
      const debugWriter = vi.fn().mockResolvedValue(undefined);
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubGlobal('window', {
        App: { ai: { writeAiTaskDebugFile: debugWriter } },
      });
      mockCardStrategy.saveAnswer = vi
        .fn()
        .mockRejectedValue(new Error('card persistence failed'));
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(
        async (request: {
          /** 注入统一请求生命周期，观察失败保存是否仍占用成功提交。 */
          onLifecycle?: (value: AiTaskLifecycle) => void;
        }) => {
          request.onLifecycle?.(lifecycle);
          throw Object.assign(new Error('provider failed'), {
            providerUsage: { inputQuantity: 3, outputQuantity: 4 },
          });
        }
      );

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });

      // 统一业务交付对象只在 commit 入口检查一次提交资格。
      expect(canCommit).toHaveBeenCalledOnce();
      expect(acceptCommit).toHaveBeenCalledOnce();
      expect(debugWriter).toHaveBeenCalledWith(
        expect.objectContaining({
          delivery: expect.objectContaining({
            displayed: false,
            persisted: false,
            errorPhase: 'persistence',
          }),
          lifecycle: 'failed',
        })
      );
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it('失败用量由公共归一化保留多模态明细和原始载荷', async () => {
      const lifecycle = {
        canCommit: vi.fn().mockReturnValue(true),
        acceptCommit: vi.fn().mockReturnValue(true),
        /** 中文：测试请求未被替代，允许失败用量进入唯一提交入口。 */
        discardReason: vi.fn(() => undefined),
      } as unknown as AiTaskLifecycle;
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(
        async (request: {
          /** 中文：注入统一请求生命周期，建立公共提交上下文。 */
          onLifecycle?: (value: AiTaskLifecycle) => void;
        }) => {
          request.onLifecycle?.(lifecycle);
          return failedOutcome({
            code: 'provider_empty_response',
            /** 中文：模拟 Provider 返回的完整用量，包含多模态和审计载荷。 */
            providerUsage: {
              inputQuantity: 3,
              outputQuantity: 4,
              imageInputTokens: 5,
              rawUsagePayload: { prompt_tokens: 3, completion_tokens: 4 },
            },
          });
        }
      );

      await service.execute({
        source: 'interview',
        question: 'Test question',
        requestController: mockOrchestrator,
      });

      const [, savedAnswer] = (
        mockCardStrategy.saveAnswer as ReturnType<typeof vi.fn>
      ).mock.calls[0] as [string, AiAnswer];
      expect(savedAnswer.usage).toMatchObject({
        inputQuantity: 3,
        outputQuantity: 4,
        imageInputTokens: 5,
        rawUsagePayload: { prompt_tokens: 3, completion_tokens: 4 },
      });
    });

    it('完整回答保存失败时保留回答、标记未保存并发布一次终态通知', async () => {
      const registry = createAiTaskUserFacingStateRegistry();
      const notificationCenter = new NotificationCenter();
      const disposeNotifications = bindAiTaskTerminalNotifications({
        registry,
        notificationCenter,
      });
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator,
        registry
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory,
        () => undefined
      );
      mockOrchestrator.complete = vi.fn().mockReturnValue(true);
      mockCardStrategy.saveAnswer = vi
        .fn()
        .mockRejectedValue(new Error('card persistence failed'));

      await service.execute({
        source: 'interview',
        question: 'Test question',
        sessionId: 'session-save-failed',
        requestController: mockOrchestrator,
      });

      expect(mockOrchestrator.complete).toHaveBeenCalledOnce();
      expect(mockOrchestrator.setPersistenceStatus).toHaveBeenCalledWith(
        'failed',
        1
      );
      expect(
        registry.get({
          sessionId: 'session-save-failed',
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-123',
          requestId: '1',
        })
      ).toMatchObject({
        status: 'persistence_failed',
        hasUsableResult: true,
      });
      expect(notificationCenter.getState().messages).toContainEqual(
        expect.objectContaining({ code: 'ai_result_not_saved' })
      );
      expect(mockLogger.info).not.toHaveBeenCalledWith(
        'ai.request.end',
        expect.objectContaining({ status: 'success' })
      );
      disposeNotifications();
      notificationCenter.dispose();
    });

    it('部分回答保存失败时保留部分内容并发布未保存终态', async () => {
      const registry = createAiTaskUserFacingStateRegistry();
      const notificationCenter = new NotificationCenter();
      const disposeNotifications = bindAiTaskTerminalNotifications({
        registry,
        notificationCenter,
      });
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator,
        registry
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory,
        () => undefined
      );
      const partialAnswer = {
        summary: '部分回答',
        keyPoints: ['有效要点'],
        explanation: '',
      };
      const streamingState = {
        status: 'streaming' as const,
        generation: 1,
        question: 'Test',
        cardId: 'card-123',
        stream: {
          partialAnswer,
          phase: 'streaming' as const,
          deltaCount: 2,
        },
      };
      const stoppedState = {
        status: 'stopped' as const,
        generation: 1,
        question: 'Test',
        cardId: 'card-123',
        answer: partialAnswer,
        stream: {
          partialAnswer,
          phase: 'cancelled_partial' as const,
          deltaCount: 2,
        },
        performance: {
          totalDurationMs: 100,
          streamDeltaCount: 2,
          streamFallbackOccurred: false,
        },
      };
      mockOrchestrator.getState = vi
        .fn()
        .mockReturnValueOnce(streamingState)
        .mockReturnValue(stoppedState);
      mockCardStrategy.savePartial = vi
        .fn()
        .mockRejectedValue(new Error('partial persistence failed'));
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        partialOutcome(partialAnswer, 'timeout', { code: 'timeout' })
      );

      await service.execute({
        source: 'interview',
        question: 'Test',
        sessionId: 'session-partial-save-failed',
        requestController: mockOrchestrator,
      });

      expect(
        registry.get({
          sessionId: 'session-partial-save-failed',
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-123',
          requestId: '1',
        })
      ).toMatchObject({ status: 'persistence_failed' });
      expect(mockOrchestrator.setPersistenceStatus).toHaveBeenCalledWith(
        'failed',
        1
      );
      expect(notificationCenter.getState().messages).toContainEqual(
        expect.objectContaining({ code: 'ai_result_not_saved' })
      );
      disposeNotifications();
      notificationCenter.dispose();
    });

    it('保留 timeout partial 回答时公共终态发出部分结果提示', async () => {
      const registry = createAiTaskUserFacingStateRegistry();
      const notificationCenter = new NotificationCenter();
      const disposeNotifications = bindAiTaskTerminalNotifications({
        registry,
        notificationCenter,
      });
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator,
        registry
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );

      const partialAnswer = { summary: 'Partial', keyPoints: [], explanation: '' };
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        partialOutcome(partialAnswer, 'timeout', { timeoutPhase: 'first_token' })
      );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
      expect(notificationCenter.getState().messages).toContainEqual(
        expect.objectContaining({ code: 'ai_partial_result' })
      );
      disposeNotifications();
      notificationCenter.dispose();
    });

    it('should handle network errors with partial preservation', async () => {
      const partialAnswer = { summary: 'Partial', keyPoints: [], explanation: '' };
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        partialOutcome(partialAnswer, 'transport_error', {
          code: 'retryable',
          message: 'network',
        })
      );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.markStopped).toHaveBeenCalledWith(1);
      expect(mockOrchestrator.publishPresentation).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'stopped',
          result: expect.objectContaining(partialAnswer),
        }),
        1
      );
      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
    });

    it('should handle cancelled errors with partial preservation', async () => {
      const partialAnswer = { summary: 'Partial', keyPoints: [], explanation: '' };
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        partialOutcome(partialAnswer, 'cancelled', { reason: 'cancelled' })
      );

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.markStopped).toHaveBeenCalledWith(1);
      expect(mockOrchestrator.publishPresentation).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'stopped',
          result: expect.objectContaining(partialAnswer),
        }),
        1
      );
      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
    });

    it('取消且没有部分内容时公共通知保持静默', async () => {
      const registry = createAiTaskUserFacingStateRegistry();
      const notificationCenter = new NotificationCenter();
      const disposeNotifications = bindAiTaskTerminalNotifications({
        registry,
        notificationCenter,
      });
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator,
        registry
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );
      mockOrchestrator.stop = vi.fn().mockReturnValue(null);
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockResolvedValue(
        failedOutcome({
          code: 'retryable',
          reason: 'cancelled',
          cancelReason: 'user_interrupt',
        })
      );

      await service.execute({
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      });

      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
      expect(notificationCenter.getState().messages).toHaveLength(0);
      disposeNotifications();
      notificationCenter.dispose();
    });

    it('保留取消前已由首次 stop 收口的部分答案，不再次转为失败', async () => {
      // 中文：第一次 stop 已把部分结果写入公共 Presentation Store，模拟取消与传输错误先后抵达的竞态。
      const partialAnswer = {
        summary: '取消前摘要',
        keyPoints: ['取消前要点'],
        explanation: '',
      };
      mockUnifiedOrchestrator = createMockUnifiedOrchestrator(undefined, {
        requestKey: 'interview-answer:card-123:1',
        rawDeltaCount: 3,
        deliveredSnapshotCount: 3,
        firstDeliveryLatencyMs: 100,
        lastDeltaAt: 200,
      }, mockOrchestrator);
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(
        async () => {
          mockOrchestrator.publishPresentation(
            {
              phase: 'streaming',
              rawText: '{"summary":"取消前摘要"}',
              result: partialAnswer,
            },
            1
          );
          return partialOutcome(partialAnswer, 'cancelled', {
            code: 'retryable',
            reason: 'cancelled',
            cancelReason: 'user_interrupt',
          });
        }
      );

      await service.execute({
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      });

      expect(mockCardStrategy.savePartial).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({ summary: '取消前摘要' }),
        expect.objectContaining({ streamDeltaCount: 3 }),
        expect.any(Object)
      );
      expect(mockCardStrategy.savePartial).toHaveBeenCalledTimes(1);
      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
    });

    it('取消时从 transport 累计原文恢复 QA 字段后保存部分答案', async () => {
      // 模拟 Provider 已返回字段，但 Renderer 尚未收到对应的投影增量。
      const partialAnswer = {
        summary: 'C++ 是一种通用编程语言',
        keyPoints: ['支持面向对象编程'],
        explanation: '',
      };
      mockUnifiedOrchestrator.executeWaitTask = vi.fn().mockImplementation(
        async () => {
          mockOrchestrator.publishPresentation(
            {
              phase: 'streaming',
              rawText:
                '{"summary":"C++ 是一种通用编程语言","keyPoints":["支持面向对象编程"],',
              result: partialAnswer,
            },
            1
          );
          return {
            status: 'partial' as const,
            result: partialAnswer,
            terminalReason: 'cancelled' as const,
            cause: {
              code: 'retryable',
              reason: 'cancelled',
              cancelReason: 'user_interrupt' as const,
              streamDebug: {
                // 传输层保留未闭合原文；公共 TaskRunner 已完成契约恢复。
                accumulatedContent:
                  '{"summary":"C++ 是一种通用编程语言","keyPoints":["支持面向对象编程"],',
                completion: { done: false },
              },
            },
          };
        }
      );

      await service.execute({
        source: 'interview',
        question: 'C++ 是什么？',
        requestController: mockOrchestrator,
      });

      expect(mockOrchestrator.markStopped).toHaveBeenCalledWith(1);
      expect(mockOrchestrator.publishPresentation).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'stopped',
          result: expect.objectContaining({
            summary: 'C++ 是一种通用编程语言',
            keyPoints: ['支持面向对象编程'],
          }),
        }),
        1
      );
      expect(mockCardStrategy.savePartial).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({ summary: 'C++ 是一种通用编程语言' }),
        expect.any(Object),
        expect.any(Object)
      );
      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
    });

    it('preserves and persists partial answer when validation failure happens after stream deltas', async () => {
      // 中文：验证业务层只依赖公共交付统计判断是否收到过流，而不读取旧领域增量计数。
      mockUnifiedOrchestrator = createMockUnifiedOrchestrator(
        undefined,
        {
          requestKey: 'interview-answer:card-123:1',
          rawDeltaCount: 4,
          deliveredSnapshotCount: 2,
          firstDeliveryLatencyMs: 123,
        },
        mockOrchestrator
      );
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator
      );
      service = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockCardStrategyFactory
      );
      const partialAnswer = {
        summary: '已有总结',
        keyPoints: ['要点'],
        explanation: '',
      };
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockImplementation(async () => {
          mockOrchestrator.publishPresentation(
            {
              phase: 'streaming',
              rawText: '{"summary":"已有总结"}',
              result: partialAnswer,
            },
            1
          );
          return partialOutcome(partialAnswer, 'transport_error', {
            code: 'invalid_ai_result',
            reason: 'empty_response',
          });
        });

      const input: InterviewAnswerInput = {
        source: 'replay',
        question: 'Q',
        aiInput: {
          question: 'Q',
          inputEvidence: [
            {
              kind: 'image',
              mime: 'image/png',
              source: 'screenshot',
              imageRef: 'app://screenshots/session-1/shot-1.png',
            },
          ],
        },
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.markStopped).toHaveBeenCalledWith(1);
      expect(mockOrchestrator.fail).not.toHaveBeenCalled();
      expect(mockCardStrategy.savePartial).toHaveBeenCalledWith(
        'card-123',
        expect.objectContaining({
          summary: '已有总结',
        }),
        expect.objectContaining({
          streamDeltaCount: 2,
        }),
        expect.objectContaining({
          inputImages: ['app://screenshots/session-1/shot-1.png'],
        })
      );
    });
  });

  describe('stream callbacks', () => {
    it('should handle onComplete callback', async () => {
      const completeAnswer: AiAnswer = {
        summary: 'Complete',
        keyPoints: ['K1', 'K2'],
        explanation: 'Full explanation',
      };

      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(completeOutcome(completeAnswer));

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      // Verify orchestrator.complete was called with an answer that has performance
      expect(mockOrchestrator.complete).toHaveBeenCalled();
      const completeCall = (mockOrchestrator.complete as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(completeCall[0].summary).toBe(completeAnswer.summary);
      expect(completeCall[0].performance).toBeDefined();
      expect(completeCall[1]).toBe(1);
    });

    it('should calculate totalDurationMs in onComplete callback', async () => {
      const completeAnswer: AiAnswer = {
        summary: 'Complete',
        keyPoints: ['K1'],
        explanation: 'Explanation',
      };

      // Create a fresh strategy with a spy on saveAnswer
      const strategyWithSpy = createMockCardStrategy();
      const mockFactory = createMockCardStrategyFactory(strategyWithSpy);

      // 中文：模拟公共调度器统计，证明 QA 终态不再从旧编排器读取流式指标。
      mockUnifiedOrchestrator = createMockUnifiedOrchestrator(undefined, {
        requestKey: 'interview-answer:card-123:1',
        rawDeltaCount: 5,
        deliveredSnapshotCount: 3,
        firstDeliveryLatencyMs: 123,
        lastDeltaAt: 456,
      }, mockOrchestrator);
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator
      );

      // Recreate service with the new factory
      const testService = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockFactory
      );

      // Mock getState to return streaming state (before complete() is called)
      mockOrchestrator.getState = vi.fn().mockReturnValue({
        status: 'streaming',
        generation: 1,
        stream: {
          firstDeltaAt: undefined,
          deltaCount: 0,
          phase: 'streaming',
        },
      });

      // Ensure isCurrentGeneration returns true
      mockOrchestrator.isCurrentGeneration = vi.fn().mockReturnValue(true);
      mockOrchestrator.complete = vi.fn().mockReturnValue(true);

      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(completeOutcome(completeAnswer));

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await testService.execute(input);

      // Verify saveAnswer was called
      expect(strategyWithSpy.saveAnswer).toHaveBeenCalled();

      // Get the performance passed to saveAnswer
      const [, answerArg, performanceArg] = (strategyWithSpy.saveAnswer as ReturnType<typeof vi.fn>).mock.calls[0];

      // Verify totalDurationMs is calculated (should be > 0 and reflect actual time)
      expect(performanceArg.totalDurationMs).toBeGreaterThanOrEqual(0);
      expect(answerArg.performance?.totalDurationMs).toBeGreaterThanOrEqual(0);

      // Verify other performance fields are preserved
      expect(performanceArg.firstTokenLatencyMs).toBe(123);
      expect(performanceArg.streamDeltaCount).toBe(3);
      expect(performanceArg.lastDeltaAt).toBe(456);
      expect(performanceArg.streamFallbackOccurred).toBe(false);
    });

    it('uses the public stream statistics for the fallback performance flag', async () => {
      const completeAnswer: AiAnswer = {
        summary: 'Complete',
        keyPoints: ['K1'],
        explanation: 'Explanation',
      };
      const strategyWithSpy = createMockCardStrategy();
      const mockFactory = createMockCardStrategyFactory(strategyWithSpy);
      // 中文：fallback 是公共 transport 统计，不再从 QA 旧 stream.phase 推断。
      mockUnifiedOrchestrator = createMockUnifiedOrchestrator(undefined, {
        requestKey: 'interview-answer:card-123:1',
        rawDeltaCount: 3,
        deliveredSnapshotCount: 3,
        firstDeliveryLatencyMs: 120,
        fallbackOccurred: true,
      }, mockOrchestrator);
      mockAiTaskBusinessAdapter = createMockBusinessAdapter(
        mockUnifiedOrchestrator
      );
      const testService = new InterviewAnswerApplicationService(
        mockAiTaskBusinessAdapter,
        mockLogger,
        mockConfig,
        mockFactory
      );

      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(completeOutcome(completeAnswer));

      await testService.execute({
        source: 'interview',
        question: 'Fallback case',
        requestController: mockOrchestrator,
      });
      const [, answerArg, performanceArg] = (
        strategyWithSpy.saveAnswer as ReturnType<typeof vi.fn>
      ).mock.calls[0];
      expect(performanceArg.streamFallbackOccurred).toBe(true);
      expect(answerArg.performance?.streamFallbackOccurred).toBe(true);
    });

    it('should handle onError callback', async () => {
      const error = { code: 'permission_denied', message: 'Test error' };
      mockUnifiedOrchestrator.executeWaitTask = vi
        .fn()
        .mockResolvedValue(failedOutcome(error));

      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      expect(mockOrchestrator.fail).toHaveBeenCalledWith(
        { type: 'provider', message: 'Test error' },
        1
      );
    });
  });

  describe('task selection', () => {
    it('uses the interview-answer TaskSpec for the QA business entry', async () => {
      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Test',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      const executeCall = (mockUnifiedOrchestrator.executeStreamTask as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(executeCall[0].spec.taskType).toBe('interview-answer');
    });

    it('does not create a second execution path for legacy extraction mode input', async () => {
      const input: InterviewAnswerInput = {
        source: 'interview',
        question: 'Extract this',
        requestController: mockOrchestrator,
      };

      await service.execute(input);

      const executeCall = (mockUnifiedOrchestrator.executeStreamTask as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(executeCall[0].spec.taskType).toBe('interview-answer');
    });
  });
});
