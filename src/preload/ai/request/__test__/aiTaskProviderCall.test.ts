import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeAiTaskProviderCall } from '../aiTaskProviderCall';
import type {
  AiTaskExecutionRoute,
  AiTaskProviderBinding,
} from '../aiTaskExecutionRoute';

/** 中文：Provider 调用测试的最小配置快照，保留真实运行配置字段。 */
const runtimeProviderConfig = {
  apiKey: '',
  baseUrl: 'https://dashscope.aliyuncs.com',
  model: 'qwen3.6-flash',
};

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const { executeTaskWithEnvelopeMock, createRuntimeProviderMock } = vi.hoisted(
  () => ({
    executeTaskWithEnvelopeMock: vi.fn(),
    createRuntimeProviderMock: vi.fn().mockReturnValue({}),
  })
);

vi.mock('lib/ai/AiService', () => ({
  AiService: vi.fn().mockImplementation(() => ({
    executeTaskWithEnvelope: executeTaskWithEnvelopeMock,
  })),
}));

/** 中文：Provider 调用测试使用的运行时绑定，不经过第二次 Registry 查询。 */
const providerBinding: AiTaskProviderBinding = {
  /** 中文：测试 Provider 的 transport 创建函数。 */
  createRuntimeProvider: createRuntimeProviderMock,
  /** 中文：测试流式传输失败策略。 */
  streamFallbackPolicy: vi.fn().mockReturnValue('fallback' as const),
  /** 中文：测试 Provider 错误映射函数。 */
  mapProviderError: vi.fn(),
  /** 中文：测试 Provider 不使用服务端地址绑定。 */
  supportsServerBindingEndpoint: false,
  /** 中文：测试请求目标解析函数。 */
  resolveRequestTarget: vi.fn().mockReturnValue({
    requestUrl: runtimeProviderConfig.baseUrl,
    requestModel: runtimeProviderConfig.model,
  }),
};

vi.mock('./aiTaskSelection', async () => {
  const actual =
    await vi.importActual<typeof import('../aiTaskSelection')>(
      '../aiTaskSelection'
    );
  return {
    ...actual,
    logPipelinePhase: vi.fn(),
  };
});

