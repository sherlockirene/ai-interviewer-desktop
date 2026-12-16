import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDashScopeNativeProvider } from '../dashScopeNativeCore';

const createProvider = () =>
  createDashScopeNativeProvider({
    apiKey: 'test-key',
    baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
    model: 'qwen-flash',
    temperature: 0.2,
    providerId: 'aliyun',
    displayName: '阿里云 DashScope',
  });

describe('DashScope Native transport core', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('通过一次性请求返回原始文本、用量和请求标识', async () => {
    const rawText = '{"title":"计划","stages":[]}';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            output: { choices: [{ message: { content: rawText } }] },
            usage: {
              input_tokens: 229,
              output_tokens: 134,
              total_tokens: 363,
              image_tokens: 47,
            },
            request_id: 'req-core',
          }),
          { status: 200 }
        )
      )
    );

    const result = await createProvider().generate({ prompt: '生成计划' });

    expect(result.rawText).toBe(rawText);
    expect(result.providerRequestId).toBe('req-core');
    expect(result.usage).toMatchObject({
      inputQuantity: 229,
      outputQuantity: 134,
      imageInputTokens: 47,
    });
    expect(result._streamDebug).toMatchObject({
      structuredOutputMode: 'json_object',
      generationIntent: {
        capabilitySource: 'adapter_rule',
        omitted: [],
        warnings: [],
      },
    });
  });

  it('部分模型能力字段缺失时回退到 DashScope Manifest', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          output: { choices: [{ message: { content: '{"ok":true}' } }] },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = createDashScopeNativeProvider({
      apiKey: 'test-key',
      baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
      model: 'custom-model',
      temperature: 0.2,
      providerId: 'aliyun',
      displayName: '阿里云 DashScope',
      modelCapabilities: {
        'custom-model': {
          inputModalities: ['text'],
          reasoning: { supported: false },
        },
      },
    });

    await expect(
      provider.generate({
        prompt: '返回 JSON',
        outputJsonSchema: { type: 'object' },
      })
    ).resolves.toMatchObject({ rawText: '{"ok":true}' });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      parameters?: Record<string, unknown>;
    };
    expect(body.parameters).not.toHaveProperty('temperature');
  });

  it('将 SSE 内容作为原始文本流，并保留安全诊断', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"output":{"choices":[{"message":{"content":"{\\"title\\":\\"计划\\"}","reasoning_content":"思考"}}]},"request_id":"req-stream"}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"output":{"choices":[{"message":{"content":"","reasoning_content":""},"finish_reason":"stop"}]},"request_id":"req-stream"}\n\n'
          )
        );
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const onDelta = vi.fn();
    const provider = createProvider();
    expect(provider.generateStream).toBeDefined();
    const result = await provider.generateStream!(
      { prompt: '[使用多chunk] 生成计划' },
      onDelta
    );

    expect(result.rawText).toContain('计划');
    expect(result.reasoning).toBe('思考');
    expect(result._streamDebug).toMatchObject({
      providerId: 'aliyun',
      providerRequestId: 'req-stream',
      structuredOutputMode: 'json_object',
    });
    expect(result.completion).toEqual({
      state: 'completed',
      finishReason: 'stop',
    });
    expect(onDelta).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining('计划') })
    );
  });

  it('流响应没有正文时应在 Provider 边界失败并保留诊断', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    await expect(
      createProvider().generateStream!({ prompt: '生成计划' }, vi.fn())
    ).rejects.toMatchObject({
      message: 'DashScope stream response did not include content.',
      streamDebug: expect.objectContaining({
        providerId: 'aliyun',
        accumulatedContent: '',
      }),
    });
  });

  it('流式 AbortError 保留实际结构化输出模式', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"output":{"choices":[{"message":{"content":"partial"}}]}}\n\n'
          )
        );
        controller.error(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    await expect(
      createProvider().generateStream!({ prompt: '生成计划' }, vi.fn())
    ).rejects.toMatchObject({
      name: 'AbortError',
      streamDebug: expect.objectContaining({
        structuredOutputMode: 'json_object',
      }),
    });
  });

  it('只有结束帧或 reasoning 时也不能返回空 raw 结果', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"output":{"choices":[{"message":{"reasoning_content":"思考中"}}]}}\n\n'
          )
        );
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    await expect(
      createProvider().generateStream!({ prompt: '生成计划' }, vi.fn())
    ).rejects.toMatchObject({
      message: 'DashScope stream response did not include content.',
    });
  });

  it('供应商返回错误时保留 DashScope 错误语义', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ code: 'InvalidApiKey', message: 'Invalid API key' }),
          { status: 401 }
        )
      )
    );

    await expect(createProvider().generate({ prompt: '测试' })).rejects.toMatchObject({
      name: 'AliyunApiError',
      status: 401,
      providerCode: 'InvalidApiKey',
    });
  });

  it('HTTP 失败时保留实际结构化输出模式', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ code: 'InvalidApiKey', message: 'Invalid API key' }),
          { status: 401 }
        )
      )
    );

    await expect(
      createProvider().generate({
        prompt: '测试',
        outputJsonSchema: {
          type: 'object',
          properties: { summary: { type: 'string' } },
        },
      })
    ).rejects.toMatchObject({
      name: 'AliyunApiError',
      streamDebug: expect.objectContaining({
        structuredOutputMode: 'json_object',
      }),
    });
  });
});
