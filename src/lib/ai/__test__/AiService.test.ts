import { describe, expect, it, vi } from 'vitest';

import { AiService } from '../AiService';
import type { AiProviderTransport } from '../AiProvider';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRequestEnvelope,
  AiRawResultDelta,
} from '../types';

/** 构造 service 单元测试使用的最小请求信封。 */
const createEnvelope = (
  /** 最终发送给 Provider 的用户问题。 */
  userQuestion = '生成复盘计划'
): AiRequestEnvelope => ({
  systemInstruction: '只输出任务要求的内容',
  userQuestion,
  renderedPrompt: userQuestion,
  normalizedMessages: [{ role: 'user', content: userQuestion }],
});

/** 构造 transport 层单元测试使用的原始结果。 */
const createTransportResult = (
  /** Provider 返回的完整文本。 */
  rawText = '{"title":"计划"}'
): AiProviderTransportResult => ({
  rawText,
  model: 'test-model',
  provider: { id: 'test', displayName: 'Test Provider' },
});

describe('AiService', () => {
  it('将请求信封和资源策略传递给一次性 transport', async () => {
    const captured: AiProviderRequest[] = [];
    const provider: AiProviderTransport = {
      generate: vi.fn(async (request: AiProviderRequest) => {
        captured.push(request);
        return createTransportResult();
      }),
    };
    const service = new AiService(provider);
    const envelope = {
      ...createEnvelope(),
      outputJsonSchema: { type: 'object', required: ['title'] },
    };

    await service.executeTaskWithEnvelope(
      envelope,
      undefined,
      { resourcePolicy: { contextWindowTokens: 8192 } },
      '只输出任务要求的内容'
    );

    expect(captured[0]).toMatchObject({
      prompt: envelope.renderedPrompt,
      envelope,
      resourcePolicy: { contextWindowTokens: 8192 },
      outputJsonSchema: envelope.outputJsonSchema,
    });
  });

  it('把计费前冻结的有效生成意图交给 Provider 边界', async () => {
    const captured: AiProviderRequest[] = [];
    const provider: AiProviderTransport = {
      generate: vi.fn(async (request: AiProviderRequest) => {
        captured.push(request);
        return createTransportResult();
      }),
    };
    const service = new AiService(provider);
    const resolvedGenerationIntent = {
      reasoning: { enabled: false },
      sampling: { temperature: 0.3 },
    };

    await service.executeTaskWithEnvelope(createEnvelope(), undefined, {
      resolvedGenerationIntent,
      generationIntentDiagnostics: {
        omitted: ['reasoning.effort'],
        warnings: ['capability_reasoning_effort_omitted'],
      },
    });

    expect(captured[0]).toMatchObject({
      resolvedGenerationIntent,
      generationIntentDiagnostics: {
        omitted: ['reasoning.effort'],
        warnings: ['capability_reasoning_effort_omitted'],
      },
    });
  });

  it('等待模式只调用统一的一次性 transport，并原样返回原始结果', async () => {
    const result = createTransportResult('{"stages":[]}');
    const provider: AiProviderTransport = {
      generate: vi.fn().mockResolvedValue(result),
      generateStream: vi.fn(),
    };
    const service = new AiService(provider);

    await expect(
      service.executeTaskWithEnvelope(createEnvelope())
    ).resolves.toEqual(result);
    expect(provider.generate).toHaveBeenCalledOnce();
    expect(provider.generateStream).not.toHaveBeenCalled();
  });

  it('流式模式只调用统一的流式 transport，并转发原始文本增量', async () => {
    const deltas: AiRawResultDelta[] = [];
    const provider: AiProviderTransport = {
      generate: vi.fn(),
      generateStream: vi.fn(async (_request, onDelta) => {
        const delta = { text: '{"title":', reasoning: '分析任务' };
        deltas.push(delta);
        onDelta(delta);
        return createTransportResult('{"title":"计划"}');
      }),
    };
    const service = new AiService(provider);
    const onTextDelta = vi.fn();

    const result = await service.executeTaskWithEnvelope(
      createEnvelope(),
      { onTextDelta }
    );

    expect(result.rawText).toBe('{"title":"计划"}');
    expect(deltas).toEqual([{ text: '{"title":', reasoning: '分析任务' }]);
    expect(onTextDelta).toHaveBeenCalledWith(deltas[0]);
    expect(provider.generate).not.toHaveBeenCalled();
  });

  it('按配置决定流式错误是回退到同一任务还是直接抛出', async () => {
    const fallback = vi.fn();
    const provider: AiProviderTransport = {
      generate: vi.fn().mockResolvedValue(createTransportResult()),
      generateStream: vi.fn().mockRejectedValue(new Error('stream failed')),
    };
    const service = new AiService(provider, {
      streamFallbackPolicy: () => 'fallback',
    });

    await service.executeTaskWithEnvelope(createEnvelope(), {
      onTextDelta: vi.fn(),
      onFallback: fallback,
    });

    expect(fallback).toHaveBeenCalledWith({
      reason: 'stream_failed',
      message: 'stream failed',
    });
    expect(provider.generate).toHaveBeenCalledOnce();
  });
});