vi.mock('../../logger', () => ({
  preloadLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const createBaseInput = () =>
  ({
    question: 'Test question?',
    envelope: {
      systemInstruction: '',
      userQuestion: 'Test question?',
      normalizedMessages: [
        { role: 'user' as const, content: 'Test question?' },
      ],
      renderedPrompt: 'Test question?',
      resourcePolicy: {
        inputBudgetTokens: 5000,
        contextWindowTokens: 8192,
        latencyClass: 'background' as const,
      },
    },
    requestKey: 'request-0',
    tokenTelemetry: {
      estimatedInputTokens: 10,
      estimatedOutputTokens: 20,
      source: 'estimated' as const,
    },
    selection: {
      domain: 'ai',
      providerId: 'aliyun',
      source: 'server',
      model: 'qwen3.6-flash',
      selectionKey: 'ai:aliyun:server:qwen3.6-flash',
      fallbackReason: null,
      runtimeProvider: 'aliyun',
      runtimeProviderConfig,
      requestUrl: 'https://dashscope.aliyuncs.com/api/v1',
      requestModel: 'qwen3.6-flash',
      serverDualChannelPricingProviders: [],
      serverReserveEstimates: {},
      serverReservePolicies: {},
      reasoningConfig: {},
    } as AiTaskExecutionRoute,
    providerBinding,
    runtimeProviderConfig,
    requestUrl:
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    requestModel: 'qwen3.6-flash',
    reserveContext: null,
    activeController: null,
    activeRequestContext: null,
    executionOptions: {
      mode: 'stream',
      onStreamEvent: () => undefined,
    },
  }) as unknown as import('../aiTaskProviderCall').AiTaskProviderCallInput;

const successResult = {
  rawText: '{"summary":"Hello","keyPoints":["A"],"explanation":"World"}',
  provider: { id: 'aliyun', displayName: '阿里云 DashScope' },
  model: 'qwen3.6-flash',
  providerRequestId: 'req-001',
  usage: { unit: 'token', inputQuantity: 10, outputQuantity: 20 },
};

describe('executeAiTaskProviderCall', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('in dev mode (NODE_ENV=development)', () => {
    beforeEach(() => {
      vi.stubEnv('NODE_ENV', 'development');
    });

    it('writes debug file on success including _streamDebug enrichment', async () => {
      const streamDebug = {
        providerId: 'aliyun',
        model: 'qwen3.6-flash',
        endpoint: '/test',
        // Provider 返回的请求标识用于定位 DashScope 服务端日志。
        providerRequestId: 'req-debug',
        rawRequest: { input: {}, model: 'qwen3.6-flash' },
        streamEvents: [{ index: 0, raw: 'data: {...}' }],
        accumulatedContent: '{"summary":"Hello"}',
        reasoning: 'thinking...',
        tokenUsage: { input: 10, output: 20 },
        structuredOutputMode: 'json_schema',
        generationIntent: {
          capabilitySource: 'provider_metadata',
          requested: { reasoning: { enabled: true } },
          applied: { enable_thinking: true },
          omitted: [],
          warnings: [],
        },
      };

      executeTaskWithEnvelopeMock.mockResolvedValue({
        ...successResult,
        completion: {
          state: 'truncated',
          finishReason: 'length',
        },
        _streamDebug: streamDebug,
      });

      await executeAiTaskProviderCall(createBaseInput());

      expect(invokeMock).toHaveBeenCalledTimes(1);
      const [channel, filename, payload] = invokeMock.mock.calls[0];
      expect(channel).toBe('ai:writeDebugFile');
      expect(filename).toMatch(/^answer-stream-.*\.json$/);
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        status: 'success',
        providerId: 'aliyun',
        model: 'qwen3.6-flash',
        question: 'Test question?',
        rawText: successResult.rawText,
        usage: successResult.usage,
        resourcePolicy: {
          inputBudgetTokens: 5000,
          contextWindowTokens: 8192,
          latencyClass: 'background',
        },
        rawRequest: { input: {}, model: 'qwen3.6-flash' },
        providerRequestId: 'req-debug',
        accumulatedContent: '{"summary":"Hello"}',
        reasoning: 'thinking...',
        streamTokenUsage: { input: 10, output: 20 },
        providerCompletion: {
          state: 'truncated',
          finishReason: 'length',
        },
        structuredOutputMode: 'json_schema',
        generationIntent: {
          capabilitySource: 'provider_metadata',
          requested: { reasoning: { enabled: true } },
          applied: { enable_thinking: true },
          omitted: [],
          warnings: [],
        },
      });
      // Must NOT include raw streamEvents
      expect(payload).not.toHaveProperty('streamDebug');
      expect(payload).not.toHaveProperty('streamEvents');
    });

    it('does not persist the removed model override capability source', async () => {
      executeTaskWithEnvelopeMock.mockResolvedValue({
        ...successResult,
        _streamDebug: {
          generationIntent: {
            capabilitySource: 'model_override',
            requested: {},
            applied: {},
            omitted: [],
            warnings: [],
          },
        },
      });

      await executeAiTaskProviderCall(createBaseInput());

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).not.toHaveProperty('generationIntent');
    });

    it('writes request identity into the transport trace for cross-layer correlation', async () => {
      const input = createBaseInput();
      input.requestKey = 'request-1';
      input.scopeKey = 'session-1';
      input.groupId = 'context-extraction';
      input.taskType = 'interview-context-resume';

      executeTaskWithEnvelopeMock.mockResolvedValue(successResult);

      await executeAiTaskProviderCall(input);

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        requestKey: 'request-1',
        scopeKey: 'session-1',
        groupId: 'context-extraction',
        taskType: 'interview-context-resume',
        providerSource: 'server',
      });
    });

    it('writes sampled stream probe timeline to a separate debug file for multi-chunk requests', async () => {
      const input = createBaseInput();
      input.question = '[使用多chunk]';
      input.envelope.userQuestion = '[使用多chunk]';
      input.envelope.renderedPrompt = '[使用多chunk]';
      input.envelope.normalizedMessages = [
        { role: 'user', content: '[使用多chunk]' },
      ];

      executeTaskWithEnvelopeMock.mockImplementation(
        async (_envelope, streamHooks) => {
          streamHooks.onTextDelta({
            text: 'visible generated text',
            reasoning: 'hidden chain',
          });
          return {
            ...successResult,
            _streamDebug: {
              streamProbeTimeline: [
                {
                  boundary: 'provider.raw_sse',
                  providerId: 'aliyun',
                  model: 'qwen3.6-flash',
                  index: 1,
                  elapsedMs: 12,
                  chunkLength: 22,
                  reasoningLength: 0,
                  hasUsage: false,
                },
              ],
            },
          };
        }
      );

      await executeAiTaskProviderCall(input);

      expect(invokeMock).toHaveBeenCalledTimes(2);
      const [answerChannel, answerFilename, answerPayload] =
        invokeMock.mock.calls[0];
      expect(answerChannel).toBe('ai:writeDebugFile');
      expect(answerFilename).toMatch(/^answer-stream-.*\.json$/);
      expect(answerPayload.streamProbeTimeline).toBeUndefined();

      const [probeChannel, probeFilename, probePayload] =
        invokeMock.mock.calls[1];
      expect(probeChannel).toBe('ai:writeDebugFile');
      expect(probeFilename).toMatch(/^answer-stream-probe-.*\.json$/);
      expect(probePayload).toMatchObject({
        diagnosticType: 'transport_probe',
        status: 'success',
        providerId: 'aliyun',
        runtimeProvider: 'aliyun',
        model: 'qwen3.6-flash',
        endpoint:
          'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
        question: '[使用多chunk]',
      });
      expect(probePayload.streamProbeTimeline).toEqual([
        expect.objectContaining({
          boundary: 'provider.raw_sse',
          index: 1,
          chunkLength: 22,
        }),
        expect.objectContaining({
          boundary: 'preload.text_delta',
          index: 1,
          textLength: 'visible generated text'.length,
          reasoningLength: 'hidden chain'.length,
        }),
      ]);
      expect(JSON.stringify(probePayload.streamProbeTimeline)).not.toContain(
        'visible generated text'
      );
      expect(JSON.stringify(probePayload.streamProbeTimeline)).not.toContain(
        'hidden chain'
      );
    });

    it('writes debug file on success even without _streamDebug', async () => {
      executeTaskWithEnvelopeMock.mockResolvedValue(successResult);

      await executeAiTaskProviderCall(createBaseInput());

      expect(invokeMock).toHaveBeenCalledTimes(1);
      const [channel, filename, payload] = invokeMock.mock.calls[0];
      expect(channel).toBe('ai:writeDebugFile');
      expect(filename).toMatch(/^answer-stream-.*\.json$/);
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        status: 'success',
        providerId: 'aliyun',
        question: 'Test question?',
        rawText: successResult.rawText,
        usage: successResult.usage,
      });
      expect(payload.rawRequest).toBeUndefined();
      expect(payload.accumulatedContent).toBeUndefined();
      expect(payload.reasoning).toBeUndefined();
      expect(payload.streamTokenUsage).toBeUndefined();
    });

    it('writes debug file on error including streamDebug enrichment', async () => {
      const streamDebug = {
        providerId: 'aliyun',
        model: 'qwen3.6-flash',
        endpoint: '/test',
        rawRequest: { input: {}, model: 'qwen3.6-flash' },
        streamEvents: [{ index: 0, raw: 'data: {...}' }],
        accumulatedContent: '',
        reasoning: '',
        tokenUsage: { input: 10, output: 0 },
      };
      const providerError = new Error('AI provider returned empty summary.');
      (providerError as unknown as Record<string, unknown>).streamDebug =
        streamDebug;

      executeTaskWithEnvelopeMock.mockRejectedValue(providerError);

      await expect(
        executeAiTaskProviderCall(createBaseInput())
      ).rejects.toThrow('AI provider returned empty summary.');

      expect(invokeMock).toHaveBeenCalledTimes(1);
      const [channel, filename, payload] = invokeMock.mock.calls[0];
      expect(channel).toBe('ai:writeDebugFile');
      expect(filename).toMatch(/^answer-stream-.*\.json$/);
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        status: 'error',
        providerId: 'aliyun',
        question: 'Test question?',
        errorName: 'Error',
        errorMessage: 'AI provider returned empty summary.',
        rawRequest: { input: {}, model: 'qwen3.6-flash' },
        accumulatedContent: '',
        streamTokenUsage: { input: 10, output: 0 },
      });
      // Must NOT include raw streamEvents
      expect(payload).not.toHaveProperty('streamDebug');
      expect(payload).not.toHaveProperty('streamEvents');
      // reasoning is empty string, should be omitted
      expect(payload.reasoning).toBeUndefined();
    });

    it('writes debug file on error even without streamDebug', async () => {
      const plainError = new Error('Network failure');
      executeTaskWithEnvelopeMock.mockRejectedValue(plainError);

      await expect(
        executeAiTaskProviderCall(createBaseInput())
      ).rejects.toThrow('Network failure');

      expect(invokeMock).toHaveBeenCalledTimes(1);
      const [channel, filename, payload] = invokeMock.mock.calls[0];
      expect(channel).toBe('ai:writeDebugFile');
      expect(filename).toMatch(/^answer-stream-.*\.json$/);
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        status: 'error',
        providerId: 'aliyun',
        question: 'Test question?',
        errorName: 'Error',
        errorMessage: 'Network failure',
      });
      expect(payload.rawRequest).toBeUndefined();
      expect(payload.accumulatedContent).toBeUndefined();
      expect(payload.reasoning).toBeUndefined();
      expect(payload.streamTokenUsage).toBeUndefined();
    });

    it('在流式中止且错误没有 streamDebug 时保留已收到的累计内容', async () => {
      executeTaskWithEnvelopeMock.mockImplementation(
        async (_envelope, streamHooks) => {
          streamHooks.onTextDelta({
            text: '{"extractedInfo":{"name":"张三"}',
            reasoning: '正在整理简历',
          });
          throw Object.assign(new Error('BodyStreamBuffer was aborted'), {
            name: 'AbortError',
          });
        }
      );

      await expect(
        executeAiTaskProviderCall(createBaseInput())
      ).rejects.toThrow('BodyStreamBuffer was aborted');

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        status: 'error',
        accumulatedContent: '{"extractedInfo":{"name":"张三"}',
        reasoning: '正在整理简历',
        providerCompletion: { state: 'aborted' },
      });
    });

    it('在超时错误中记录生命周期字段和已累计内容', async () => {
      const timeoutError = Object.assign(new Error('AI request timed out'), {
        code: 'timeout',
        reason: 'timeout',
        __aiTimeout: true,
        cancelReason: 'timeout',
        timeoutPhase: 'total',
        timeoutMs: 60000,
        elapsedMs: 60000,
        streamDebug: {
          accumulatedContent: '{"extractedInfo":{"name":"张三"}',
          structuredOutputMode: 'json_schema',
        },
      });
      executeTaskWithEnvelopeMock.mockRejectedValue(timeoutError);

      await expect(
        executeAiTaskProviderCall(createBaseInput())
      ).rejects.toThrow('AI request timed out');

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        requestOutcome: 'timeout',
        cancelReason: 'timeout',
        timeoutPhase: 'total',
        timeoutMs: 60000,
        elapsedMs: 60000,
        accumulatedContent: '{"extractedInfo":{"name":"张三"}',
        providerCompletion: { state: 'aborted' },
        structuredOutputMode: 'json_schema',
      });
    });

    it('在 Provider 原生 AbortError 中保留请求上下文的用户取消来源', async () => {
      const input = createBaseInput();
      input.activeRequestContext = {
        cancelReason: 'user_interrupt',
      } as NonNullable<
        import(
          '../aiTaskProviderCall'
        ).AiTaskProviderCallInput['activeRequestContext']
      >;
      executeTaskWithEnvelopeMock.mockRejectedValue(
        Object.assign(new Error('aborted'), { name: 'AbortError' })
      );

      await expect(executeAiTaskProviderCall(input)).rejects.toThrow('aborted');

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        requestOutcome: 'cancelled',
        cancelReason: 'user_interrupt',
      });
    });

    it('原生 AbortError 通过动态请求取消来源识别为用户取消', async () => {
      const input = createBaseInput();
      // 取消发生在 Provider 调用开始之后，来源必须在写 Debug 时动态读取。
      input.getRequestCancelReason = vi.fn().mockReturnValue('user_interrupt');
      executeTaskWithEnvelopeMock.mockRejectedValue(
        Object.assign(new Error('aborted'), { name: 'AbortError' })
      );

      await expect(executeAiTaskProviderCall(input)).rejects.toThrow('aborted');

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        requestOutcome: 'cancelled',
        cancelReason: 'user_interrupt',
      });
    });

    it('失败 Debug 保留请求时间线和已收到内容长度', async () => {
      const input = createBaseInput();
      input.requestCancelReason = 'user_interrupt';
      executeTaskWithEnvelopeMock.mockImplementation(
        async (_envelope, streamHooks) => {
          streamHooks.onTextDelta({ text: '{"summary":"partial"}' });
          throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        }
      );

      await expect(executeAiTaskProviderCall(input)).rejects.toThrow('aborted');

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        diagnosticType: 'transport_trace',
        requestOutcome: 'cancelled',
        cancelReason: 'user_interrupt',
        startedAt: expect.any(String),
        endedAt: expect.any(String),
        abortedAt: expect.any(String),
        lastContentAt: expect.any(String),
        rawTextLength: '{"summary":"partial"}'.length,
      });
    });
  });

  describe('in non-dev mode', () => {
    it('uses the generic transport boundary for raw task results', async () => {
      const input = createBaseInput();
      const transportResult = {
        rawText: '{"title":"岗位复盘计划","stages":[]}',
        model: 'qwen3.6-flash',
        providerRequestId: 'raw-001',
        provider: { id: 'aliyun', displayName: '阿里云 DashScope' },
        usage: {
          unit: 'token' as const,
          inputQuantity: 10,
          outputQuantity: 20,
        },
      };
      executeTaskWithEnvelopeMock.mockResolvedValue(transportResult);

      const result = await executeAiTaskProviderCall(input);

      expect(executeTaskWithEnvelopeMock).toHaveBeenCalledWith(
        input.envelope,
        expect.objectContaining({ onTextDelta: expect.any(Function) }),
        expect.objectContaining({ reasoning: undefined })
      );
      expect(result).toMatchObject({
        rawText: transportResult.rawText,
        model: transportResult.model,
        providerRequestId: transportResult.providerRequestId,
        usage: transportResult.usage,
      });
      // 请求级 telemetry 属于公共执行上下文，不应混入 Provider transport 结果。
      expect(result).not.toHaveProperty('tokenTelemetry');
      expect(result).not.toHaveProperty('answer');
    });

    it('透传 Provider 的统一完成状态，不把它丢在 preload 边界', async () => {
      const transportResult = {
        ...successResult,
        completion: {
          state: 'truncated' as const,
          finishReason: 'length',
        },
      };
      executeTaskWithEnvelopeMock.mockResolvedValue(transportResult);

      const result = await executeAiTaskProviderCall(createBaseInput());

      expect(result.completion).toEqual({
        state: 'truncated',
        finishReason: 'length',
      });
    });

    it('Debug 优先记录统一结果中的完成状态', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      executeTaskWithEnvelopeMock.mockResolvedValue({
        ...successResult,
        completion: {
          state: 'truncated' as const,
          finishReason: 'length',
        },
        _streamDebug: { structuredOutputMode: 'json_schema' },
      });

      await executeAiTaskProviderCall(createBaseInput());

      const [, , payload] = invokeMock.mock.calls[0];
      expect(payload).toMatchObject({
        providerCompletion: {
          state: 'truncated',
          finishReason: 'length',
        },
      });
    });

    it('does NOT write debug file on success', async () => {
      executeTaskWithEnvelopeMock.mockResolvedValue({
        ...successResult,
        _streamDebug: { some: 'data' },
      });

      await executeAiTaskProviderCall(createBaseInput());

      expect(invokeMock).not.toHaveBeenCalled();
    });

    it('does NOT write debug file on error', async () => {
      const providerError = new Error('fail');
      (providerError as unknown as Record<string, unknown>).streamDebug = {
        some: 'data',
      };
      executeTaskWithEnvelopeMock.mockRejectedValue(providerError);

      await expect(
        executeAiTaskProviderCall(createBaseInput())
      ).rejects.toThrow('fail');

      expect(invokeMock).not.toHaveBeenCalled();
    });
  });

  it('uses the frozen Provider binding instead of resolving the Registry again', async () => {
    const createBoundProvider = vi.fn().mockReturnValue({});
    const boundFallbackPolicy = vi.fn().mockReturnValue('fallback' as const);
    const input = {
      ...createBaseInput(),
      providerBinding: {
        /** 中文：模拟选择阶段已经冻结的 Provider 运行时绑定。 */
        createRuntimeProvider: createBoundProvider,
        streamFallbackPolicy: boundFallbackPolicy,
        mapProviderError: vi.fn(),
        supportsServerBindingEndpoint: false,
        resolveRequestTarget: vi.fn(),
      },
    } as unknown as import('../aiTaskProviderCall').AiTaskProviderCallInput;
    executeTaskWithEnvelopeMock.mockResolvedValue(successResult);

    await executeAiTaskProviderCall(input);

    expect(createBoundProvider).toHaveBeenCalledWith(
      input.runtimeProviderConfig,
      expect.any(Function)
    );
    expect(boundFallbackPolicy).toHaveBeenCalledTimes(0);
    expect(createRuntimeProviderMock).not.toHaveBeenCalled();
  });

  it('优先使用公共 Operation 传入的 AbortSignal 创建 Provider', async () => {
    const commonController = new AbortController();
    const legacyController = new AbortController();
    executeTaskWithEnvelopeMock.mockResolvedValue(successResult);

    await executeAiTaskProviderCall({
      ...createBaseInput(),
      // 中文：公共生命周期传入的新信号必须覆盖旧的控制器兼容字段。
      signal: commonController.signal,
      activeController: legacyController,
    });

    const [, signalProvider] = createRuntimeProviderMock.mock.calls[0];
    expect(signalProvider()).toBe(commonController.signal);
  });
});
