// Unit tests for the OpenAiChatProvider request/response handling.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OpenAiChatProvider } from '../OpenAiProvider';

const createProvider = () =>
  new OpenAiChatProvider({ apiKey: 'test-key', model: 'gpt-4o-mini' });

describe('OpenAiChatProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('返回供应商原始 JSON 文本和运行元数据', async () => {
    const responseBody = {
      id: 'chatcmpl-123',
      model: 'gpt-4o-mini',
      choices: [
        {
          message: {
            content: '{"summary":"Hello","keyPoints":["A","B"]}',
          },
        },
      ],
    };
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(responseBody), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    const result = await provider.generate({ prompt: 'Question?' });

    expect(JSON.parse(result.rawText)).toEqual({
      summary: 'Hello',
      keyPoints: ['A', 'B'],
    });
    expect(result.provider).toEqual({
      id: 'openai',
      displayName: 'OpenAI',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects a one-shot response without text content', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: 'chatcmpl-empty',
            model: 'gpt-4o-mini',
            choices: [{ message: { content: '   ' } }],
          }),
          { status: 200 }
        )
      )
    );

    await expect(
      createProvider().generate({ prompt: 'Question?' })
    ).rejects.toMatchObject({
      code: 'provider_empty_response',
      aiTaskPhase: 'provider_transport',
    });
  });

  it('throws an error with status when the API fails', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: 'nope' } }), {
        status: 401,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();

    await expect(
      provider.generate({ prompt: 'Question?' })
    ).rejects.toMatchObject({ status: 401 });
  });

  it('injects egress auth headers and query params', async () => {
    const responseBody = {
      id: 'chatcmpl-egress',
      model: 'gpt-4o-mini',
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

    const provider = createProvider();
    await provider.generate({
      prompt: 'Question?',
      egressAuth: {
        headers: { 'x-egress-ticket': 'ticket-1' },
        query: { egress: '1' },
      },
    });

    const requestUrl = String(fetchMock.mock.calls[0]?.[0]);
    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(requestUrl).toContain('egress=1');
    expect(requestInit?.headers).toMatchObject({
      'x-egress-ticket': 'ticket-1',
    });
  });

  it('does not inject empty Authorization when apiKey is empty', async () => {
    const responseBody = {
      id: 'chatcmpl-egress',
      model: 'gpt-4o-mini',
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

    const provider = new OpenAiChatProvider({
      apiKey: '',
      model: 'gpt-4o-mini',
    });
    await provider.generate({
      prompt: 'Question?',
      egressAuth: {
        headers: { 'x-egress-ticket': 'ticket-1' },
        query: { egress: '1' },
      },
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = requestInit?.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(headers['x-egress-ticket']).toBe('ticket-1');
  });

  it('uses normalized envelope messages as request payload', async () => {
    const responseBody = {
      id: 'chatcmpl-messages',
      model: 'gpt-4o-mini',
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

    const provider = createProvider();
    await provider.generate({
      prompt: 'Should be ignored when messages exist',
      envelope: {
        systemInstruction: 'System rule',
        userQuestion: 'User question',
        renderedPrompt: 'Ignored prompt',
        normalizedMessages: [
          { role: 'system', content: 'System rule' },
          { role: 'user', content: 'User question' },
        ],
      },
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const body = JSON.parse(String(requestInit?.body)) as {
      messages?: Array<{ role: string; content: string }>;
    };
    expect(body.messages).toEqual([
      { role: 'system', content: 'System rule' },
      { role: 'user', content: 'User question' },
    ]);
  });

  it('uses the selected model capability instead of the provider default', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  '{"summary":"Hello","keyPoints":[],"explanation":""}',
              },
            },
          ],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new OpenAiChatProvider({
      apiKey: 'test-key',
      model: 'custom-openai-model',
      modelCapabilities: {
        'custom-openai-model': {
          inputModalities: ['text'],
          structuredOutput: 'prompt_only',
        },
      },
    });

    await provider.generate({
      prompt: 'Question?',
      outputJsonSchema: {
        type: 'object',
        properties: { summary: { type: 'string' } },
      },
    });

    const request = (
      fetchMock.mock.calls as unknown as Array<[unknown, RequestInit]>
    )[0]?.[1];
    const body = JSON.parse(String(request?.body)) as {
      response_format?: unknown;
      messages?: Array<{ content: string }>;
    };
    expect(body.response_format).toBeUndefined();
    expect(JSON.stringify(body.messages)).toContain('仅返回一个 JSON 对象');
  });

  it('将流式 SSE 内容作为原始文本增量返回', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"{\\"summary\\":\\"Hello\\""}}]}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":",\\"keyPoints\\":[\\"A\\",\\"B\\"],\\"explanation\\":\\"E\\"}"}}]}\n\n'
          )
        );
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    const fetchMock = vi.fn(async () => {
      return new Response(stream, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    const onDelta = vi.fn();
    const result = await provider.generateStream?.(
      { prompt: 'Question?' },
      onDelta
    );

    expect(JSON.parse(result?.rawText ?? '')).toEqual({
      summary: 'Hello',
      keyPoints: ['A', 'B'],
      explanation: 'E',
    });
    expect(result?.provider).toEqual({ id: 'openai', displayName: 'OpenAI' });
    expect(onDelta).toHaveBeenCalled();
    const deltas = onDelta.mock.calls.map(call => call[0]);
    expect(deltas.some(delta => delta.text.includes('summary'))).toBe(true);
    expect(deltas.every(delta => !('fieldStatus' in delta))).toBe(true);
  });

  it('keeps non-reasoning behavior even if the payload includes reasoning fields', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"model":"gpt-4o-mini","choices":[{"delta":{"reasoning_content":"hidden","content":"{\\"summary\\":\\"Hello\\""}}]}\n\n'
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
    const fetchMock = vi.fn(async () => new Response(stream, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const onDelta = vi.fn();
    const result = await createProvider().generateStream?.(
      { prompt: 'Question?' },
      onDelta
    );

    expect(JSON.parse(result?.rawText ?? '')).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      explanation: 'E',
    });
    expect(onDelta.mock.calls.every(call => call[0]?.reasoning === undefined)).toBe(
      true
    );
  });
});
