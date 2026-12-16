import { afterEach, describe, expect, it, vi } from 'vitest';

import { createProvider } from '../deepseek';

describe('DeepSeek BYOK Provider', () => {
  it.each(['wait', 'stream'] as const)('%s 保留模型元数据允许的 max 思考强度', async mode => {
    const frame = { choices: [{ message: { content: 'ok' }, delta: { content: 'ok' }, finish_reason: 'stop' }] };
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(
      mode === 'wait' ? JSON.stringify(frame) : `data: ${JSON.stringify(frame)}\n\ndata: [DONE]\n\n`, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const provider = createProvider({ apiKey: 'test-key', model: 'deepseek-flash', baseUrl: 'https://api.deepseek.com',
      modelCapabilities: { 'deepseek-flash': { reasoning: { supported: true, efforts: ['low', 'high', 'max'] } } },
    }, () => undefined);
    const request = { prompt: 'question', reasoning: { enabled: true, effort: 'max' as const },
      resourcePolicy: { maxOutputTokens: 8192, generationLimitScope: 'total' as const } };
    const result = mode === 'wait' ? await provider.generate(request) : await provider.generateStream!(request, vi.fn());
    expect(result.rawText).toBe('ok');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      thinking: { type: 'enabled' }, reasoning_effort: 'max', max_tokens: 8192,
    });
  });
  it('流式请求使用同一生成上限翻译，保留长度终止与实际用量', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response([
        'data: {"choices":[{"delta":{"content":"partial answer"},"finish_reason":"length"}],"usage":{"prompt_tokens":10,"completion_tokens":32,"total_tokens":42}}',
        'data: [DONE]',
      ].join('\n\n') + '\n\n', { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = createProvider({ apiKey: 'test-key', model: 'deepseek-flash', baseUrl: 'https://api.deepseek.com' }, () => undefined);
    const result = await provider.generateStream?.({
      prompt: 'answer',
      reasoning: { enabled: true },
      resourcePolicy: { maxOutputTokens: 32 },
    }, vi.fn());
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.max_tokens).toBe(32);
    expect(body).not.toHaveProperty('max_completion_tokens');
    expect(body.stream).toBe(true);
    expect(result?.rawText).toBe('partial answer');
    expect(result?.completion).toMatchObject({ finishReason: 'length' });
    expect(result?.usage).toMatchObject({ outputQuantity: 32, quantity: 42 });
  });
  it.each([undefined, false, true])(
    '思考意图 %s 时均把生成上限翻译为 DeepSeek max_tokens',
    async enabled => {
      const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify({
          choices: [{ message: { content: '{"answer":"ok"}' } }],
        }), { status: 200 })
      );
      vi.stubGlobal('fetch', fetchMock);
      const provider = createProvider({ apiKey: 'test-key', model: 'deepseek-flash', baseUrl: 'https://api.deepseek.com' }, () => undefined);
      await provider.generate({
        prompt: 'return json',
        resourcePolicy: { maxOutputTokens: 2048 },
        ...(enabled !== undefined ? { reasoning: { enabled } } : {}),
      });
      const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
      expect(body.max_tokens).toBe(2048);
      expect(body).not.toHaveProperty('max_completion_tokens');
    }
  );
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('通过共享 OpenAI-compatible transport 返回 DeepSeek 身份', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            id: 'deepseek-request-1',
            model: 'deepseek-flash',
            choices: [
              {
                message: {
                  content: '{"answer":"ok"}',
                  reasoning_content: '先检查输入',
                },
              },
            ],
            usage: {
              prompt_tokens: 12,
              completion_tokens: 4,
              total_tokens: 16,
            },
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider(
      {
        apiKey: 'sk-deepseek-test',
        model: 'deepseek-flash',
        baseUrl: 'https://api.deepseek.com',
      },
      () => undefined
    );

    const result = await provider.generate({ prompt: 'return json' });

    expect(result.rawText).toBe('{"answer":"ok"}');
    expect(result.reasoning).toBe('先检查输入');
    expect(result.provider).toEqual({
      id: 'deepseek',
      displayName: 'DeepSeek',
    });
    expect(result.usage).toMatchObject({
      unit: 'token',
      quantity: 16,
      inputQuantity: 12,
      outputQuantity: 4,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.deepseek.com/chat/completions'
    );
  });

  it('使用 DeepSeek 支持的 JSON object 输出，而不是 JSON Schema 参数', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            id: 'deepseek-request-2',
            model: 'deepseek-flash',
            choices: [{ message: { content: '{"answer":"ok"}' } }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider(
      {
        apiKey: 'sk-deepseek-test',
        model: 'deepseek-flash',
        baseUrl: 'https://api.deepseek.com',
      },
      () => undefined
    );

    await provider.generate({
      prompt: 'return json',
      outputJsonSchema: {
        type: 'object',
        properties: { answer: { type: 'string' } },
      },
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const requestBody = JSON.parse(String(requestInit.body)) as Record<
      string,
      unknown
    >;

    expect(requestInit.headers).toMatchObject({
      Authorization: 'Bearer sk-deepseek-test',
    });
    expect(requestBody.response_format).toEqual({ type: 'json_object' });
    expect(requestBody).not.toHaveProperty('response_format.json_schema');
  });

  it('把公共 reasoning 意图转换为 DeepSeek thinking 协议字段', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            id: 'deepseek-request-reasoning',
            model: 'deepseek-flash',
            choices: [{ message: { content: '{"answer":"ok"}' } }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider(
      {
        apiKey: 'sk-deepseek-test',
        model: 'deepseek-flash',
        baseUrl: 'https://api.deepseek.com',
      },
      () => undefined
    );

    const result = await provider.generate({
      prompt: 'return json',
      reasoning: { enabled: true, effort: 'high' },
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const requestBody = JSON.parse(String(requestInit.body)) as Record<
      string,
      unknown
    >;
    expect(requestBody.thinking).toEqual({ type: 'enabled' });
    expect(requestBody).not.toHaveProperty('reasoning_effort');
    expect(result._streamDebug).toMatchObject({
      generationIntent: {
        capabilitySource: 'adapter_rule',
        requested: { reasoning: { enabled: true, effort: 'high' } },
        applied: {
          thinking: { type: 'enabled' },
        },
        omitted: ['reasoning.effort'],
      },
    });
  });

  it('模型能力未知时不发送显式采样覆盖参数', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            id: 'deepseek-request-sampling',
            model: 'deepseek-flash',
            choices: [{ message: { content: '{"answer":"ok"}' } }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider(
      {
        apiKey: 'sk-deepseek-test',
        model: 'deepseek-flash',
        baseUrl: 'https://api.deepseek.com',
      },
      () => undefined
    );

    await provider.generate({
      prompt: 'return json',
      sampling: { temperature: 0.9, topP: 0.8 },
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const requestBody = JSON.parse(String(requestInit.body)) as Record<
      string,
      unknown
    >;
    expect(requestBody.temperature).toBeUndefined();
    expect(requestBody).not.toHaveProperty('top_p');
  });

  it('部分模型能力字段缺失时回退到 DeepSeek Manifest', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"ok":true}' } }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider(
      {
        apiKey: 'sk-deepseek-test',
        model: 'custom-model',
        baseUrl: 'https://api.deepseek.com',
        modelCapabilities: {
          'custom-model': {
            inputModalities: ['text'],
            reasoning: { supported: false },
          },
        },
      },
      () => undefined
    );

    await expect(
      provider.generate({
        prompt: 'return json',
        outputJsonSchema: { type: 'object' },
      })
    ).resolves.toMatchObject({ rawText: '{"ok":true}' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
