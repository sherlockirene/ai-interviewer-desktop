import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEstimatedAiTokenTelemetry } from 'lib/ai/aiTokenTelemetry';
import {
  createAiTaskStageError,
  unwrapAiTaskStageError,
} from '../aiTaskFailure';
import { executeAiTaskExecutionCore } from '../aiTaskExecutionCore';
import type { AiTaskSelection } from '../aiTaskSelection';
import type { AiRequestRecord } from '../aiRequestManager';
import {
  getUsageLedgerStore,
  resetUsageLedgerStore,
} from '../../usage/UsageLedgerStore';

/** 中文：测试用的最小运行配置，保持 Route/Binding 迁移后的配置类型完整。 */
const runtimeProviderConfig = {
  apiKey: '',
  baseUrl: 'https://api.example.com',
  model: 'gpt-4o-mini',
};

const {
  prepareAiTaskRequest,
  executeAiTaskProviderCall,
  reserveUsageIntent,
  authorizeEgressCall,
  cancelUsageIntent,
  reportEgressOutcome,
  reportUsageSettle,
} = vi.hoisted(() => ({
  prepareAiTaskRequest: vi.fn(),
  executeAiTaskProviderCall: vi.fn(),
  reserveUsageIntent: vi.fn(),
  authorizeEgressCall: vi.fn(),
  cancelUsageIntent: vi.fn(),
  reportEgressOutcome: vi.fn(),
  reportUsageSettle: vi.fn(),
}));

vi.mock('../aiTaskRequestPreparation', () => ({
  prepareAiTaskRequest,
}));

vi.mock('../aiTaskProviderCall', () => ({
  executeAiTaskProviderCall,
}));

vi.mock('../../usage/aiUsageReserve', () => ({
  reserveUsageIntent,
}));

vi.mock('../../egress/aiEgressReport', () => ({
  reportEgressOutcome,
}));

vi.mock('../../usage/aiUsageSettle', () => ({
  reportUsageSettle,
}));

vi.mock('../../egress/aiEgressAuthorize', () => ({
  authorizeEgressCall,
}));

vi.mock('../../usage/aiUsageCancel', () => ({
  cancelUsageIntent,
}));

const createSelection = (
  /** 中文：测试需要覆盖的路由字段覆盖，不允许把 Binding 混入 Route。 */
  routeOverrides: Partial<AiTaskSelection['route']> = {}
): AiTaskSelection => ({
  availableProviders: ['openai'],
  route: {
    domain: 'ai',
    providerId: 'openai',
    source: 'byok',
    model: 'gpt-4o-mini',
    runtimeProvider: 'openai',
    runtimeProviderConfig,
    requestUrl: 'https://api.example.com/chat',
    requestModel: 'gpt-4o-mini',
    fallbackReason: null,
    selectionKey: 'ai:openai:byok:gpt-4o-mini',
    serverDualChannelPricingProviders: [],
    serverReserveEstimates: {},
    serverReservePolicies: {},
    reasoningConfig: {},
    ...routeOverrides,
  },
  binding: {
    /** 中文：测试只验证 Binding 的边界，不复制真实 Provider 实现。 */
    createRuntimeProvider: vi.fn(),
    streamFallbackPolicy: vi.fn(),
    mapProviderError: vi.fn(),
    supportsServerBindingEndpoint: false,
    resolveRequestTarget: vi.fn(),
  },
});

const createEnvelope = () => ({
  systemInstruction: '',
  userQuestion: '介绍一下你自己',
  normalizedMessages: [{ role: 'user' as const, content: '介绍一下你自己' }],
  renderedPrompt: '介绍一下你自己',
});

/** 创建带中文字段说明的测试请求记录，模拟一次真实执行的生命周期。 */
const createRequestRecord = (): AiRequestRecord => ({
  scopeKey: 'answer:card-1',
  controller: new AbortController(),
  requestContext: null,
});

/** 创建带中文字段说明的遥测替身，覆盖等待型和流式统一执行所需的公共接口。 */
const createExecutionTelemetryMock = () => ({
  observeRawResult: vi.fn(),
  getStreamTextObserved: vi.fn().mockReturnValue(false),
  complete: vi.fn(),
  snapshot: vi.fn().mockReturnValue(null),
});

