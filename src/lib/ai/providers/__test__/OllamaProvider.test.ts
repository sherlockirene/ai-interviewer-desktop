// Unit tests for the OllamaAiProvider request/response handling.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OllamaAiProvider } from '../ollama/OllamaProvider';

const createProvider = (apiKey?: string) =>
  new OllamaAiProvider({
    baseUrl: 'http://localhost:11434',
    model: 'llama3',
    apiKey,
  });

describe('OllamaAiProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('返回 Ollama 原始 JSON 文本和 Provider 元数据', async () => {
    const responseBody = {
      model: 'llama3',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A","B"]}',
      },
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
    expect(result.provider).toEqual({ id: 'ollama', displayName: 'Ollama' });
    expect(result.completion).toEqual({ state: 'completed' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('返回 Ollama 一次性响应的请求 ID', async () => {
    // 中文注释：Ollama 一次性响应中的供应商请求标识，用于请求审计和计量关联。
    const responseBody = {
      model: 'llama3',
      request_id: 'ollama-request-1',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello"}',
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(responseBody), { status: 200 }))
    );

    const result = await createProvider().generate({ prompt: 'Question?' });

    expect(result.providerRequestId).toBe('ollama-request-1');
  });

  it('返回 Ollama 一次性响应的 token 用量', async () => {
    // 中文注释：Ollama 返回的输入和输出 token 计数，不能在 Provider 边界丢失。
    const responseBody = {
      model: 'llama3',
      prompt_eval_count: 11,
      eval_count: 7,
      message: {
        role: 'assistant',
        content: '{"summary":"Hello"}',
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(responseBody), { status: 200 }))
    );

    const result = await createProvider().generate({ prompt: 'Question?' });

    expect(result.usage).toEqual({
      unit: 'token',
      quantity: 18,
      inputQuantity: 11,
      outputQuantity: 7,
    });
  });

  it('记录实际采用的 JSON Schema 输出模式', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            model: 'llama3',
            message: {
              role: 'assistant',
              content: '{"summary":"Hello"}',
            },
          }),
          { status: 200 }
        )
      )
    );

    const result = await createProvider().generate({
      prompt: 'Question?',
      outputJsonSchema: {
        type: 'object',
        properties: { summary: { type: 'string' } },
      },
    });

    expect(result._streamDebug).toMatchObject({
      structuredOutputMode: 'json_schema',
    });
  });

  it('rejects a one-shot response without text content', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            model: 'llama3',
            message: { role: 'assistant', content: '' },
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

  it('returns raw task JSON without applying answer parsing', async () => {
    const rawTaskResult = JSON.stringify({
      title: '岗位复盘计划',
      stages: [],
    });
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: 'llama3',
          message: { role: 'assistant', content: rawTaskResult },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await createProvider().generate({ prompt: '生成计划' });

    expect(result.rawText).toBe(rawTaskResult);
    expect(result).not.toHaveProperty('answer');
  });

  it('extracts reasoning_content from response', async () => {
    const responseBody = {
      model: 'llama3',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A","B"]}',
      },
      reasoning_content: 'First, I need to analyze the question...',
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
    expect(result.reasoning).toBe('First, I need to analyze the question...');
    expect(result.provider).toEqual({ id: 'ollama', displayName: 'Ollama' });
  });

  it('保留任务文本中的 reasoning，不把它当作供应商推理字段', async () => {
    const responseBody = {
      model: 'llama3',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A"],"reasoning":"Let me think..."}',
      },
    };
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(responseBody), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    const result = await provider.generate({ prompt: 'Question?' });

    expect(JSON.parse(result.rawText)).toEqual({
      summary: 'Hello',
      keyPoints: ['A'],
      reasoning: 'Let me think...',
    });
    expect(result.reasoning).toBeUndefined();
    expect(result.provider).toEqual({ id: 'ollama', displayName: 'Ollama' });
  });

  it('extracts reasoning from message.reasoning_content (DeepSeek R1 via Ollama)', async () => {
    const responseBody = {
      model: 'deepseek-r1:8b',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A","B"]}',
        reasoning_content: 'DeepSeek thinking process here...',
      },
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
    expect(result.reasoning).toBe('DeepSeek thinking process here...');
    expect(result.provider).toEqual({ id: 'ollama', displayName: 'Ollama' });
  });

  it('prefers message.reasoning_content over payload.reasoning_content', async () => {
    const responseBody = {
      model: 'deepseek-r1:8b',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A","B"]}',
        reasoning_content: 'message reasoning',
      },
      reasoning_content: 'payload reasoning',
    };
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(responseBody), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    const result = await provider.generate({ prompt: 'Question?' });

    expect(result.reasoning).toBe('message reasoning');
  });

  it('throws an error with status when the API fails', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: 'nope' }), {
        status: 500,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();

    await expect(
      provider.generate({ prompt: 'Question?' })
    ).rejects.toMatchObject({ status: 500 });
  });

  it('HTTP 失败时保留实际结构化输出模式', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: 'nope' }), { status: 500 })
      )
    );

    await expect(
      createProvider().generate({
        prompt: 'Question?',
        outputJsonSchema: {
          type: 'object',
          properties: { summary: { type: 'string' } },
        },
      })
    ).rejects.toMatchObject({
      status: 500,
      streamDebug: expect.objectContaining({
        structuredOutputMode: 'json_schema',
      }),
    });
  });

  it('sends authorization header when api key is set', async () => {
    const responseBody = {
      model: 'llama3',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A","B"]}',
      },
    };
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify(responseBody), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider('ollama-key');
    await provider.generate({ prompt: 'Question?' });

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(request?.headers).toMatchObject({
      Authorization: 'Bearer ollama-key',
    });
  });

  it('injects egress auth headers and query params', async () => {
    const responseBody = {
      model: 'llama3',
      message: {
        role: 'assistant',
        content: '{"summary":"Hello","keyPoints":["A","B"],"explanation":"E"}',
      },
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
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(requestUrl).toContain('egress=1');
    expect(request?.headers).toMatchObject({
      'x-egress-ticket': 'ticket-1',
    });
  });

  it('将 NDJSON 流转换为原始文本增量', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","message":{"role":"assistant","content":"{\\"summary\\":\\"Hello\\""},"done":false}\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","message":{"role":"assistant","content":",\\"keyPoints\\":[\\"A\\",\\"B\\"],\\"explanation\\":\\"E\\"}"},"done":false}\n'
          )
        );
        controller.enqueue(
          encoder.encode('{"model":"llama3","message":{"role":"assistant","content":""},"done":true}\n')
        );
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
    expect(result?.provider).toEqual({ id: 'ollama', displayName: 'Ollama' });
    expect(onDelta).toHaveBeenCalled();
    const deltas = onDelta.mock.calls.map(call => call[0]);
    expect(deltas.some(delta => delta.text.includes('summary'))).toBe(true);
    expect(deltas.every(delta => !('fieldStatus' in delta))).toBe(true);
  });

  it('返回 Ollama 流式响应的请求 ID和 token 用量', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","request_id":"ollama-stream-1","message":{"role":"assistant","content":"{\\"summary\\":\\"Hello\\"}"},"done":false}\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","request_id":"ollama-stream-1","prompt_eval_count":13,"eval_count":5,"done_reason":"stop","message":{"role":"assistant","content":""},"done":true}\n'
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

    expect(result?.providerRequestId).toBe('ollama-stream-1');
    expect(result?.usage).toEqual({
      unit: 'token',
      quantity: 18,
      inputQuantity: 13,
      outputQuantity: 5,
    });
    expect(result?.completion).toEqual({
      state: 'completed',
      finishReason: 'stop',
    });
  });

  it('流式 AbortError 保留实际结构化输出模式', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","message":{"content":"{\\"summary\\":\\"partial\\""},"done":false}\n'
          )
        );
        controller.error(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    await expect(
      createProvider().generateStream?.(
        {
          prompt: 'Question?',
          outputJsonSchema: {
            type: 'object',
            properties: { summary: { type: 'string' } },
          },
        },
        vi.fn()
      )
    ).rejects.toMatchObject({
      name: 'AbortError',
      streamDebug: expect.objectContaining({
        structuredOutputMode: 'json_schema',
      }),
    });
  });

  it('streams reasoning chunks and merges reasoning into the final answer', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","reasoning_content":"思考1","message":{"role":"assistant","content":"{\\"summary\\":\\"Hello\\""},"done":false}\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            '{"model":"llama3","reasoning_content":"思考2","message":{"role":"assistant","content":",\\"keyPoints\\":[\\"A\\"],\\"explanation\\":\\"E\\"}"},"done":false}\n'
          )
        );
        controller.enqueue(
          encoder.encode('{"model":"llama3","message":{"role":"assistant","content":""},"done":true}\n')
        );
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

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
    expect(result?.reasoning).toBe('思考1思考2');
    expect(onDelta.mock.calls.some(call => call[0]?.reasoning === '思考1')).toBe(
      true
    );
  });

  it('streams thinking chunks from message without duplication (DeepSeek R1:8b)', async () => {
    // DeepSeek R1:8b puts thinking in message.thinking field
    // This test ensures we don't extract it twice from both message.thinking and payload.thinking
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            '{"model":"deepseek-r1:8b","message":{"role":"assistant","content":"","thinking":"思考1"},"done":false}\n'
          )
        );
        // Ollama returns CUMULATIVE thinking - second chunk contains "思考1思考2", not just "思考2"
        controller.enqueue(
          encoder.encode(
            '{"model":"deepseek-r1:8b","message":{"role":"assistant","content":"{\\"summary\\":\\"Hello\\"}","thinking":"思考1思考2"},"done":false}\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            '{"model":"deepseek-r1:8b","message":{"role":"assistant","content":""},"done":true}\n'
          )
        );
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const onDelta = vi.fn();
    const result = await createProvider().generateStream?.(
      { prompt: 'Question?' },
      onDelta
    );

    // Reasoning should be "思考1思考2", not "思考1思考1思考2思考2"
    expect(JSON.parse(result?.rawText ?? '')).toEqual({
      summary: 'Hello',
    });
    expect(result?.reasoning).toBe('思考1思考2');

    // Check delta calls don't contain duplicated reasoning
    const reasoningDeltas = onDelta.mock.calls
      .map(call => call[0]?.reasoning)
      .filter(r => r !== undefined);

    // First delta should only have "思考1", not "思考1思考1"
    expect(reasoningDeltas[0]).toBe('思考1');
    // Second delta should have "思考1思考2", not duplicated
    expect(reasoningDeltas[1]).toBe('思考1思考2');
  });

  it('extracts reasoning from generateStream stream', async () => {
    // 使用同步响应验证流式入口也能返回供应商 reasoning。
    const responseBody = {
      model: 'deepseek-r1:8b',
      message: {
        role: 'assistant',
        content: '{"summary":"张三","keyPoints":["技术栈"]}',
      },
      reasoning_content: '分析简历中...发现候选人使用React',
    };
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(responseBody), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'deepseek-r1:8b',
    });

    const deltas: Array<{ text: string; reasoning?: string }> = [];
    await provider.generateStream(
      { prompt: 'Extract resume' },
      delta => deltas.push(delta)
    );

    expect(deltas.some(d => d.reasoning !== undefined)).toBe(true);
    expect(deltas.some(d => d.reasoning?.includes('分析简历中'))).toBe(true);
  });
});
