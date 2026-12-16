import { afterEach, describe, expect, it, vi } from 'vitest';

import { AiService } from 'lib/ai/AiService';
import type { AiProviderRequest, AiRequestEnvelope } from 'lib/ai/types';
import type { AiProviderTransport } from 'lib/ai/AiProvider';
import { createOpenAiCompatibleProviderAdapter } from 'lib/ai/providers/openai-compatible/openAiCompatibleRunner.adapter';
import { createOpenAiCompatibleRunner } from 'lib/ai/providers/openai-compatible/openAiCompatibleRunner';
import { createProviderReasoningStrategy } from 'lib/ai/providers/stream/providerReasoningStrategy';
import {
  createProviderValidationRegistry,
  type ProviderValidationRegistryEntry,
} from '../core/providerValidationRegistry';
import {
  createTestAiProviderRegistry,
  type TestProviderRegistryEntry,
} from './testkit/providerRegistry.testkit';

/** 构造 pluggability 测试使用的统一任务信封。 */
const createEnvelope = (question: string): AiRequestEnvelope => ({
  systemInstruction: '只输出任务 JSON',
  userQuestion: question,
  renderedPrompt: question,
  normalizedMessages: [{ role: 'user', content: question }],
});

class MockRuntimeProvider implements AiProviderTransport {
  async generate(
    /** 统一 Provider 请求，不包含任何 QA 专用调用方法。 */
    _request: AiProviderRequest
  ) {
    return { rawText: '{"status":"ok","items":["a","b"]}' };
  }
}

const createReasoningRunner = (usesJsonObjectMode = false) =>
  createOpenAiCompatibleRunner({
    providerLabel: usesJsonObjectMode
      ? 'MockReasoningRetryFallback'
      : 'MockReasoningRuntime',
    errorName: 'MockReasoningRuntimeError',
    apiKey: 'mock-key',
    model: 'mock-reasoning-model',
    baseUrl: 'https://mock.local/v1',
    temperature: 0.2,
    protocolPlan: {
      providerId: 'mock-reasoning-runtime',
      protocolFamily: 'openai-compatible',
      reasoning: {
        enabled: true,
        deltaField: 'reasoning_content',
        messageField: 'reasoning_content',
      },
    },
    capabilityProfile: {
      providerId: 'mock-reasoning-runtime',
      model: 'mock-reasoning-model',
      capabilitySource: 'adapter_rule',
      inputModalities: ['text'],
      imageInput: { state: 'unsupported' },
      reasoning: { state: 'supported' },
      generation: {
        temperature: { state: 'unknown' },
        topP: { state: 'unknown' },
        stop: { state: 'unknown' },
      },
      output: {
        structuredOutput: 'supported',
        structuredOutputLevel: usesJsonObjectMode
          ? 'json_object'
          : 'prompt_only',
      },
      constraints: [],
    },
    adapter: createOpenAiCompatibleProviderAdapter({
      shouldRetryWithoutJsonMode: message =>
        message.includes('Json mode response is not supported'),
      reasoningStrategy: createProviderReasoningStrategy({
        enabled: true,
        deltaField: 'reasoning_content',
        messageField: 'reasoning_content',
      }),
    }),
  });

describe('provider pluggability smoke', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('新增 Provider 只需实现统一 transport，不需要核心执行器分支', async () => {
    const runtimeEntries: TestProviderRegistryEntry<'mock-runtime'>[] = [
      {
        providerId: 'mock-runtime',
        createRuntimeProvider: () => new MockRuntimeProvider(),
        streamFallbackPolicy: () => 'throw',
        resolveRequestTarget: config => ({
          requestUrl: `${String(config)}/chat`,
          requestModel: 'mock-model',
        }),
        /** 中文：测试 Provider 的来源能力由注册条目明确声明。 */
        supportsSource: () => true,
        validateConfigForSource: () => ({ ok: true }),
        mapProviderError: () => ({
          code: 'fatal',
          message: 'mock',
          retryable: false,
        }),
        supportsServerBindingEndpoint: false,
      },
    ];
    const validationEntries: ProviderValidationRegistryEntry<'mock-runtime'>[] = [
      {
        providerId: 'mock-runtime',
        adapter: {
          validate: async () => ({ ok: true }),
          listModels: async () => ({ ok: true, models: ['mock-model'] }),
        },
      },
    ];

    const runtimeRegistry = createTestAiProviderRegistry(runtimeEntries);
    const validationRegistry = createProviderValidationRegistry(validationEntries);
    const provider = runtimeRegistry
      .resolve('mock-runtime')
      .createRuntimeProvider({} as never, () => undefined);
    const result = await new AiService(provider).executeTaskWithEnvelope(
      createEnvelope('生成 mock 任务')
    );

    expect(validationRegistry['mock-runtime']).toBeDefined();
    expect(JSON.parse(result.rawText)).toEqual({
      status: 'ok',
      items: ['a', 'b'],
    });
  });

  it('reasoning Provider 通过同一 service 流式返回原始文本和 reasoning', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"model":"mock-reasoning-model","choices":[{"delta":{"reasoning_content":"思考1","content":"{\\"ok\\":true}"}}]}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"reasoning_content":"思考2"}}]}\n\n'
          )
        );
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const registry = createTestAiProviderRegistry([
      {
        providerId: 'mock-reasoning-runtime' as const,
        createRuntimeProvider: () => createReasoningRunner(),
        streamFallbackPolicy: () => 'throw',
        resolveRequestTarget: config => ({
          requestUrl: `${config.baseUrl}/chat/completions`,
          requestModel: config.model,
        }),
        /** 中文：推理测试 Provider 同时覆盖 BYOK 和 Server 来源。 */
        supportsSource: () => true,
        validateConfigForSource: () => ({ ok: true }),
        mapProviderError: () => ({
          code: 'retryable',
          message: 'mock-reasoning',
          retryable: true,
        }),
        supportsServerBindingEndpoint: false,
      },
    ]);
    const provider = registry
      .resolve('mock-reasoning-runtime')
      .createRuntimeProvider({} as never, () => undefined);
    const deltas: Array<{ text: string; reasoning?: string }> = [];
    const result = await new AiService(provider).executeTaskWithEnvelope(
      createEnvelope('生成 reasoning 任务'),
      {
        onTextDelta: delta => deltas.push(delta),
      }
    );

    expect(result.rawText).toBe('{"ok":true}');
    expect(result.reasoning).toBe('思考1思考2');
    expect(deltas.length).toBeGreaterThan(0);
  });

  it('Provider 结构化输出降级仍发生在协议层，不进入任务解释器', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: 'Json mode response is not supported' } }),
          { status: 400 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'completion-1',
            model: 'mock-reasoning-model',
            choices: [{ message: { content: '{"status":"ok"}' } }],
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createReasoningRunner(true);
    const result = await new AiService(provider).executeTaskWithEnvelope(
      createEnvelope('生成结果')
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.rawText).toBe('{"status":"ok"}');
  });
});
