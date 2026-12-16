import { describe, expect, it, vi } from 'vitest';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

import {
  createProviderValidationRegistry,
  resolveProviderValidationAdapter,
} from '../core/providerValidationRegistry';

describe('providerValidationRegistry', () => {
  it('阿里云一次未筛选目录按能力分类，避免逐域重复查询', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ output: { total: 3, page_size: 200, models: [{ model: 'qwen-plus', capabilities: ['TG'] }, { model: 'text-embedding-v4', capabilities: ['TR'] }, { model: 'qwen3-tts-flash', capabilities: ['TTS'] }] } })));
    vi.stubGlobal('fetch', fetchMock);
    const result = await resolveProviderValidationAdapter('aliyun').listModels?.({}, { providerConfigs: { aliyun: { apiKey: 'fixture', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' } } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.has('capabilities')).toBe(false);
    expect(result?.modelCatalogsByDomain).toMatchObject({ ai: ['qwen-plus'], embedding: ['text-embedding-v4'], tts: ['qwen3-tts-flash'] });
  });
  it('Ollama 不可连接时，同一轮跨文本和 Embedding 发现只请求一次 tags', async () => {
    const fetchMock = vi.fn(async (_url: string) => { throw new TypeError('connection refused'); });
    vi.stubGlobal('fetch', fetchMock);
    const result = await resolveProviderValidationAdapter('ollama').listModels?.({}, {
      providerConfigs: { ollama: { apiKey: '', baseUrl: 'http://localhost:11434', model: 'gemma3' } },
    });
    expect(result?.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:11434/api/tags');
  });
  it('将目录接口 429 标记为限流而不是笼统的连接失败', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429, headers: { 'Retry-After': '90' } })));
    const result = await resolveProviderValidationAdapter('aliyun').listModels?.({}, { modelDomain: 'tts', providerConfigs: { aliyun: { apiKey: 'fixture', baseUrl: 'https://example.test' } } });
    expect(result?.error).toMatchObject({ code: 'retryable', reason: 'rate_limited', retryAfterSeconds: 90 });
  });
  it('TTS 查询只发送 TTS 能力并返回目标域目录', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ output: { total: 1, page_size: 200, models: [{ model: 'qwen3-tts-flash', capabilities: ['TTS'] }] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('aliyun');
    const result = await adapter.listModels?.({}, { modelDomain: 'tts', providerConfigs: { aliyun: { apiKey: 'fixture', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' } } });
    expect(new URL(fetchMock.mock.calls[0]?.[0] as string).searchParams.getAll('capabilities')).toEqual(['TTS']);
    expect(result?.modelCatalogsByDomain).toEqual({ tts: ['qwen3-tts-flash'] });
  });
  it('逐域发现中其他能力无权限不阻止 TTS 凭据添加', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new URL(url).searchParams.get('capabilities') === 'TTS'
      ? new Response(JSON.stringify({ output: { total: 1, page_size: 200, models: [{ model: 'qwen3-tts-flash', capabilities: ['TTS'] }] } }))
      : new Response('{}', { status: 403 })));
    const result = await resolveProviderValidationAdapter('aliyun').validate({}, { providerConfigs: { aliyun: { apiKey: 'tts-only', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' } } });
    expect(result.ok).toBe(true);
    expect(result.modelCatalogsByDomain).toEqual({ tts: ['qwen3-tts-flash'] });
  });

  it('accepts a TTS-only DashScope credential and preserves its paginated TTS catalog', async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify({
      output: { total: 2, page_size: 1, total_pages: 2, models: new URL(url).searchParams.get('page_no') === '2'
        ? [{ model: 'qwen3-tts-flash-2025-11-27', capabilities: ['TTS'] }]
        : [{ model: 'qwen3-tts-flash', capabilities: ['TTS'] }] },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('aliyun');
    const result = await adapter.validate({}, { providerConfigs: {
      aliyun: { apiKey: 'fixture-tts-only', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' },
    } });
    expect(result.ok).toBe(true);
    expect(result.modelCatalogsByDomain?.ai).toEqual([]);
    expect(result.modelCatalogsByDomain?.tts).toEqual(['qwen3-tts-flash', 'qwen3-tts-flash-2025-11-27']);
  });

  it('validates openai using providerConfigs override', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      new Response(
        JSON.stringify({
          data: [{ id: 'gpt-4o-mini' }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('openai');
    const result = await adapter.validate(
      {
        providerConfigs: {
          openai: {
            baseUrl: 'https://legacy.openai.local/v1',
            model: 'legacy-model',
          },
        },
      },
      {
        providerConfigs: {
          openai: {
            apiKey: 'schema-key',
            baseUrl: 'https://schema.openai.local/v1',
            model: 'schema-model',
          },
        },
      }
    );
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://schema.openai.local/v1/models'
    );
  });

  it('uses normalized providerConfigs when providerConfigs override is missing', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      new Response(
        JSON.stringify({
          data: [{ id: 'gpt-4o-mini' }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('openai');
    const result = await adapter.validate(
      {
        providerConfigs: {
          openai: {
            baseUrl: 'https://normalized.openai.local/v1',
            model: 'normalized-model',
          },
        },
      },
      {
        providerConfigs: {
          openai: {
            /** 中文：验证密钥是表单本次传入，不从持久化设置快照读取。 */
            apiKey: 'transient-validation-key',
          },
        },
      }
    );
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://normalized.openai.local/v1/models'
    );
  });

  it('lists and validates ollama model through adapter contract', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      new Response(
        JSON.stringify({
          models: [{ name: 'llama3.1' }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('ollama');
    const listResult = await adapter.listModels?.(
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://legacy-ollama:11434',
          },
        },
      },
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
          },
        },
      }
    );
    const ollamaManifest = resolveBuiltinAiProviderManifest('ollama');
    expect(listResult?.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `http://schema-ollama:11434${ollamaManifest?.validationAdapter.listModels?.endpoint ?? '/models'}`
    );
    const ollamaRequestInit = (
      fetchMock.mock.calls[0] as [string, RequestInit?] | undefined
    )?.[1];
    expect(ollamaRequestInit).toMatchObject({
      method: 'GET',
      headers: undefined,
    });
    const validateModelResult = await adapter.validateModel?.(
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://legacy-ollama:11434',
          },
        },
      },
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
            model: 'llama3.1',
          },
        },
      }
    );
    expect(validateModelResult?.ok).toBe(true);
  });

  it('classifies Ollama model catalogs by the capabilities already returned from tags', async () => {
    const models = [
      { name: 'openbmb/minicpm5:latest', capabilities: ['completion'] },
      { name: 'gemma3:4b', capabilities: ['completion'] },
      { name: 'embeddinggemma:latest', capabilities: ['embedding'] },
      { name: 'gemma3:1b', capabilities: ['completion'] },
      { name: 'deepseek-r1:8b', capabilities: ['completion', 'thinking'] },
    ];
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({
            models,
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ capabilities: ['completion', 'thinking'] }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = resolveProviderValidationAdapter('ollama');
    const result = await adapter.listModels?.(
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
          },
        },
      },
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
          },
        },
      }
    );

    expect(result?.models).toEqual(models.map(model => model.name));
    expect(result?.modelCatalogsByDomain).toEqual({
      ai: [
        'openbmb/minicpm5:latest',
        'gemma3:4b',
        'gemma3:1b',
        'deepseek-r1:8b',
      ],
      embedding: ['embeddinggemma:latest'],
    });
    expect(result?.modelCapabilities).toBeUndefined();
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'http://schema-ollama:11434/api/tags',
    ]);
  });

  it('validates Ollama availability without probing every model capability', async () => {
    const models = [
      'openbmb/minicpm5:latest',
      'gemma3:4b',
      'embeddinggemma:latest',
      'gemma3:1b',
      'deepseek-r1:8b',
    ];
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: models.map(name => ({ name })) }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ capabilities: ['completion', 'thinking'] }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = resolveProviderValidationAdapter('ollama');
    const result = await adapter.validate(
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
          },
        },
      },
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
          },
        },
      }
    );

    expect(result.models).toEqual(models);
    expect(result.modelCapabilities).toBeUndefined();
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'http://schema-ollama:11434/api/tags',
    ]);
  });

  it('discovers capabilities only for the Ollama model selected by the user', async () => {
    const selectedModel = 'openbmb/minicpm5:latest';
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: [{ name: selectedModel }] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ capabilities: ['completion', 'thinking'] }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = resolveProviderValidationAdapter('ollama');
    const result = await adapter.validateModel?.(
      { providerConfigs: {} },
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://schema-ollama:11434',
            model: selectedModel,
          },
        },
      }
    );

    // 中文：Ollama thinking 能力被映射为可切换的思考控制。
    expect(result?.modelCapabilities?.[selectedModel]?.reasoning).toEqual({
      available: true,
      supported: true,
      control: 'toggle',
    });
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'http://schema-ollama:11434/api/tags',
      'http://schema-ollama:11434/api/show',
    ]);
    expect(
      JSON.parse(
        String(
          (fetchMock.mock.calls[1] as [string, RequestInit?])[1]?.body
        )
      )
    ).toEqual({ model: selectedModel });
  });

  it('validates claude using provider configs override', async () => {
    const fetchMock = vi.fn(async (_url: unknown) =>
      new Response(
        JSON.stringify({
          data: [{ id: 'claude-3-5-sonnet-20240620' }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('claude');
    const result = await adapter.validate(
      {
        providerConfigs: {
          claude: {
            model: 'legacy-model',
          },
        },
      },
      {
        providerConfigs: {
          claude: {
            apiKey: 'claude-key',
            baseUrl: 'https://claude.example/v1',
            model: 'claude-3-5-sonnet-20240620',
          },
        },
      }
    );
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://claude.example/v1/models');
    const claudeRequestInit = (
      fetchMock.mock.calls[0] as [unknown, RequestInit?] | undefined
    )?.[1];
    expect(claudeRequestInit).toMatchObject({
      method: 'GET',
      headers: {
        'x-api-key': 'claude-key',
        'anthropic-version': '2023-06-01',
      },
    });
  });

  it('uses the native DashScope model catalog endpoint and response shape', async () => {
    const fetchMock = vi.fn(async (_url: unknown) =>
      new Response(
        JSON.stringify({
          request_id: 'dashscope-request',
          output: {
            total: 1,
            page_no: 1,
            page_size: 20,
            models: [{ model: 'qwen-plus', capabilities: ['TG'] }],
          },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const adapter = resolveProviderValidationAdapter('aliyun');
    const result = await adapter.listModels?.(
      {},
      {
        providerConfigs: {
          aliyun: {
            apiKey: 'aliyun-key',
            baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
          },
        },
      }
    );

    expect(result).toEqual({
      ok: true,
      models: ['qwen-plus'],
      modelCatalogsByDomain: { ai: ['qwen-plus'], embedding: [], tts: [] },
      modelCapabilities: { 'qwen-plus': {} },
    });
    const firstPageUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(firstPageUrl.origin + firstPageUrl.pathname).toBe(
      'https://dashscope.aliyuncs.com/api/v1/models'
    );
    expect(firstPageUrl.searchParams.get('page_no')).toBe('1');
    expect(firstPageUrl.searchParams.get('page_size')).toBe('200');
    expect(firstPageUrl.searchParams.getAll('capabilities')).toEqual([]);
    const aliyunRequestInit = (
      fetchMock.mock.calls[0] as [unknown, RequestInit?] | undefined
    )?.[1];
    expect(aliyunRequestInit).toMatchObject({
      method: 'GET',
      headers: {
        Authorization: 'Bearer aliyun-key',
      },
    });
  });

  it('loads every DashScope model page before classifying the embedding catalog', async () => {
    const requestedUrls: URL[] = [];
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = new URL(String(input));
      requestedUrls.push(url);
      const pageNo = Number(url.searchParams.get('page_no') ?? '1');
      const pageSize = Number(url.searchParams.get('page_size') ?? '20');
      const models =
        pageNo === 1
          ? Array.from({ length: pageSize }, (_, index) => ({
              model: `qwen-model-${index + 1}`,
              capabilities: ['TG'],
            }))
          : [{ model: 'text-embedding-v4', capabilities: ['TR'] }];

      return new Response(
        JSON.stringify({
          output: {
            total: pageSize + 1,
            page_no: pageNo,
            page_size: pageSize,
            models,
          },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = resolveProviderValidationAdapter('aliyun');
    const result = await adapter.listModels?.(
      {},
      {
        modelDomain: 'embedding',
        providerConfigs: {
          aliyun: {
            apiKey: 'aliyun-key',
            baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
          },
        },
      }
    );

    expect(result?.ok).toBe(true);
    expect(result?.modelCatalogsByDomain?.embedding).toEqual([
      'text-embedding-v4',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      requestedUrls.map(url => [
        url.searchParams.get('page_no'),
        url.searchParams.get('page_size'),
        url.searchParams.getAll('capabilities'),
      ])
    ).toEqual([
      ['1', '200', ['TR', 'ME']],
      ['2', '200', ['TR', 'ME']],
    ]);
  });

  it('supports plugging a minimal validation adapter through registry factory', async () => {
    const registry = createProviderValidationRegistry([
      {
        providerId: 'mock-runtime',
        adapter: {
          validate: async () => ({ ok: true }),
          listModels: async () => ({ ok: true, models: ['mock-model'] }),
        },
      },
    ]);
    const result = await registry['mock-runtime'].listModels?.({
      providerConfigs: {},
    });
    expect(result).toEqual({ ok: true, models: ['mock-model'] });
  });

  it('rejects duplicate validation registry entries', () => {
    expect(() =>
      createProviderValidationRegistry([
        {
          providerId: 'mock-runtime',
          adapter: {
            validate: async () => ({ ok: true }),
          },
        },
        {
          providerId: 'mock-runtime',
          adapter: {
            validate: async () => ({ ok: true }),
          },
        },
      ])
    ).toThrowError('duplicate_provider_validation_registry:mock-runtime');
  });
});
