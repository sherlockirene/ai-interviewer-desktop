import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createCompletionResponse,
  createRunnerFixture,
  createSseResponse,
  createStructuredContent,
} from './openAiCompatibleRunner.fixtures';

describe('openAiCompatibleRunner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('一次性请求返回原始文本、模型、Provider 和用量', async () => {
    const { runner } = createRunnerFixture();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createCompletionResponse(createStructuredContent(), {
          usage: {
            prompt_tokens: 12,
            completion_tokens: 18,
            total_tokens: 30,
          },
        })
      )
    );

    const result = await runner.generate({ prompt: '生成结果' });

    expect(JSON.parse(result.rawText)).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      explanation: 'E',
    });
    expect(result.provider).toEqual({
      id: 'openai-compatible',
      displayName: 'OpenAICompatible',
    });
    expect(result.usage).toEqual({
      unit: 'token',
      quantity: 30,
      inputQuantity: 12,
      outputQuantity: 18,
    });
    expect(result.completion).toEqual({
      state: 'completed',
    });
  });

  it('未知模型不发送 Provider 默认采样参数', async () => {
    const { runner } = createRunnerFixture();
    const fetchMock = vi.fn(async () =>
      createCompletionResponse(createStructuredContent())
    );
    vi.stubGlobal('fetch', fetchMock);

    await runner.generate({ prompt: '生成结果' });

    const [, init] = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('temperature');
  });

  it('模型明确支持温度时保留 Provider 默认采样参数', async () => {
    const { runner } = createRunnerFixture({
      capabilityProfile: {
        providerId: 'demo',
        model: 'demo-model',
        capabilitySource: 'provider_metadata',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: { state: 'unknown' },
        generation: {
          temperature: { state: 'supported', min: 0, max: 1 },
          topP: { state: 'unknown' },
          stop: { state: 'unknown' },
        },
        output: {
          structuredOutput: 'supported',
          structuredOutputLevel: 'prompt_only',
        },
        constraints: [],
      },
    });
    const fetchMock = vi.fn(async () =>
      createCompletionResponse(createStructuredContent())
    );
    vi.stubGlobal('fetch', fetchMock);

    await runner.generate({ prompt: '生成结果' });

    const [, init] = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.temperature).toBe(0.2);
  });

  it('流式请求只返回原始文本增量，不解析业务字段', async () => {
    const { runner } = createRunnerFixture();
    const fetchMock = vi.fn(async () =>
      createSseResponse([
        'data: {"model":"demo-model","choices":[{"delta":{"content":"{\\"title\\":\\"计划\\""}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"}"}}]}\n\n',
        'data: [DONE]\n\n',
      ])
    );
    vi.stubGlobal('fetch', fetchMock);

    const deltas: Array<{ text: string; reasoning?: string }> = [];
    const result = await runner.generateStream({ prompt: '生成计划' }, delta => {
      deltas.push(delta);
    });

    expect(result.rawText).toBe('{"title":"计划"}');
    expect(result.reasoning).toBeUndefined();
    expect(deltas.some(delta => delta.text.includes('title'))).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('流式请求返回供应商请求 ID', async () => {
    const { runner } = createRunnerFixture();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createSseResponse([
          'data: {"id":"chatcmpl-stream-1","model":"demo-model","choices":[{"delta":{"content":"{\\"ok\\":true}"},"finish_reason":null}]}\n\n',
          'data: {"id":"chatcmpl-stream-1","choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const result = await runner.generateStream({ prompt: '生成结果' }, () => undefined);

    expect(result.providerRequestId).toBe('chatcmpl-stream-1');
    expect(result.completion).toEqual({
      state: 'completed',
      finishReason: 'stop',
    });
  });

  it('流式请求在达到输出上限时标记为截断', async () => {
    const { runner } = createRunnerFixture();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createSseResponse([
          'data: {"id":"chatcmpl-stream-length","model":"demo-model","choices":[{"delta":{"content":"{\\"partial\\":true}"},"finish_reason":"length"}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const result = await runner.generateStream({ prompt: '生成结果' }, () => undefined);

    expect(result.completion).toEqual({
      state: 'truncated',
      finishReason: 'length',
    });
  });

  it('reasoning 能力由 Provider 能力计划统一提取', async () => {
    const { runner } = createRunnerFixture({
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      model: 'deepseek-chat',
      reasoning: true,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createSseResponse([
          'data: {"model":"deepseek-chat","choices":[{"delta":{"reasoning_content":"思考1","content":"{\\"ok\\":true}"}}]}\n\n',
          'data: {"choices":[{"delta":{"reasoning_content":"思考2"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const result = await runner.generateStream({ prompt: '生成结果' }, () => undefined);

    expect(result.rawText).toBe('{"ok":true}');
    expect(result.reasoning).toBe('思考1思考2');
  });

  it('支持非 SSE 的流式完成帧作为原始结果', async () => {
    const { runner } = createRunnerFixture();
    vi.stubGlobal('fetch', vi.fn(async () =>
      createSseResponse([
        JSON.stringify({
          id: 'chatcmpl-fallback',
          model: 'demo-model',
          choices: [{ message: { content: createStructuredContent() } }],
        }),
      ])
    ));

    const result = await runner.generateStream({ prompt: '生成结果' }, () => undefined);

    expect(JSON.parse(result.rawText)).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      explanation: 'E',
    });
  });

  it('Provider 拒绝结构化输出时按适配器策略逐级降级', async () => {
    const { runner, logger } = createRunnerFixture({
      structuredOutput: 'json_schema',
      shouldRetryWithoutJsonMode: () => true,
    });
    const rejected = (message: string) =>
      new Response(JSON.stringify({ error: { message } }), { status: 400 });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(rejected('json_schema is unsupported'))
      .mockResolvedValueOnce(rejected('json_object is unsupported'))
      .mockResolvedValueOnce(createCompletionResponse(createStructuredContent()));
    vi.stubGlobal('fetch', fetchMock);

    const result = await runner.generate({
      prompt: '生成结果',
      outputJsonSchema: {
        type: 'object',
        required: ['summary'],
        properties: { summary: { type: 'string' } },
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.rawText).toContain('Hello');
    expect(logger.info).toHaveBeenCalledWith(
      'ai.provider.retry',
      expect.objectContaining({ providerSpecificFallback: 'structured_output_downgrade' })
    );
  });

  it('请求格式由统一模型能力 Profile 决定，不读取旧计划的结构化输出字段', async () => {
    const { runner } = createRunnerFixture({
      structuredOutput: 'json_schema',
      capabilityProfile: {
        providerId: 'demo',
        model: 'demo-model',
        capabilitySource: 'provider_metadata',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: { state: 'unknown' },
        generation: {
          temperature: { state: 'unknown' },
          topP: { state: 'unknown' },
          stop: { state: 'unknown' },
        },
        output: {
          structuredOutput: 'supported',
          structuredOutputLevel: 'json_object',
        },
        constraints: [],
      },
    });
    const fetchMock = vi.fn(async () =>
      createCompletionResponse(createStructuredContent())
    );
    vi.stubGlobal('fetch', fetchMock);

    await runner.generate({
      prompt: '生成结果',
      outputJsonSchema: {
        type: 'object',
        properties: { summary: { type: 'string' } },
      },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.response_format).toEqual({ type: 'json_object' });
  });
});
