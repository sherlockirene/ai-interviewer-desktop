import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnthropicAiProvider } from '../AnthropicProvider';
import { OpenAiChatProvider } from '../OpenAiProvider';
import { VolcengineChatProvider } from '../VolcengineProvider';
import { AliyunChatProvider } from '../aliyun/AliyunChatProvider';

/** 所有 Provider 共用的统一业务请求，验证适配器只改变协议包装而不改变语义。 */
const commonRequest = {
  envelope: {
    systemInstruction: '你是面试复盘助手。',
    userQuestion: '解释缓存一致性。',
    renderedPrompt: '解释缓存一致性。',
    normalizedMessages: [
      { role: 'system' as const, content: '你是面试复盘助手。' },
      { role: 'user' as const, content: '解释缓存一致性。' },
    ],
  },
  resourcePolicy: {
    contextWindowTokens: 16_384,
    maxOutputTokens: 768,
  },
  reasoning: { enabled: true },
  outputJsonSchema: {
    type: 'object',
    required: ['summary', 'keyPoints', 'explanation'],
    properties: {
      summary: { type: 'string' },
      keyPoints: { type: 'array', items: { type: 'string' } },
      explanation: { type: 'string' },
    },
  },
};

const jsonAnswer = JSON.stringify({
  summary: 'ok',
  keyPoints: ['cache'],
  explanation: 'explanation',
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('non-Ollama provider adapter request matrix', () => {
  it('openai forwards normalized messages and OpenAI-specific output fields', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'chatcmpl-mock',
            model: 'gpt-test',
            choices: [{ message: { content: jsonAnswer } }],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 20,
              total_tokens: 30,
            },
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OpenAiChatProvider({
      apiKey: 'test-key',
      model: 'gpt-test',
      baseUrl: 'http://mock.local/v1',
    });
    const result = await provider.generate(commonRequest);

    expect(JSON.parse(result.rawText).summary).toBe('ok');
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.messages).toMatchObject([
      {
        role: 'system',
        content: expect.stringContaining('你是面试复盘助手。'),
      },
      { role: 'user', content: '解释缓存一致性。' },
    ]);
    expect(body.stream).toBe(false);
    expect(body.max_completion_tokens).toBe(768);
    expect(body.response_format).toBeDefined();
    expect(body).not.toHaveProperty('contextWindowTokens');
  });

  it('openai returns raw task JSON without applying answer parsing', async () => {
    const rawTaskResult = JSON.stringify({
      title: 'Backend review plan',
      stages: [],
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'chatcmpl-raw',
            model: 'gpt-test',
            choices: [{ message: { content: rawTaskResult } }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OpenAiChatProvider({
      apiKey: 'test-key',
      model: 'gpt-test',
      baseUrl: 'http://mock.local/v1',
    });
    const result = await provider.generate(commonRequest);

    expect(result.rawText).toBe(rawTaskResult);
    expect(result).not.toHaveProperty('answer');
  });

  it('volcengine maps output budget and structured output to its protocol', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'chatcmpl-mock',
            model: 'doubao-test',
            choices: [{ message: { content: jsonAnswer } }],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 20,
              total_tokens: 30,
            },
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new VolcengineChatProvider({
      apiKey: 'test-key',
      model: 'doubao-test',
      baseUrl: 'http://mock.local/v1',
    });
    const result = await provider.generate(commonRequest);

    expect(JSON.parse(result.rawText).summary).toBe('ok');
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.max_tokens).toBe(768);
    expect(body).not.toHaveProperty('max_completion_tokens');
    expect(body).not.toHaveProperty('response_format');
    expect(body.messages).toMatchObject([
      {
        role: 'system',
        content: expect.stringContaining('仅返回一个 JSON 对象'),
      },
      { role: 'user', content: '解释缓存一致性。' },
    ]);
  });

  it('volcengine keeps prompt-only fallback when a model overstates schema support', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'chatcmpl-mock',
            model: 'doubao-test',
            choices: [{ message: { content: jsonAnswer } }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new VolcengineChatProvider({
      apiKey: 'test-key',
      model: 'doubao-test',
      baseUrl: 'http://mock.local/v1',
      modelCapabilities: {
        'doubao-test': {
          inputModalities: ['text'],
          structuredOutput: 'json_schema',
        },
      },
    });
    await provider.generate(commonRequest);

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as {
      response_format?: unknown;
      messages?: Array<{ role: string; content: string }>;
    };
    expect(body.response_format).toBeUndefined();
    expect(body.messages?.[0]).toMatchObject({
      role: 'system',
      content: expect.stringContaining('仅返回一个 JSON 对象'),
    });
  });

  it('volcengine uses the shared model profile to omit out-of-range sampling', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'chatcmpl-bounded',
            model: 'doubao-test',
            choices: [{ message: { content: jsonAnswer } }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new VolcengineChatProvider({
      apiKey: 'test-key',
      model: 'doubao-test',
      baseUrl: 'http://mock.local/v1',
      modelCapabilities: {
        'doubao-test': {
          inputModalities: ['text'],
          generation: {
            temperature: { supported: true, min: 0, max: 0.2 },
          },
        },
      },
    });
    await provider.generate({
      ...commonRequest,
      sampling: { temperature: 1 },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.temperature).toBe(0.2);
  });

  it.each([
    ['openai', OpenAiChatProvider, 'gpt-test', 'max_completion_tokens'],
    ['volcengine', VolcengineChatProvider, 'doubao-test', 'max_tokens'],
  ])(
    '%s maps the same semantic request to the streaming protocol',
    async (_providerId, Provider, model, outputBudgetField) => {
      const encoder = new TextEncoder();
      const sse = [
        `data: ${JSON.stringify({
          model,
          choices: [{ delta: { content: jsonAnswer }, finish_reason: null }],
        })}\n\n`,
        'data: [DONE]\n\n',
      ].join('');
      const fetchMock = vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode(sse));
                controller.close();
              },
            }),
            { status: 200 }
          )
      );
      vi.stubGlobal('fetch', fetchMock);

      const provider = new Provider({
        apiKey: 'test-key',
        model,
        baseUrl: 'http://mock.local/v1',
      });
      const result = await provider.generateStream?.(commonRequest, vi.fn());

      expect(JSON.parse(result?.rawText ?? '').summary).toBe('ok');
      const [, init] = fetchMock.mock.calls[0] as unknown as [
        unknown,
        RequestInit,
      ];
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      expect(body.stream).toBe(true);
      expect(body.stream_options).toEqual({ include_usage: true });
      expect(body[outputBudgetField]).toBe(768);
      expect(body).not.toHaveProperty(
        outputBudgetField === 'max_tokens'
          ? 'max_completion_tokens'
          : 'max_tokens'
      );
      if (outputBudgetField === 'max_tokens') {
        expect(body).not.toHaveProperty('response_format');
      }
    }
  );

  it('maps the unified reasoning switch to DashScope enable_thinking', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            output: {
              choices: [
                {
                  message: {
                    content: jsonAnswer,
                    reasoning_content: 'thinking',
                  },
                },
              ],
            },
            model: 'qwen-test',
            request_id: 'qwen-request',
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new AliyunChatProvider({
      apiKey: 'test-key',
      model: 'qwen-test',
      baseUrl: 'http://mock.local/api/v1',
      modelCapabilities: {
        'qwen-test': {
          /** 中文：测试明确声明该模型支持 reasoning，避免依赖模型名称猜测。 */
          reasoning: { supported: true, defaultEnabled: true },
        },
      },
    });
    await provider.generate(commonRequest);

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as {
      parameters?: Record<string, unknown>;
      input?: { messages?: unknown };
    };
    expect(body.input?.messages).toMatchObject([
      {
        role: 'system',
        content: expect.stringContaining('你是面试复盘助手。'),
      },
      { role: 'user', content: '解释缓存一致性。' },
    ]);
    expect(body.parameters?.enable_thinking).toBe(true);
    expect(body.parameters?.max_tokens).toBe(768);
    expect(body.parameters?.response_format).toBeDefined();
  });

  it('dashscope returns raw task JSON without applying answer parsing', async () => {
    const rawTaskResult = JSON.stringify({
      title: '岗位复盘计划',
      stages: [],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              output: {
                choices: [{ message: { content: rawTaskResult } }],
              },
              model: 'qwen-test',
              request_id: 'qwen-raw-request',
            }),
            { status: 200 }
          )
      )
    );

    const provider = new AliyunChatProvider({
      apiKey: 'test-key',
      model: 'qwen-test',
      baseUrl: 'http://mock.local/api/v1',
    });
    const result = await provider.generate(commonRequest);

    expect(result.rawText).toBe(rawTaskResult);
    expect(result).not.toHaveProperty('answer');
  });

  it('streams Claude Messages content using the unified structured answer contract', async () => {
    const encoder = new TextEncoder();
    const sse = [
      `event: message_start\ndata: ${JSON.stringify({
        type: 'message_start',
        message: {
          id: 'msg-mock',
          model: 'claude-test',
          usage: { input_tokens: 10, output_tokens: 0 },
        },
      })}\n\n`,
      `event: content_block_delta\ndata: ${JSON.stringify({
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: jsonAnswer },
      })}\n\n`,
      `event: message_delta\ndata: ${JSON.stringify({
        type: 'message_delta',
        usage: { output_tokens: 20 },
      })}\n\n`,
      `event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`,
    ].join('');
    const fetchMock = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode(sse));
              controller.close();
            },
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new AnthropicAiProvider({
      apiKey: 'test-key',
      model: 'claude-test',
      baseUrl: 'http://mock.local/v1',
    });
    const onDelta = vi.fn();
    const result = await provider.generateStream?.(commonRequest, onDelta);

    expect(JSON.parse(result?.rawText ?? '').summary).toBe('ok');
    expect(result?.usage).toMatchObject({
      unit: 'token',
      inputQuantity: 10,
      outputQuantity: 20,
    });
    expect(onDelta).toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.stream).toBe(true);
    expect(body.max_tokens).toBe(768);
    expect(body).not.toHaveProperty('response_format');
  });
});
