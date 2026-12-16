import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEstimatedAiTokenTelemetry } from 'lib/ai/aiTokenTelemetry';
import { executeAiTaskExecutionCore } from '../aiTaskExecutionCore';
import type { AiTaskSelection } from '../aiTaskSelection';
import { getUsageLedgerStore, resetUsageLedgerStore } from '../../usage/UsageLedgerStore';

const executionMocks = vi.hoisted(() => ({
  prepareAiTaskRequest: vi.fn(),
  executeAiTaskProviderCall: vi.fn(),
  reserveUsageIntent: vi.fn(),
  authorizeEgressCall: vi.fn(),
  reportEgressOutcome: vi.fn(),
  reportUsageSettle: vi.fn(),
  cancelUsageIntent: vi.fn(),
}));

vi.mock('../aiTaskRequestPreparation', () => ({
  prepareAiTaskRequest: executionMocks.prepareAiTaskRequest,
}));
vi.mock('../aiTaskProviderCall', () => ({
  executeAiTaskProviderCall: executionMocks.executeAiTaskProviderCall,
}));
vi.mock('../../usage/aiUsageReserve', () => ({
  reserveUsageIntent: executionMocks.reserveUsageIntent,
}));
vi.mock('../../egress/aiEgressAuthorize', () => ({
  authorizeEgressCall: executionMocks.authorizeEgressCall,
}));
vi.mock('../../egress/aiEgressReport', () => ({
  reportEgressOutcome: executionMocks.reportEgressOutcome,
}));
vi.mock('../../usage/aiUsageSettle', () => ({
  reportUsageSettle: executionMocks.reportUsageSettle,
}));
vi.mock('../../usage/aiUsageCancel', () => ({
  cancelUsageIntent: executionMocks.cancelUsageIntent,
}));

type BillingSource = 'server' | 'byok';

/** 中文：创建与真实任务选择相同形状的路由，故意附加相反的旧镜像字段。 */
const createSelectionWithConflictingMirrors = (
  /** 中文：设置 Binding 冻结的唯一来源。 */
  source: BillingSource
): AiTaskSelection => {
  const selection: AiTaskSelection = {
    availableProviders: ['openai'],
    route: {
      domain: 'ai',
      providerId: 'openai',
      source,
      model: 'gpt-4o-mini',
      runtimeProvider: 'openai',
      runtimeProviderConfig: {
        apiKey: '',
        baseUrl: 'https://api.example.com',
        model: 'gpt-4o-mini',
      },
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
      createRuntimeProvider: vi.fn(),
      streamFallbackPolicy: vi.fn(),
      mapProviderError: vi.fn(),
      supportsServerBindingEndpoint: false,
      resolveRequestTarget: vi.fn(),
    },
  };

  /** 中文：模拟旧执行快照中的重复字段与唯一来源相反，确保它们不能改路由。 */
  Object.assign(selection.route, {
    providerSourceRequested: source === 'server' ? 'byok' : 'server',
    providerSourceEffective: source === 'server' ? 'byok' : 'server',
    useServerControlPlane: source === 'byok',
  });
  return selection;
};

/** 中文：执行一次最小真实执行核心调用，观察计费控制面和 Provider 的边界。 */
const executeTask = async (
  /** 中文：本次请求应该严格遵从的冻结来源。 */
  source: BillingSource
): Promise<void> => {
  const requestKey = `route-source-${source}`;
  const selection = createSelectionWithConflictingMirrors(source);
  const tokenTelemetry = createEstimatedAiTokenTelemetry({
    renderedPrompt: '一次测试请求',
    estimatedOutputTokens: 20,
  });
  getUsageLedgerStore().create(requestKey);
  executionMocks.prepareAiTaskRequest.mockResolvedValue({
    requestUrl: selection.route.requestUrl,
    requestModel: selection.route.requestModel,
    runtimeProviderConfig: selection.route.runtimeProviderConfig,
    requestRecord: {
      scopeKey: requestKey,
      controller: new AbortController(),
      requestContext: null,
    },
  });
  executionMocks.reserveUsageIntent.mockResolvedValue({
    usageIntentId: `usage-${source}`,
    traceId: `trace-${source}`,
  });
  executionMocks.authorizeEgressCall.mockResolvedValue({
    egressTicket: `ticket-${source}`,
    nonce: `nonce-${source}`,
    expiresAt: '2026-10-01T00:00:00.000Z',
    binding: {
      provider: 'openai',
      method: 'POST',
      path: '/chat/completions',
      hash: `hash-${source}`,
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: `digest-${source}`,
    },
    providerAuth: { delivery: 'none' },
  });
  executionMocks.executeAiTaskProviderCall.mockResolvedValue({
    rawText: '有效回答',
    provider: { id: 'openai', displayName: 'OpenAI' },
    model: 'gpt-4o-mini',
    providerRequestId: `provider-${source}`,
    usage: { unit: 'token', inputQuantity: 1, outputQuantity: 1 },
  });
  executionMocks.reportEgressOutcome.mockResolvedValue({ ok: true });
  executionMocks.reportUsageSettle.mockResolvedValue({
    ok: true,
    deferred: false,
  });

  await executeAiTaskExecutionCore({
    telemetryRequestKey: requestKey,
    normalizedInput: { question: '测试' },
    selection,
    envelope: {
      systemInstruction: '',
      userQuestion: '测试',
      normalizedMessages: [{ role: 'user', content: '测试' }],
      renderedPrompt: '测试',
    },
    requestContext: { tokenTelemetry } as never,
    executionTelemetry: {
      observeRawResult: vi.fn(),
      getStreamTextObserved: () => false,
      complete: vi.fn(),
      snapshot: () => tokenTelemetry,
    } as never,
    reserveApiBaseUrl: 'https://control.example.com',
    requestMeta: { scopeKey: requestKey },
    options: {
      requestState: { requestsByScope: {} },
      controlPlaneClient: { request: vi.fn() },
    } as never,
    executionOptions: { mode: 'wait' },
    onReserveError: vi.fn(),
  });
};

describe('AI 任务冻结来源是 Provider 调用和计费的唯一依据', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetUsageLedgerStore();
  });

  it('Server 来源即使旧镜像写成 BYOK，也必须走 Server 计费', async () => {
    await executeTask('server');

    expect(executionMocks.reserveUsageIntent).toHaveBeenCalledOnce();
    expect(executionMocks.authorizeEgressCall).toHaveBeenCalledOnce();
    expect(executionMocks.executeAiTaskProviderCall).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: expect.objectContaining({ source: 'server' }),
      })
    );
    await vi.waitFor(() => {
      expect(executionMocks.reportUsageSettle).toHaveBeenCalledOnce();
    });
  });

  it('BYOK 来源即使旧镜像写成 Server，也不得触发平台计费', async () => {
    await executeTask('byok');

    expect(executionMocks.reserveUsageIntent).not.toHaveBeenCalled();
    expect(executionMocks.authorizeEgressCall).not.toHaveBeenCalled();
    expect(executionMocks.executeAiTaskProviderCall).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: expect.objectContaining({ source: 'byok' }),
      })
    );
    expect(executionMocks.reportEgressOutcome).not.toHaveBeenCalled();
    expect(executionMocks.reportUsageSettle).not.toHaveBeenCalled();
  });
});
