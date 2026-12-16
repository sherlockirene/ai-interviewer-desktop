// 测试 LLM 业务失败层只负责错误映射，不重复执行计费收口。
import { describe, expect, it, vi } from 'vitest';

import { resolveFailureEvidenceLevel } from '../aiEvidencePolicy';
import type { ActiveRequestContext } from '../aiRequestContext';
import { finalizeAiTaskFailure } from '../aiTaskFinalize';
import type { AiTaskSelection } from '../aiTaskSelection';

/** 中文：失败映射测试使用的冻结 Provider 运行配置。 */
const runtimeProviderConfig = {
  apiKey: '',
  baseUrl: 'https://api.example.com',
  model: 'gpt-4o-mini',
};

/** 中文：构造 Route 与运行时 Binding 分离的错误映射输入。 */
const createSelection = (input: {
  /** 中文：测试请求使用的 Provider 标识。 */
  providerId: string;
  /** 中文：测试请求使用的 BYOK 或 Server 来源。 */
  source: 'byok' | 'server';
  /** 中文：测试请求的 Provider 地址。 */
  requestUrl: string;
  /** 中文：测试请求使用的模型。 */
  requestModel: string;
  /** 中文：Provider 错误映射替身。 */
  mapProviderError: (error: unknown) => { code: string; reason?: string };
}): AiTaskSelection => ({
  availableProviders: [input.providerId] as AiTaskSelection['availableProviders'],
  route: {
    domain: 'ai',
    providerId: input.providerId,
    source: input.source,
    model: input.requestModel,
    runtimeProvider: input.providerId,
    runtimeProviderConfig,
    requestUrl: input.requestUrl,
    requestModel: input.requestModel,
    fallbackReason: null,
    selectionKey: `ai:${input.providerId}:${input.source}:${input.requestModel}`,
    serverDualChannelPricingProviders: [],
    serverReserveEstimates: {},
    serverReservePolicies: {},
    reasoningConfig: {},
  } as AiTaskSelection['route'],
  binding: {
    /** 中文：测试只验证错误映射边界，不复制 Provider 实现。 */
    createRuntimeProvider: vi.fn(),
    streamFallbackPolicy: vi.fn(),
    mapProviderError: input.mapProviderError as AiTaskSelection['binding']['mapProviderError'],
    supportsServerBindingEndpoint: false,
    resolveRequestTarget: vi.fn(),
  },
});

const createBaseInput = (
  /** 中文：待映射的 Provider 原始错误。 */
  error: unknown,
  /** 中文：Provider 错误映射替身。 */
  mapProviderError: (error: unknown) => { code: string; reason?: string }
) => {
  const selection = createSelection({
    providerId: 'ollama',
    source: 'byok',
    requestUrl: 'http://localhost:11434/api/generate',
    requestModel: 'gemma3:1b',
    mapProviderError,
  });
  return {
    selection: selection.route,
    providerBinding: selection.binding,
    activeRequestContext: null,
    error,
    requestUrl: 'http://localhost:11434/api/generate',
    requestModel: 'gemma3:1b',
    reserveContext: null,
  };
};

describe('aiTaskFinalize', () => {
  it('uses no evidence for cancelled requests without stream output', () => {
    expect(resolveFailureEvidenceLevel('cancelled', false)).toBe('none');
  });

  it('uses weak evidence for cancelled requests with stream output', () => {
    expect(resolveFailureEvidenceLevel('cancelled', true)).toBe('weak');
  });

  it('uses weak evidence for failed and timed out requests', () => {
    expect(resolveFailureEvidenceLevel('failed', false)).toBe('weak');
    expect(resolveFailureEvidenceLevel('timeout', false)).toBe('weak');
  });

  it('does not infer task validity from a free-form Provider message', async () => {
    const mapProviderError = vi.fn().mockReturnValue({
      code: 'retryable',
      reason: 'provider_error',
    });
    const error = new Error('AI provider returned empty summary.');

    await expect(
      finalizeAiTaskFailure(createBaseInput(error, mapProviderError))
    ).rejects.toMatchObject({
      code: 'retryable',
      reason: 'provider_error',
    });
    expect(mapProviderError).toHaveBeenCalledWith(error);
  });

  it('preserves a task-owned structured validation error', async () => {
    const mapProviderError = vi.fn().mockReturnValue({ code: 'retryable' });
    const error = Object.assign(
      new Error('AI provider returned empty key points.'),
      { code: 'invalid_ai_result', reason: 'empty_response' }
    );

    await expect(
      finalizeAiTaskFailure(createBaseInput(error, mapProviderError))
    ).rejects.toMatchObject({
      code: 'invalid_ai_result',
      reason: 'empty_response',
    });
    expect(mapProviderError).not.toHaveBeenCalled();
  });

  it('preserves transport diagnostics on a mapped Provider error', async () => {
    const mapProviderError = vi.fn().mockReturnValue({
      code: 'permission_denied',
      reason: 'endpoint_not_found',
    });
    const error = new Error('Some provider error') as Error & {
      streamDebug?: unknown;
      providerUsage?: unknown;
      aiTaskPhase?: string;
    };
    error.streamDebug = { endpoint: '/chat' };
    error.providerUsage = { inputQuantity: 10, outputQuantity: 20 };
    error.aiTaskPhase = 'provider_transport';

    await expect(
      finalizeAiTaskFailure(createBaseInput(error, mapProviderError))
    ).rejects.toMatchObject({
      code: 'permission_denied',
      reason: 'endpoint_not_found',
      streamDebug: { endpoint: '/chat' },
      providerUsage: { inputQuantity: 10, outputQuantity: 20 },
      aiTaskPhase: 'provider_transport',
    });
    expect(mapProviderError).toHaveBeenCalledWith(error);
  });

  it('preserves request cancellation reason and public request context', async () => {
    const mapProviderError = vi.fn().mockReturnValue({
      code: 'retryable',
      reason: 'provider_error',
    });
    const error = new Error('aborted');
    error.name = 'AbortError';
    const selection = createSelection({
      providerId: 'ollama',
      source: 'byok',
      requestUrl: 'http://localhost:11434/api/generate',
      requestModel: 'gemma3:1b',
      mapProviderError,
    });
    const activeRequestContext = {
      cancelReason: 'superseded',
    } as ActiveRequestContext;

    await expect(
      finalizeAiTaskFailure({
        selection: selection.route,
        providerBinding: selection.binding,
        activeRequestContext,
        error,
        requestCancelReason: 'superseded',
        requestUrl: 'http://localhost:11434/api/generate',
        requestModel: 'gemma3:1b',
        reserveContext: null,
        requestContext: {
          requestKey: 'request-1',
          scopeKey: 'answer:card-1',
          source: 'byok',
        },
      })
    ).rejects.toMatchObject({
      code: 'retryable',
      cancelReason: 'superseded',
      requestContext: {
        requestKey: 'request-1',
        scopeKey: 'answer:card-1',
        source: 'byok',
      },
    });
  });
});
