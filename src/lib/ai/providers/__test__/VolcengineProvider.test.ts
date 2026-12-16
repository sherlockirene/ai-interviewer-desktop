import { afterEach, describe, expect, it, vi } from 'vitest';

import { VolcengineChatProvider } from '../VolcengineProvider';

const createProvider = () =>
  new VolcengineChatProvider({
    apiKey: 'test-key',
    model: 'doubao-pro-32k',
  });

describe('VolcengineChatProvider', () => {
  it('元数据确认支持总上限时保留合计限制字段', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: '结果' } }] })));
    vi.stubGlobal('fetch', fetchMock);
    await new VolcengineChatProvider({
      apiKey: 'test-key', model: 'verified-model',
      modelCapabilities: { 'verified-model': { generationLimit: 'total' } },
    }).generate({ prompt: '问题', resourcePolicy: { maxOutputTokens: 100, generationLimitScope: 'total' } });
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.max_completion_tokens).toBe(100);
    expect(body.max_tokens).toBeUndefined();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses prompt-only JSON fallback for non-stream requests', async () => {
    const responseBody = {
      id: 'chatcmpl-volc',
      model: 'doubao-pro-32k',
      choices: [
        {
          message: {
            content: '{"summary":"Hello","keyPoints":["A"],"explanation":"E"}',
          },
        },
      ],
    };
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify(responseBody), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await createProvider().generate({
      prompt: 'Question?',
      outputJsonSchema: { type: 'object', properties: { summary: { type: 'string' } } },
    });

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const body = JSON.parse(String(request?.body)) as {
      response_format?: { type: string };
      messages?: Array<{ role: string; content: string }>;
      stream?: boolean;
    };
    expect(body.stream).toBe(false);
    expect(body.response_format).toBeUndefined();
    expect(body.messages?.[0]).toMatchObject({
      role: 'system',
      content: expect.stringContaining('仅返回一个 JSON 对象'),
    });
    expect(JSON.parse(result.rawText)).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      explanation: 'E',
    });
    expect(result.provider).toEqual({ id: 'volcengine', displayName: 'Volcengine' });
  });

  it('parses streamed sse chunks into a structured answer', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"model":"doubao-pro-32k","choices":[{"delta":{"content":"{\\"summary\\":\\"Hello\\""}}]}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":",\\"keyPoints\\":[\\"A\\"],\\"explanation\\":\\"E\\"}"}}]}\n\n'
          )
        );
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const result = await createProvider().generateStream?.(
      { prompt: 'Question?' },
      vi.fn()
    );

    expect(JSON.parse(result?.rawText ?? '')).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      explanation: 'E',
    });
    expect(result?.provider).toEqual({ id: 'volcengine', displayName: 'Volcengine' });
  });

  it('parses stream fallback completion payload', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            '{"model":"doubao-pro-32k","choices":[{"message":{"content":"{\\"summary\\":\\"Hello\\",\\"keyPoints\\":[\\"A\\"],\\"explanation\\":\\"E\\"}"}}]}'
          )
        );
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const result = await createProvider().generateStream?.(
      { prompt: 'Question?' },
      vi.fn()
    );

    expect(JSON.parse(result?.rawText ?? '')).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      explanation: 'E',
    });
    expect(result?.provider).toEqual({ id: 'volcengine', displayName: 'Volcengine' });
  });
});
