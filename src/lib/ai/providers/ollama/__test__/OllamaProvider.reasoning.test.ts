import { afterEach, describe, expect, it, vi } from 'vitest';
import { OllamaAiProvider } from '../OllamaProvider';

describe('OllamaAiProvider reasoning request mapping', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('passes generic disabled reasoning as think=false for qwen3', async () => {
    const fetchMock = vi.fn<
      (_url: string | URL | Request, _init?: RequestInit) => Promise<Response>
    >(
      async () =>
        new Response(
          JSON.stringify({
            model: 'qwen3',
            message: {
              role: 'assistant',
              content:
                '{"summary":"ok","keyPoints":[],"explanation":"done"}',
            },
            done: true,
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'qwen3',
      modelCapabilities: {
        qwen3: { reasoning: { supported: true, control: 'toggle' } },
      },
    });

    await provider.generate({
      prompt: 'Hello',
      reasoning: { enabled: false },
    });

    const request = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.body)) as {
      think?: unknown;
    };
    expect(body.think).toBe(false);
  });

  it('passes generic enabled reasoning as think=medium for gpt-oss', async () => {
    const fetchMock = vi.fn<
      (_url: string | URL | Request, _init?: RequestInit) => Promise<Response>
    >(
      async () =>
        new Response(
          JSON.stringify({
            model: 'gpt-oss:20b',
            message: {
              role: 'assistant',
              content:
                '{"summary":"ok","keyPoints":[],"explanation":"done"}',
            },
            done: true,
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'gpt-oss:20b',
      modelCapabilities: {
        'gpt-oss:20b': {
          reasoning: {
            supported: true,
            control: 'toggle',
            efforts: ['low', 'medium', 'high'],
            defaultEffort: 'medium',
          },
        },
      },
    });

    await provider.generate({
      prompt: 'Hello',
      reasoning: { enabled: true },
    });

    const request = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.body)) as {
      think?: unknown;
    };
    expect(body.think).toBe('medium');
  });

  it('把通用 reasoning.effort 翻译为 Ollama 的 think 强度', async () => {
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          model: 'gpt-oss:20b',
          message: { role: 'assistant', content: '{"ok":true}' },
          done: true,
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'gpt-oss:20b',
      modelCapabilities: {
        'gpt-oss:20b': {
          reasoning: {
            supported: true,
            control: 'toggle',
            efforts: ['low', 'medium', 'high'],
            defaultEffort: 'medium',
          },
        },
      },
    });

    await provider.generate({
      prompt: 'Hello',
      reasoning: { enabled: true, effort: 'high' },
    });

    const request = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.body)) as { think?: unknown };
    expect(body.think).toBe('high');
  });

  it('把已确认支持的通用采样参数放入 Ollama options', async () => {
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          model: 'qwen3:8b',
          message: { role: 'assistant', content: '{"ok":true}' },
          done: true,
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'qwen3:8b',
      modelCapabilities: {
        'qwen3:8b': {
          inputModalities: ['text'],
          generation: {
            temperature: { supported: true },
            topP: { supported: true },
            stop: { supported: true },
          },
        },
      },
    });

    await provider.generate({
      prompt: 'Hello',
      sampling: { temperature: 0.7, topP: 0.85, stop: ['<END>'] },
    });

    const request = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.body)) as {
      options?: Record<string, unknown>;
    };
    expect(body.options).toMatchObject({
      temperature: 0.7,
      top_p: 0.85,
      stop: ['<END>'],
    });
  });

  it('records safe completion diagnostics for raw-result streams', async () => {
    const streamBody = [
      JSON.stringify({
        model: 'gemma3:4b',
        message: { role: 'assistant', content: '{"overallSummary":"结果"}' },
        done: false,
      }),
      JSON.stringify({
        model: 'gemma3:4b',
        message: { role: 'assistant', content: '' },
        done: true,
        done_reason: 'length',
        prompt_eval_count: 1500,
        eval_count: 1024,
      }),
    ].join('\n');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(streamBody, { status: 200 }))
    );
    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'gemma3:4b',
    });

    const result = await provider.generateStream(
      { prompt: '只输出 JSON' },
      () => undefined
    );

    expect(result._streamDebug).toEqual(
      expect.objectContaining({
        providerId: 'ollama',
        model: 'gemma3:4b',
        endpoint: 'http://localhost:11434/api/chat',
        structuredOutputMode: 'json_object',
      })
    );
    expect(result.completion).toEqual({
      state: 'truncated',
      finishReason: 'length',
    });
  });
});
