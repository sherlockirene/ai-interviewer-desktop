import { describe, expect, it } from 'vitest';
import { normalizeAiStreamError } from '../aiRequestHelpers';

describe('normalizeAiStreamError', () => {
  it('preserves streamDebug and providerUsage from the original error', () => {
    const streamDebug = {
      providerId: 'aliyun',
      model: 'qwen3.6-flash',
      endpoint: '/test',
      rawRequest: {},
      streamEvents: [],
      accumulatedContent: '',
      reasoning: '',
    };
    const providerUsage = { inputQuantity: 10, outputQuantity: 20 };

    const originalError = new Error('validation failed');
    (originalError as unknown as Record<string, unknown>).streamDebug = streamDebug;
    (originalError as unknown as Record<string, unknown>).providerUsage = providerUsage;
    (originalError as unknown as Record<string, unknown>).code = 'invalid_ai_result';

    const result = normalizeAiStreamError(originalError);

    expect(result.streamDebug).toEqual(streamDebug);
    expect(result.providerUsage).toEqual(providerUsage);
    expect(result.code).toBe('invalid_ai_result');
  });

  it('does not include streamDebug or providerUsage when absent from original error', () => {
    const result = normalizeAiStreamError(new Error('plain error'));

    expect(result.streamDebug).toBeUndefined();
    expect(result.providerUsage).toBeUndefined();
  });

  it('preserves the Provider transport phase across the preload stream boundary', () => {
    const originalError = Object.assign(new Error('empty response'), {
      code: 'provider_empty_response',
      aiTaskPhase: 'provider_transport' as const,
    });

    const result = normalizeAiStreamError(originalError);

    expect(result).toMatchObject({
      code: 'provider_empty_response',
      aiTaskPhase: 'provider_transport',
      message: 'empty response',
    });
  });

  it('保留公共超时的生命周期字段，不附加 Provider 阶段', () => {
    const originalError = Object.assign(new Error('AI request timed out'), {
      code: 'timeout',
      __aiTimeout: true,
      cancelReason: 'timeout',
      timeoutPhase: 'total',
      timeoutMs: 1000,
      elapsedMs: 1000,
    });

    const result = normalizeAiStreamError(originalError);

    expect(result).toMatchObject({
      code: 'timeout',
      cancelReason: 'timeout',
      timeoutPhase: 'total',
      timeoutMs: 1000,
      elapsedMs: 1000,
    });
    expect(result.aiTaskPhase).toBeUndefined();
  });

  it('preserves streamDebug even when error has no code property', () => {
    const streamDebug = { providerId: 'test', model: 'm1', endpoint: '/e', rawRequest: {}, streamEvents: [], accumulatedContent: '', reasoning: '' };
    const originalError = new Error('some random error');
    (originalError as unknown as Record<string, unknown>).streamDebug = streamDebug;

    const result = normalizeAiStreamError(originalError);

    expect(result.streamDebug).toEqual(streamDebug);
    expect(result.code).toBe('retryable');
  });

  it('保留跨边界传递的公共请求上下文', () => {
    const result = normalizeAiStreamError({
      code: 'retryable',
      requestContext: {
        requestKey: 'request-stream-1',
        taskType: 'interview-answer',
        scopeKey: 'answer:card-1',
        model: 'gpt-4o-mini',
        source: 'byok',
      },
    });

    expect(result.requestContext).toEqual({
      requestKey: 'request-stream-1',
      taskType: 'interview-answer',
      scopeKey: 'answer:card-1',
      model: 'gpt-4o-mini',
      source: 'byok',
    });
  });
});
