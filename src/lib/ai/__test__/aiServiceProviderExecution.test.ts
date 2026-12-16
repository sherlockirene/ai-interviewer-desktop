import { describe, expect, it, vi } from 'vitest';

import type {
  AiProviderRequest,
  AiRawResultDelta,
} from '../types';
import { executeAiProviderTransportRequest } from '../aiServiceProviderExecution';

const sampleTransportResult = {
  rawText: '{"reviewFocus":"关注状态边界"}',
  reasoning: '先确认任务输出契约。',
  model: 'mock-model',
  providerRequestId: 'provider-request-1',
};

describe('aiServiceProviderExecution', () => {
  it('returns provider transport data without validating interview-answer fields', async () => {
    const provider = {
      generate: vi.fn().mockResolvedValue(sampleTransportResult),
    };

    const result = await executeAiProviderTransportRequest({
      provider,
      request: {
        prompt: 'prompt',
      } satisfies AiProviderRequest,
      logger: undefined,
    });

    expect(result).toEqual(sampleTransportResult);
    expect('answer' in result).toBe(false);
  });

  it('uses the same transport contract for a non-streaming task', async () => {
    const provider = {
      generate: vi.fn().mockResolvedValue({
        rawText: '{"ok":true}',
      }),
    };

    const result = await executeAiProviderTransportRequest({
      provider,
      request: {
        prompt: 'prompt',
      } satisfies AiProviderRequest,
      logger: undefined,
    });

    expect(result.rawText).toBe('{"ok":true}');
  });

  it('rejects a whitespace-only one-shot result at the transport boundary', async () => {
    const provider = {
      generate: vi.fn().mockResolvedValue({
        rawText: '   ',
        reasoning: '只有思考过程',
        model: 'empty-model',
        providerRequestId: 'request-empty',
        usage: { unit: 'token', inputQuantity: 9, outputQuantity: 3 },
        provider: { id: 'test-provider', displayName: 'Test Provider' },
      }),
    };

    await expect(
      executeAiProviderTransportRequest({
        provider,
        request: { prompt: 'prompt' } satisfies AiProviderRequest,
        logger: undefined,
      })
    ).rejects.toMatchObject({
      code: 'provider_empty_response',
      aiTaskPhase: 'provider_transport',
      providerUsage: { inputQuantity: 9, outputQuantity: 3 },
      streamDebug: expect.objectContaining({
        providerId: 'test-provider',
        model: 'empty-model',
        providerRequestId: 'request-empty',
        accumulatedContent: '   ',
        reasoning: '只有思考过程',
      }),
    });
  });

  it('treats an empty stream result as a same-contract fallback signal', async () => {
    const onFallback = vi.fn();
    const provider = {
      generate: vi.fn().mockResolvedValue(sampleTransportResult),
      generateStream: vi.fn().mockResolvedValue({ rawText: '' }),
    };

    const result = await executeAiProviderTransportRequest({
      provider,
      request: { prompt: 'prompt' } satisfies AiProviderRequest,
      logger: undefined,
      streamHooks: { onTextDelta: vi.fn(), onFallback },
    });

    expect(result).toEqual(sampleTransportResult);
    expect(provider.generate).toHaveBeenCalledOnce();
    expect(onFallback).toHaveBeenCalledWith({
      reason: 'stream_failed',
      message: 'AI provider response did not include content.',
    });
  });

  it('falls back to one-shot when stream provider fails and policy allows fallback', async () => {
    const onFallback = vi.fn();
    const provider = {
      generate: vi.fn().mockResolvedValue(sampleTransportResult),
      generateStream: vi
        .fn()
        .mockRejectedValue(new Error('stream boom')),
    };

    const result = await executeAiProviderTransportRequest({
      provider,
      request: {
        prompt: 'prompt',
      } satisfies AiProviderRequest,
      logger: undefined,
      streamHooks: { onTextDelta: vi.fn(), onFallback },
      streamFallbackPolicy: () => 'fallback',
    });

    expect(result).toEqual(sampleTransportResult);
    expect(provider.generate).toHaveBeenCalledOnce();
    expect(onFallback).toHaveBeenCalledWith({
      reason: 'stream_failed',
      message: 'stream boom',
    });
  });

  it('已有文本增量时不对同一请求重复 fallback', async () => {
    const onFallback = vi.fn();
    const onTextDelta = vi.fn();
    const streamError = new Error('stream boom after partial content');
    const provider = {
      generate: vi.fn().mockResolvedValue(sampleTransportResult),
      generateStream: vi.fn(async (_request, emitDelta) => {
        // 中文注释：该增量已经被页面消费，后续不能再用同一请求生成第二份结果。
        emitDelta({ text: '{"partial":true}' } satisfies AiRawResultDelta);
        throw streamError;
      }),
    };

    await expect(
      executeAiProviderTransportRequest({
        provider,
        request: { prompt: 'prompt' } satisfies AiProviderRequest,
        logger: undefined,
        streamHooks: { onTextDelta, onFallback },
        streamFallbackPolicy: () => 'fallback',
      })
    ).rejects.toBe(streamError);

    expect(onTextDelta).toHaveBeenCalledWith({ text: '{"partial":true}' });
    expect(provider.generate).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('AbortError 不进入普通 fallback', async () => {
    const onFallback = vi.fn();
    const abortError = Object.assign(new Error('用户取消'), {
      name: 'AbortError',
    });
    const provider = {
      generate: vi.fn().mockResolvedValue(sampleTransportResult),
      generateStream: vi.fn().mockRejectedValue(abortError),
    };

    await expect(
      executeAiProviderTransportRequest({
        provider,
        request: { prompt: 'prompt' } satisfies AiProviderRequest,
        logger: undefined,
        streamHooks: { onTextDelta: vi.fn(), onFallback },
      })
    ).rejects.toBe(abortError);

    expect(provider.generate).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('uses raw-result stream hooks when provider supports raw_result streaming', async () => {
    const onTextDelta = vi.fn();
    const provider = {
      generate: vi.fn(),
      generateStream: vi.fn(async (_request, emitDelta) => {
        emitDelta({ text: '{"partial":true}' } satisfies AiRawResultDelta);
        return { rawText: '{"done":true}' };
      }),
    };

    const result = await executeAiProviderTransportRequest({
      provider,
      request: {
        prompt: 'prompt',
      } satisfies AiProviderRequest,
      logger: undefined,
      streamHooks: { onTextDelta },
    });

    expect(onTextDelta).toHaveBeenCalledWith({ text: '{"partial":true}' });
    expect(result.rawText).toBe('{"done":true}');
    expect(provider.generate).not.toHaveBeenCalled();
  });
});
