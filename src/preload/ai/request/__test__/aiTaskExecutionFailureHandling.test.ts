import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createAiTaskStageError,
} from '../aiTaskFailure';
import { handleAiTaskExecutionFailure } from '../aiTaskExecutionFailureHandling';
import type { ActiveRequestContext } from '../aiRequestContext';
import type { AiTaskSelection } from '../aiTaskSelection';

const { finalizeAiTaskFailure, logPipelinePhase } = vi.hoisted(
  () => ({
    finalizeAiTaskFailure: vi.fn(),
    logPipelinePhase: vi.fn(),
  })
);

/** 中文：失败收口测试使用的最小运行配置，避免把不完整对象当作 Route。 */
const runtimeProviderConfig = {
  apiKey: '',
  baseUrl: 'https://api.example.com',
  model: 'gpt-4o-mini',
};

vi.mock('../aiTaskFinalize', () => ({
  finalizeAiTaskFailure,
}));

vi.mock('../aiTaskSelection', async () => {
  const actual = await vi.importActual<
    typeof import('../aiTaskSelection')
  >('../aiTaskSelection');
  return {
    ...actual,
    logPipelinePhase,
  };
});

const createSelection = (): AiTaskSelection => ({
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
  },
  binding: {
    /** 中文：测试显式提供独立 Binding，验证失败收口不从 Route 取适配器。 */
    createRuntimeProvider: vi.fn(),
    streamFallbackPolicy: vi.fn(),
    mapProviderError: vi.fn(),
    supportsServerBindingEndpoint: false,
    resolveRequestTarget: vi.fn(),
  },
});

describe('aiTaskExecutionFailureHandling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rethrows the original cause before selection completes', async () => {
    const error = createAiTaskStageError(
      'selection',
      new Error('provider missing')
    );

    await expect(
      handleAiTaskExecutionFailure({
        error,
        selection: null,
        requestRecord: null,
        requestMeta: {},
        requestUrl: '',
        requestModel: '',
        reserveContext: null,
      })
    ).rejects.toThrow('provider missing');

    expect(logPipelinePhase).toHaveBeenCalledWith(
      'request_failed_before_selection_complete',
      {
        failurePhase: 'selection',
      }
    );
    expect(finalizeAiTaskFailure).not.toHaveBeenCalled();
  });

  it('encodes structured selection phase in a bridge-safe error code', async () => {
    await expect(
      handleAiTaskExecutionFailure({
        error: createAiTaskStageError('selection', {
          code: 'provider_not_configured',
        }),
        selection: null,
        requestRecord: null,
        requestMeta: {},
        requestUrl: '',
        requestModel: '',
        reserveContext: null,
      })
    ).rejects.toMatchObject({
      code: 'ai_selection:provider_not_configured',
    });
  });

  it('delegates selected failures to finalizeAiTaskFailure', async () => {
    const mappedError = new Error('mapped');
    finalizeAiTaskFailure.mockRejectedValue(mappedError);
    const selection = createSelection();
    const activeRequestContext = {
      usageIntentId: 'usage-1',
    } as ActiveRequestContext;

    await expect(
      handleAiTaskExecutionFailure({
        error: createAiTaskStageError(
          'provider_call',
          new Error('provider boom')
        ),
        selection,
        requestRecord: {
          scopeKey: 'answer:card-1',
          controller: new AbortController(),
          requestContext: activeRequestContext,
        },
        requestMeta: {
          scopeKey: 'answer:card-1',
        },
        requestUrl: selection.route.requestUrl,
        requestModel: selection.route.requestModel,
        reserveContext: null,
        finalTelemetrySnapshot: {
          estimatedInputTokens: 111,
          estimatedOutputTokens: 222,
          source: 'estimated',
        },
      })
    ).rejects.toThrow('mapped');

    expect(finalizeAiTaskFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: selection.route,
        providerBinding: selection.binding,
        activeRequestContext,
        failurePhase: 'provider_call',
        requestUrl: selection.route.requestUrl,
        requestModel: selection.route.requestModel,
      })
    );
  });

  it('uses the invocation-owned context when the scope already points to another request', async () => {
    const selection = createSelection();
    const invocationContext = {
      usageIntentId: 'usage-invocation',
    } as ActiveRequestContext;
    finalizeAiTaskFailure.mockResolvedValue({ code: 'failed' });

    await handleAiTaskExecutionFailure({
      error: createAiTaskStageError(
        'provider_call',
        new Error('provider boom')
      ),
      selection,
      requestRecord: {
        scopeKey: 'answer:card-1',
        controller: new AbortController(),
        requestContext: invocationContext,
      },
      requestMeta: {
        scopeKey: 'answer:card-1',
      },
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      reserveContext: null,
    });

    expect(finalizeAiTaskFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        activeRequestContext: invocationContext,
      })
    );
  });

  it('把请求管理器记录的替换来源传给最终错误收口', async () => {
    const selection = createSelection();
    finalizeAiTaskFailure.mockResolvedValue({ code: 'failed' });

    await handleAiTaskExecutionFailure({
      error: createAiTaskStageError(
        'provider_call',
        Object.assign(new Error('aborted'), { name: 'AbortError' })
      ),
      selection,
      requestRecord: {
        scopeKey: 'answer:card-1',
        controller: new AbortController(),
        requestContext: null,
        cancelReason: 'superseded',
      },
      requestMeta: { scopeKey: 'answer:card-1' },
      requestUrl: selection.route.requestUrl,
      requestModel: selection.route.requestModel,
      reserveContext: null,
    });

    expect(finalizeAiTaskFailure).toHaveBeenCalledWith(
      expect.objectContaining({ requestCancelReason: 'superseded' })
    );
  });
});
