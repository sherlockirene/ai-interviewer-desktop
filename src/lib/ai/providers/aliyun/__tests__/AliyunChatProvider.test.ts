import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AiProviderRequest } from '../../../types';
import { AliyunChatProvider } from '../AliyunChatProvider';

const nativeResponse = (content: unknown, extra: Record<string, unknown> = {}) => ({
  output: {
    choices: [
      {
        message: { content, role: 'assistant' },
        finish_reason: 'stop',
      },
    ],
  },
  request_id: 'req-aliyun',
  ...extra,
});

describe('AliyunChatProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('使用 DashScope Native 文本协议并返回原始任务文本', async () => {
    const rawText = '{"title":"计划","stages":[]}';
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify(nativeResponse(rawText)), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new AliyunChatProvider({
      apiKey: 'test-key',
      model: 'qwen-flash',
    });
    const result = await provider.generate({ prompt: '生成计划' });

    expect(result.rawText).toBe(rawText);
    expect(result.provider).toEqual({
      id: 'aliyun',
      displayName: '阿里云 DashScope',
    });
    expect(result.providerRequestId).toBe('req-aliyun');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation'
    );
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const body = JSON.parse(String(request?.body)) as Record<string, unknown>;
    const parameters = body.parameters as Record<string, unknown>;
    expect(body.input).toBeDefined();
    expect(parameters.enable_thinking).toBe(false);
    expect(parameters.result_format).toBe('message');
    expect(body.stream).toBeUndefined();
  });

  it('把通用 reasoning 参数映射为 DashScope thinking 参数', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify(nativeResponse('{"ok":true}')), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new AliyunChatProvider({
      apiKey: 'test-key',
      model: 'qwen3.6-flash',
    });
    await provider.generate({
      prompt: '生成结果',
      reasoning: { enabled: false },
    });

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const body = JSON.parse(String(request?.body)) as {
      parameters: Record<string, unknown>;
    };
    expect(body.parameters.enable_thinking).toBe(false);
    expect(body.parameters.reasoning).toBeUndefined();
  });

  it('支持多模态请求并保留图像 token 用量', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response(
        JSON.stringify(
          nativeResponse('{"summary":"Image"}', {
            usage: {
              input_tokens: 100,
              output_tokens: 50,
              total_tokens: 150,
              image_tokens: 1024,
            },
          })
        ),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const request: AiProviderRequest = {
      prompt: '描述图片',
      envelope: {
        systemInstruction: '',
        userQuestion: '',
        renderedPrompt: '',
        normalizedMessages: [
          {
            role: 'user',
            content: '描述图片',
            images: ['data:image/png;base64,abc'],
          },
        ],
      },
    };
    const result = await new AliyunChatProvider({
      apiKey: 'test-key',
      model: 'qwen3.7-plus',
    }).generate(request);

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      '/services/aigc/multimodal-generation/generation'
    );
    expect(result.usage).toMatchObject({
      inputQuantity: 100,
      outputQuantity: 50,
      imageInputTokens: 1024,
    });
  });

  it('流式请求只返回原始文本增量，不执行 QA 字段解析', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"output":{"choices":[{"message":{"content":"{\\"title\\":\\"计划\\"}","reasoning_content":"思考","role":"assistant"}}]},"request_id":"req-stream"}\n\n'
          )
        );
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const onDelta = vi.fn();
    const result = await new AliyunChatProvider({
      apiKey: 'test-key',
      model: 'qwen3.7-plus',
    }).generateStream({ prompt: '生成计划' }, onDelta);

    expect(result.rawText).toContain('计划');
    expect(result.reasoning).toBe('思考');
    expect(result.providerRequestId).toBe('req-stream');
    expect(onDelta).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining('计划') })
    );
    expect(onDelta.mock.calls[0]?.[0]).not.toHaveProperty('fieldStatus');
  });
});