describe('aiTaskExecutionCore', () => {
  it.each((['byok', 'server'] as const).flatMap(source => [
    { source, capability: { inputModalities: ['text'] as ('text' | 'image')[] } },
    { source, capability: {} },
    { source, capability: { inputModalities: ['text', 'image'] as ('text' | 'image')[], discoveredAtEndpoint: 'https://old.example' } },
  ]))('$source 携图模型不支持、未知或 endpoint 失效时在出站前拒绝', async ({ source, capability }) => {
    vi.clearAllMocks();
    getUsageLedgerStore().create('image-gate');
    prepareAiTaskRequest.mockResolvedValue({ runtimeProviderConfig, requestUrl: 'https://provider.example/chat', requestModel: 'text-model', requestRecord: createRequestRecord() });
    const selection = createSelection({ source, model: 'text-model', requestModel: 'text-model', reasoningConfig: { modelCapabilities: { openai: { 'text-model': capability } } } });
    await expect(executeAiTaskExecutionCore({
      telemetryRequestKey: 'image-gate', normalizedInput: { question: 'question', inputEvidence: [{ kind: 'image', mime: 'image/png', source: 'screenshot', imageRef: 'data:image/png;base64,AA==' }] },
      selection, envelope: createEnvelope(),
      requestContext: { tokenTelemetry: createEstimatedAiTokenTelemetry({ renderedPrompt: 'question', estimatedOutputTokens: 20 }) } as never,
      executionTelemetry: createExecutionTelemetryMock() as never,
      reserveApiBaseUrl: 'https://reserve.example.com', requestMeta: { taskType: 'interview-answer' },
      options: { requestState: { requestsByScope: {} } } as never,
      executionOptions: { mode: 'wait' }, onReserveError: vi.fn(),
    })).rejects.toMatchObject({ code: 'capability_unavailable', parameter: 'inputEvidence.image' });
    expect(reserveUsageIntent).not.toHaveBeenCalled();
    expect(authorizeEgressCall).not.toHaveBeenCalled();
    expect(executeAiTaskProviderCall).not.toHaveBeenCalled();
  });
  it.each(['byok', 'server'] as const)('%s 未知总额度协议在出站和预扣前拒绝', async source => {
    const selection = createSelection({ source, providerId: 'aliyun', requestModel: 'unknown-model', model: 'unknown-model' });
    const telemetryRequestKey = `unknown-limit-${source}`;
    getUsageLedgerStore().create(telemetryRequestKey);
    prepareAiTaskRequest.mockResolvedValue({ requestUrl: selection.route.requestUrl,
      requestModel: 'unknown-model', runtimeProviderConfig,
      requestRecord: createRequestRecord() });
    await expect(executeAiTaskExecutionCore({ telemetryRequestKey,
      normalizedInput: { question: '短问题', resourcePolicy: { maxOutputTokens: 8192, generationLimitScope: 'total' } },
      selection, envelope: createEnvelope(),
      requestContext: { tokenTelemetry: createEstimatedAiTokenTelemetry({ renderedPrompt: '短问题', estimatedOutputTokens: 20 }) } as never,
      executionTelemetry: createExecutionTelemetryMock() as never,
      reserveApiBaseUrl: 'https://reserve.example.com', requestMeta: { taskType: 'interview-answer' },
      options: { requestState: { requestsByScope: {} } } as never,
      executionOptions: { mode: 'wait' }, onReserveError: vi.fn(),
    })).rejects.toMatchObject({ code: 'capability_unavailable', reason: 'generation_limit_unsupported' });
    expect(executeAiTaskProviderCall).not.toHaveBeenCalled();
    expect(reserveUsageIntent).not.toHaveBeenCalled();
    expect(authorizeEgressCall).not.toHaveBeenCalled();
    expect(reportEgressOutcome).not.toHaveBeenCalled();
    expect(reportUsageSettle).not.toHaveBeenCalled();
  });
  it.each(['byok', 'server'] as const)(
    '完整输入超限时 %s 在计费及 Provider 调用前失败',
    async source => {
      const selection = createSelection({ source });
      const telemetryRequestKey = `over-budget-${source}`;
      getUsageLedgerStore().create(telemetryRequestKey);
      prepareAiTaskRequest.mockResolvedValue({
        requestUrl: selection.route.requestUrl,
        requestModel: selection.route.requestModel,
        runtimeProviderConfig,
        requestRecord: createRequestRecord(),
      });
      executeAiTaskProviderCall.mockResolvedValue({
        rawText: '不得执行',
        provider: { id: 'openai' },
      });
      const envelope = {
        ...createEnvelope(),
        normalizedMessages: [
          { role: 'system' as const, content: '超长任务指令'.repeat(100) },
        ],
      };
      await expect(
        executeAiTaskExecutionCore({
          telemetryRequestKey,
          normalizedInput: {
            question: '短问题',
            resourcePolicy: {
              maxOutputTokens: 100,
              generationLimitScope: 'total',
              inputBudgetTokens: 10,
            },
          },
          selection,
          envelope,
          requestContext: {
            tokenTelemetry: createEstimatedAiTokenTelemetry({
              renderedPrompt: '短问题',
              estimatedOutputTokens: 100,
            }),
          } as never,
          executionTelemetry: createExecutionTelemetryMock() as never,
          reserveApiBaseUrl: 'https://reserve.example.com',
          requestMeta: {},
          options: { requestState: { requestsByScope: {} } } as never,
          executionOptions: { mode: 'wait' },
          onReserveError: vi.fn(),
        })
      ).rejects.toBeDefined();
      expect(executeAiTaskProviderCall).not.toHaveBeenCalled();
      expect(reserveUsageIntent).not.toHaveBeenCalled();
      expect(authorizeEgressCall).not.toHaveBeenCalled();
    }
  );
  beforeEach(() => {
    vi.clearAllMocks();
    resetUsageLedgerStore();
    reportEgressOutcome.mockResolvedValue({ ok: true });
    reportUsageSettle.mockResolvedValue({ ok: true, deferred: false });
  });

  it('prepares request state, executes provider call, and completes telemetry', async () => {
    const selection = createSelection();
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    const executionTelemetry = createExecutionTelemetryMock();
    const telemetryRequestKey = 'req-core-1';

    // Create ledger in store before calling executionCore
    getUsageLedgerStore().create(telemetryRequestKey);

    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: 'https://api.example.com/runtime',
      requestModel: 'gpt-4.1-mini',
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });
    const providerCall = {
      rawText: '{"summary":"ok","keyPoints":["a"],"explanation":"ok"}',
      provider: { id: 'openai', displayName: 'OpenAI' },
      usage: {
        unit: 'token',
        quantity: 3,
        inputQuantity: 1,
        outputQuantity: 2,
      },
    };
    executeAiTaskProviderCall.mockResolvedValue(providerCall);

    const result = await executeAiTaskExecutionCore({
      telemetryRequestKey,
      normalizedInput: { question: '介绍一下你自己' },
      selection,
      envelope: createEnvelope(),
      requestContext: {
        tokenTelemetry,
      } as never,
      executionTelemetry: executionTelemetry as never,
      reserveApiBaseUrl: 'https://reserve.example.com',
      requestMeta: {
        scopeKey: 'answer:card-1',
      },
      options: {
        requestState: { requestsByScope: {} },
      } as never,
      executionOptions: { mode: 'wait' },
      onReserveError: vi.fn(),
    });

    expect(prepareAiTaskRequest).toHaveBeenCalledOnce();
    expect(executeAiTaskProviderCall).toHaveBeenCalledOnce();
    expect(executeAiTaskProviderCall).toHaveBeenCalledWith(
      expect.objectContaining({
        requestKey: telemetryRequestKey,
        scopeKey: 'answer:card-1',
        taskType: undefined,
        selection: expect.objectContaining({ source: 'byok' }),
        // 中文：Provider 必须收到公共 Operation 产生的取消信号，而不是继续依赖旧控制器接线。
        signal: expect.any(AbortSignal),
        // 中文：流式活动由 Provider transport 回报给公共生命周期，用于 idle 计时。
        onProviderActivity: expect.any(Function),
      })
    );
    expect(executionTelemetry.observeRawResult).not.toHaveBeenCalled();
    expect(executionTelemetry.complete).toHaveBeenCalledWith(
      providerCall.usage,
      providerCall.provider,
      'gpt-4.1-mini'
    );
    expect(result.providerCall).toBe(providerCall);
    expect(result.requestUrl).toBe('https://api.example.com/runtime');
    expect(result.requestModel).toBe('gpt-4.1-mini');
    expect(result.reserveContext).toBeNull();
    expect(result.requestContext).toEqual({
      requestKey: telemetryRequestKey,
      scopeKey: 'answer:card-1',
      providerId: 'openai',
      provider: providerCall.provider,
      model: 'gpt-4.1-mini',
      source: 'byok',
    });
  });

  it('等待型 Provider 没有 output usage 时先观察最终 raw result', async () => {
    const selection = createSelection();
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    const executionTelemetry = createExecutionTelemetryMock();
    const telemetryRequestKey = 'req-core-raw-result';
    getUsageLedgerStore().create(telemetryRequestKey);

    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });
    const providerCall = {
      rawText: '{"title":"最终结果"}',
      provider: { id: 'openai', displayName: 'OpenAI' },
    };
    executeAiTaskProviderCall.mockResolvedValue(providerCall);

    await executeAiTaskExecutionCore({
      telemetryRequestKey,
      normalizedInput: { question: '请返回结果' },
      selection,
      envelope: createEnvelope(),
      requestContext: { tokenTelemetry } as never,
      executionTelemetry: executionTelemetry as never,
      reserveApiBaseUrl: 'https://reserve.example.com',
      requestMeta: {},
      options: { requestState: { requestsByScope: {} } } as never,
      executionOptions: { mode: 'wait' },
      onReserveError: vi.fn(),
    });

    expect(executionTelemetry.getStreamTextObserved).toHaveBeenCalled();
    expect(executionTelemetry.observeRawResult).toHaveBeenCalledWith(
      providerCall
    );
  });

  it('只有 reasoning 增量时仍观察最终 raw result', async () => {
    const selection = createSelection();
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    const executionTelemetry = createExecutionTelemetryMock();
    const telemetryRequestKey = 'req-core-reasoning-only';
    getUsageLedgerStore().create(telemetryRequestKey);

    // 中文：reasoning 也算已有输出证据，但不能阻止最终正文进入公共估算。
    executionTelemetry.getStreamTextObserved.mockReturnValue(false);
    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });
    const providerCall = {
      rawText: '{"title":"最终正文"}',
      reasoning: '先分析请求',
      provider: { id: 'openai', displayName: 'OpenAI' },
    };
    executeAiTaskProviderCall.mockResolvedValue(providerCall);

    await executeAiTaskExecutionCore({
      telemetryRequestKey,
      normalizedInput: { question: '请返回结果' },
      selection,
      envelope: createEnvelope(),
      requestContext: { tokenTelemetry } as never,
      executionTelemetry: executionTelemetry as never,
      reserveApiBaseUrl: 'https://reserve.example.com',
      requestMeta: {},
      options: { requestState: { requestsByScope: {} } } as never,
      executionOptions: { mode: 'wait' },
      onReserveError: vi.fn(),
    });

    expect(executionTelemetry.getStreamTextObserved).toHaveBeenCalledOnce();
    expect(executionTelemetry.observeRawResult).toHaveBeenCalledWith(
      providerCall
    );
  });

  it.each(['stop', 'length'])(
    'Server %s 终止保留真实消费并按公共计费生命周期收口',
    async finishReason => {
      const selection = createSelection({
        source: 'server',
      });
      const tokenTelemetry = createEstimatedAiTokenTelemetry({
        renderedPrompt: 'Question',
        estimatedOutputTokens: 20,
      });
      const controlPlaneClient = { request: vi.fn() };
      const telemetryRequestKey = 'req-core-server-metered';

      getUsageLedgerStore().create(telemetryRequestKey);
      prepareAiTaskRequest.mockResolvedValue({
        requestUrl: selection.route.requestUrl,
        requestModel: selection.route.requestModel,
        runtimeProviderConfig,
        requestRecord: createRequestRecord(),
      });
      reserveUsageIntent.mockResolvedValue({
        usageIntentId: 'usage-1',
        traceId: 'trace-1',
      });
      authorizeEgressCall.mockResolvedValue({
        egressTicket: 'ticket-1',
        nonce: 'nonce-1',
        expiresAt: '2026-02-16T00:00:00.000Z',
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
        providerAuth: {
          delivery: 'headers',
          headers: {
            Authorization: 'Bearer provider-token',
          },
        },
      });
      const providerCall = {
        rawText: '{"summary":"ok","keyPoints":["a"],"explanation":"ok"}',
        provider: { id: 'openai', displayName: 'OpenAI' },
        usage: {
          unit: 'token',
          quantity: 2,
          inputQuantity: 1,
          outputQuantity: 1,
        },
        providerRequestId: 'provider-request-1',
        completion: {
          state: finishReason === 'length' ? 'truncated' : 'completed',
          finishReason,
        },
      };
      executeAiTaskProviderCall.mockResolvedValue(providerCall);

      const result = await executeAiTaskExecutionCore({
        telemetryRequestKey,
        normalizedInput: { question: '介绍一下你自己' },
        selection,
        envelope: createEnvelope(),
        requestContext: {
          tokenTelemetry,
        } as never,
        executionTelemetry: createExecutionTelemetryMock() as never,
        reserveApiBaseUrl: 'https://reserve.example.com',
        requestMeta: {
          scopeKey: 'answer:card-1',
        },
        options: {
          requestState: { requestsByScope: {} },
          controlPlaneClient,
        } as never,
        executionOptions: { mode: 'wait' },
        onReserveError: vi.fn(),
      });

      expect(result.providerCall).toBe(providerCall);
      expect(reserveUsageIntent).toHaveBeenCalledOnce();
      expect(reserveUsageIntent).toHaveBeenCalledWith(
        expect.objectContaining({ controlPlaneClient })
      );
      expect(authorizeEgressCall).toHaveBeenCalledOnce();
      expect(reportEgressOutcome).toHaveBeenCalledOnce();
      await vi.waitFor(() => {
        expect(reportUsageSettle).toHaveBeenCalledOnce();
      });
      expect(reportEgressOutcome).toHaveBeenCalledWith(
        expect.objectContaining({
          providerRequestId: 'provider-request-1',
          providerRequestIdSource: 'provider_native',
          finishReason: 'success',
        })
      );
      expect(getUsageLedgerStore().getByUsageIntentId('usage-1')).toBe(
        getUsageLedgerStore().get(telemetryRequestKey)
      );
    }
  );

  it('Server 必需结构化输出能力不足时在计费前失败', async () => {
    const outputJsonSchema = {
      type: 'object',
      properties: { answer: { type: 'string' } },
    };
    const selection = createSelection({
      providerId: 'unknown-provider',
      model: 'text-only-model',
      requestModel: 'text-only-model',
      reasoningConfig: {
        modelCapabilities: {
          openai: {
            'text-only-model': {
              /** 中文：只声明文本输入，故意不声明结构化输出能力。 */
              inputModalities: ['text'],
            },
          },
        },
      },
    });
    const telemetryRequestKey = 'req-core-capability-preflight';
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    const executionTelemetry = createExecutionTelemetryMock();
    getUsageLedgerStore().create(telemetryRequestKey);
    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });
    executeAiTaskProviderCall.mockResolvedValue({
      rawText: '{"answer":"不应发送"}',
      provider: { id: 'openai', displayName: 'OpenAI' },
    });

    await expect(
      executeAiTaskExecutionCore({
        telemetryRequestKey,
        normalizedInput: {
          question: '请返回结构化结果',
          outputJsonSchema,
        },
        selection,
        envelope: { ...createEnvelope(), outputJsonSchema },
        requestContext: { tokenTelemetry } as never,
        executionTelemetry: executionTelemetry as never,
        reserveApiBaseUrl: 'https://reserve.example.com',
        requestMeta: { taskType: 'interview-answer' },
        options: { requestState: { requestsByScope: {} } } as never,
        executionOptions: { mode: 'wait' },
        onReserveError: vi.fn(),
      })
    ).rejects.toMatchObject({
      name: 'capability_unavailable',
      code: 'capability_unavailable',
    });

    expect(executeAiTaskProviderCall).not.toHaveBeenCalled();
    expect(reserveUsageIntent).not.toHaveBeenCalled();
    expect(authorizeEgressCall).not.toHaveBeenCalled();
    expect(reportEgressOutcome).not.toHaveBeenCalled();
    expect(reportUsageSettle).not.toHaveBeenCalled();
  });

  it('settles server-managed authorize failures as failed when cancel compensation fails', async () => {
    const selection = createSelection({
      source: 'server',
    });
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    const telemetryRequestKey = 'req-core-authorize-fail';

    getUsageLedgerStore().create(telemetryRequestKey);
    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });
    reserveUsageIntent.mockResolvedValue({
      usageIntentId: 'usage-1',
      traceId: 'trace-1',
    });
    const authorizeError = new Error('authorize failed');
    authorizeEgressCall.mockRejectedValue(authorizeError);
    cancelUsageIntent.mockResolvedValue({ ok: false });

    await expect(
      executeAiTaskExecutionCore({
        telemetryRequestKey,
        normalizedInput: { question: '介绍一下你自己' },
        selection,
        envelope: createEnvelope(),
        requestContext: {
          tokenTelemetry,
        } as never,
        executionTelemetry: createExecutionTelemetryMock() as never,
        reserveApiBaseUrl: 'https://reserve.example.com',
        requestMeta: {
          scopeKey: 'answer:card-1',
        },
        options: {
          requestState: { requestsByScope: {} },
        } as never,
        executionOptions: { mode: 'wait' },
        onReserveError: vi.fn(),
      })
    ).rejects.toMatchObject(
      createAiTaskStageError('control_plane', authorizeError)
    );

    expect(executeAiTaskProviderCall).not.toHaveBeenCalled();
    expect(cancelUsageIntent).toHaveBeenCalledOnce();
    expect(reportUsageSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'control_plane',
      })
    );
  });

  it('wraps provider failures with the provider_call stage', async () => {
    const selection = createSelection();
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });
    const providerError = new Error('provider boom');
    const telemetryRequestKey = 'req-core-fail-1';
    getUsageLedgerStore().create(telemetryRequestKey);

    executeAiTaskProviderCall.mockRejectedValue(providerError);

    await expect(
      executeAiTaskExecutionCore({
        telemetryRequestKey,
        normalizedInput: { question: '介绍一下你自己' },
        selection,
        envelope: createEnvelope(),
        requestContext: {
          tokenTelemetry,
        } as never,
        executionTelemetry: createExecutionTelemetryMock() as never,
        reserveApiBaseUrl: 'https://reserve.example.com',
        requestMeta: {},
        options: {
          requestState: { requestsByScope: {} },
        } as never,
        executionOptions: { mode: 'wait' },
        onReserveError: vi.fn(),
      })
    ).rejects.toMatchObject(
      createAiTaskStageError('provider_call', providerError)
    );

    getUsageLedgerStore().create('req-core-fail-2');

    const wrapped = await executeAiTaskExecutionCore({
      telemetryRequestKey: 'req-core-fail-2',
      normalizedInput: { question: '介绍一下你自己' },
      selection,
      envelope: createEnvelope(),
      requestContext: {
        tokenTelemetry,
      } as never,
      executionTelemetry: createExecutionTelemetryMock() as never,
      reserveApiBaseUrl: 'https://reserve.example.com',
      requestMeta: {},
      options: {
        requestState: { requestsByScope: {} },
      } as never,
      executionOptions: { mode: 'wait' },
      onReserveError: vi.fn(),
    }).catch(error => error);

    expect(unwrapAiTaskStageError(wrapped)).toEqual({
      phase: 'provider_call',
      cause: providerError,
    });
  });

  it('Provider 已返回原生用量但随后失败时，账本仍使用原生用量', async () => {
    const selection = createSelection();
    const telemetryRequestKey = 'req-core-provider-usage-fail';
    getUsageLedgerStore().create(telemetryRequestKey);
    prepareAiTaskRequest.mockResolvedValue({
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      runtimeProviderConfig,
      requestRecord: createRequestRecord(),
    });

    // 中文：模拟 Provider 已经拿到原生 token 用量，但结果校验随后抛错。
    const providerError = Object.assign(new Error('结果校验失败'), {
      providerUsage: {
        unit: 'token' as const,
        inputQuantity: 12,
        outputQuantity: 4,
      },
    });
    executeAiTaskProviderCall.mockRejectedValue(providerError);

    const executionTelemetry = {
      ...createExecutionTelemetryMock(),
      // 中文：故意提供不同的估算值，确保测试锁定 Provider 优先级。
      snapshot: vi.fn().mockReturnValue({
        estimatedInputTokens: 99,
        estimatedOutputTokens: 88,
        source: 'estimated' as const,
      }),
    };

    await expect(
      executeAiTaskExecutionCore({
        telemetryRequestKey,
        normalizedInput: { question: '介绍一下你自己' },
        selection,
        envelope: createEnvelope(),
        requestContext: {
          tokenTelemetry: createEstimatedAiTokenTelemetry({
            renderedPrompt: 'Question',
            estimatedOutputTokens: 20,
          }),
        } as never,
        executionTelemetry: executionTelemetry as never,
        reserveApiBaseUrl: 'https://reserve.example.com',
        requestMeta: {},
        options: {
          requestState: { requestsByScope: {} },
        } as never,
        executionOptions: { mode: 'wait' },
        onReserveError: vi.fn(),
      })
    ).rejects.toMatchObject(
      createAiTaskStageError('provider_call', providerError)
    );

    const ledger = getUsageLedgerStore().get(telemetryRequestKey);
    expect(ledger?.getSettlePayload()).toEqual(providerError.providerUsage);
    expect(ledger?.getFinalUsageSource()).toBe('provider');
  });
});
