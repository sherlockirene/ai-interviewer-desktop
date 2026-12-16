// Unit tests for the preload AI API provider validation behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { discoverOllamaModelCapabilities } from 'lib/ai/providers/ollama/ollamaModelCapabilities';
import {
  discoverProviderModelCapabilities,
  type ProviderModelListStrategy,
  listProviderModels,
  PROVIDER_MODEL_LIST_TIMEOUT_MS,
} from '../aiValidation';
import { createAiAPI } from './aiApiTestHarness';
import { createEgressAwareFetch } from './aiAPI.fixtures';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const mockSettings = (state: Record<string, unknown>) => {
  invokeMock.mockResolvedValueOnce(JSON.stringify({ state, version: 1 }));
};

/** 中文：从分页测试响应中读取模型 ID，模拟 Provider 的协议解析器。 */
const resolveTestModelIds = (payload: unknown): string[] => {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const output = (payload as { output?: { models?: unknown[] } }).output;
  return Array.isArray(output?.models)
    ? output.models.flatMap(item =>
        item &&
        typeof item === 'object' &&
        'model' in item &&
        typeof item.model === 'string'
          ? [item.model]
          : []
      )
    : [];
};

/** 中文：分页测试共用的策略，固定读取 output.total 与 output.page_size。 */
const paginatedTestStrategy: ProviderModelListStrategy = {
  endpointPath: '/models',
  mapError: () => ({ code: 'retryable' }),
  resolveHeaders: () => undefined,
  resolveModels: resolveTestModelIds,
  pagination: {
    pageParam: 'page_no',
    pageSizeParam: 'page_size',
    pageSize: 2,
    totalPath: 'output.total',
    pageSizePath: 'output.page_size',
  },
  requireApiKey: true,
};

/** 中文：按页构造模拟响应并执行同一条真实分页读取逻辑。 */
const listTestPaginatedCatalog = async (
  /** 中文：根据请求页码返回对应的 Provider 原始目录响应。 */
  responseForPage: (pageNo: number) => unknown
) => {
  const fetchMock = vi.fn(async (input: unknown) => {
    const pageNo = Number(new URL(String(input)).searchParams.get('page_no'));
    return new Response(JSON.stringify(responseForPage(pageNo)), {
      status: 200,
    });
  });
  vi.stubGlobal('fetch', fetchMock);

  const result = await listProviderModels({
    config: {
      apiKey: 'test-key',
      baseUrl: 'https://provider.example/v1',
      model: '',
    },
    strategy: paginatedTestStrategy,
  });
  return { fetchMock, result };
};

describe('createAiAPI - Provider Validation', () => {
  it('并发模型目录与单模型检查共用 Ollama tags 请求，单方取消不影响另一方', async () => {
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const strategy: ProviderModelListStrategy = { endpointPath: '/api/tags', modelResolver: 'ollama', requireApiKey: false, resolveHeaders: () => undefined, resolveModels: () => ['m'], mapError: () => ({ code: 'retryable' }) };
    const config = { apiKey: '', baseUrl: 'http://localhost:11434', model: 'm' };
    const controller = new AbortController();
    const first = listProviderModels({ config, strategy, signal: controller.signal });
    const second = listProviderModels({ config: { ...config, model: 'other' }, strategy });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    controller.abort();
    finish(new Response(JSON.stringify({ models: [{ name: 'm' }] })));
    const [, other] = await Promise.all([first, second]);
    expect(other.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('不同凭据的 Ollama 目录请求不会合并', async () => {
    const pending: ((response: Response) => void)[] = [];
    const fetchMock = vi.fn(() => new Promise<Response>(resolve => { pending.push(resolve); }));
    vi.stubGlobal('fetch', fetchMock);
    const strategy: ProviderModelListStrategy = { endpointPath: '/api/tags', modelResolver: 'ollama', requireApiKey: false, resolveHeaders: config => ({ Authorization: `Bearer ${config.apiKey}` }), resolveModels: () => ['m'], mapError: () => ({ code: 'retryable' }) };
    const config = { apiKey: 'one', baseUrl: 'http://localhost:11434', model: 'm' };
    const first = listProviderModels({ config, strategy });
    const second = listProviderModels({ config: { ...config, apiKey: 'two' }, strategy });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    for (const finish of pending) finish(new Response('{}'));
    expect((await Promise.all([first, second])).every(result => result.ok)).toBe(true);
  });
  it('云端目录未声明能力字段时保存空模型快照而不是未发现', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'unknown-model' }] }))));
    const result = await listProviderModels({
      config: { apiKey: 'fixture', baseUrl: 'https://example.com', model: '' },
      strategy: { ...paginatedTestStrategy, pagination: undefined, modelResolver: 'openai',
        resolveModels: () => ['unknown-model'] },
    });
    expect(result.modelCapabilities).toEqual({ 'unknown-model': {} });
  });
  it('分页目录能力随每页合并而不增加请求', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const page = Number(new URL(String(input)).searchParams.get('page_no'));
      return new Response(JSON.stringify({ output: { total: 2, page_size: 1,
        models: [{ model: `model-${page}`, capabilities: ['TG'],
          model_info: { context_window: page * 10000, max_output_tokens: page * 1000 } }],
      } }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await listProviderModels({ config: { apiKey: 'test', baseUrl: 'https://example.com', model: '' },
      strategy: { ...paginatedTestStrategy, modelResolver: 'dashscope', modelCatalogResolver: 'dashscope',
        pagination: { ...paginatedTestStrategy.pagination!, pageSize: 1 } } });
    expect(result.modelCapabilities).toEqual({
      'model-1': { contextWindowTokens: 10000, maxOutputTokens: 1000 },
      'model-2': { contextWindowTokens: 20000, maxOutputTokens: 2000 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it.each(['list', 'validate', 'model'] as const)(
    '%s 沿实际 DeepSeek 注册入口交付列表能力且只请求一次', async operation => {
      invokeMock = vi.fn();
      mockSettings({});
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: [{
        id: 'deepseek-flash', context_window: 1048576, max_output_tokens: 393216,
      }] }), { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      const api = createAiAPI();
      const config = { providerConfigs: { deepseek: {
        apiKey: 'test-key', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash',
      } } };
      const result = operation === 'list' ? await api.listProviderModels('deepseek', config)
        : operation === 'validate' ? await api.validateProvider('deepseek', config)
        : await api.validateProviderModel('deepseek', config);
      expect(result.modelCapabilities).toEqual({ 'deepseek-flash': {
        contextWindowTokens: 1048576, maxOutputTokens: 393216,
      } });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  );
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('validates OpenAI with an explicitly supplied BYOK credential', async () => {
    invokeMock = vi.fn();
    mockSettings({});
    const fetchMock = createEgressAwareFetch(
      async () =>
        new Response(
          JSON.stringify({ data: [{ id: 'gpt-4o-mini' }] }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.validateProvider('openai', {
      providerConfigs: {
        openai: {
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
        },
      },
    });

    expect(result.ok).toBe(true);
    expect(result.models).toEqual(['gpt-4o-mini']);
    expect(invokeMock).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.getItem,
      'settings.v1'
    );
  });

  it('阿里云验证使用 DashScope 原生模型目录接口并解析原生响应', async () => {
    invokeMock = vi.fn();
    mockSettings({});
    const fetchMock = vi.fn(
      async (_url: unknown) =>
        new Response(
          JSON.stringify({
            output: {
              total: 1,
              page_no: 1,
              page_size: 200,
              models: [{ model: 'qwen-plus', capabilities: ['TG'] }],
            },
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.validateProvider('aliyun', {
      providerConfigs: {
        aliyun: {
          apiKey: 'aliyun-key',
          /** 中文：输入旧版兼容地址，验证链路应归一到 DashScope Native。 */
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        },
      },
    });

    expect(result).toMatchObject({ ok: true, models: ['qwen-plus'] });
    const modelListUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(modelListUrl.origin + modelListUrl.pathname).toBe(
      'https://dashscope.aliyuncs.com/api/v1/models'
    );
    expect(modelListUrl.searchParams.get('page_no')).toBe('1');
    expect(modelListUrl.searchParams.get('page_size')).toBe('200');
  });

  it('fails OpenAI validation when the API key is missing', async () => {
    invokeMock = vi.fn();
    mockSettings({ openAiApiKey: '' });

    const api = createAiAPI();
    const result = await api.validateProvider('openai');

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('provider_not_configured');
  });

  it('validates Claude when config override provides key and base url', async () => {
    invokeMock = vi.fn();
    mockSettings({
      claudeModel: 'claude-3-5-sonnet-20240620',
    });
    const fetchMock = vi.fn(
      async (_url: unknown) =>
        new Response(
          JSON.stringify({ data: [{ id: 'claude-3-5-sonnet-20240620' }] }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.validateProvider('claude', {
      providerConfigs: {
        claude: {
          apiKey: 'claude-key',
          baseUrl: 'https://claude.example/v1',
        },
      },
    });

    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://claude.example/v1/models');
  });

  it('validates Ollama when the base URL responds', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ models: [{ name: 'llama3' }] }), {
          status: 200,
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.validateProvider('ollama');

    expect(result.ok).toBe(true);
  });

  it('fails Ollama validation when the base URL is missing', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: '',
    });
    const api = createAiAPI();
    const result = await api.validateProvider('ollama');

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('provider_not_configured');
  });

  it('lists Ollama models from the tags endpoint', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ models: [{ name: 'llama3' }, { name: 'mistral' }] }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.listProviderModels('ollama');

    expect(result.ok).toBe(true);
    expect(result.models).toEqual(['llama3', 'mistral']);
  });

  it('discovers Ollama model capabilities only when validating the selected model', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: [{ name: 'gemma3:4b' }] }),
          { status: 200 }
        );
      }
      expect(url).toBe('http://localhost:11434/api/show');
      expect(init?.method).toBe('POST');
      expect(JSON.parse(String(init?.body))).toEqual({ model: 'gemma3:4b' });
      return new Response(
        JSON.stringify({
          capabilities: ['completion', 'vision', 'thinking'],
          model_info: {
            'general.architecture': 'gemma3',
            'gemma3.context_length': 131072,
          },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createAiAPI().validateProviderModel('ollama', {
      providerConfigs: { ollama: { model: 'gemma3:4b' } },
    });

    expect(result.modelCapabilities).toEqual({
      'gemma3:4b': {
        inputModalities: ['text', 'image'],
        contextWindowTokens: 131072,
        structuredOutput: 'json_schema',
        runtimeContextWindowConfigurable: true,
        reasoning: {
          available: true,
          supported: true,
          control: 'toggle',
        },
      },
    });
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'http://localhost:11434/api/tags',
      'http://localhost:11434/api/show',
    ]);
  });

  it('keeps reasoning unknown when selected Ollama model show omits capabilities', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: [{ name: 'legacy-model' }] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          model_info: {
            'general.architecture': 'llama',
            'llama.context_length': 8192,
          },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createAiAPI().validateProviderModel('ollama', {
      providerConfigs: { ollama: { model: 'legacy-model' } },
    });

    expect(result.modelCapabilities).toEqual({
      'legacy-model': {
        contextWindowTokens: 8192,
        structuredOutput: 'json_schema',
        runtimeContextWindowConfigurable: true,
      },
    });
  });

  it('keeps reasoning unknown when selected Ollama model show returns malformed capabilities', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: [{ name: 'legacy-model' }] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ capabilities: [{ name: 'thinking' }] }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createAiAPI().validateProviderModel('ollama', {
      providerConfigs: { ollama: { model: 'legacy-model' } },
    });

    expect(result.modelCapabilities).toEqual({
      'legacy-model': {
        structuredOutput: 'json_schema',
        runtimeContextWindowConfigurable: true,
      },
    });
  });

  it('returns the Ollama model list without probing model capabilities', async () => {
    invokeMock = vi.fn();
    mockSettings({ ollamaBaseUrl: 'http://localhost:11434' });
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ models: [{ name: 'legacy-model' }] }),
        { status: 200 }
      )
    );
    vi.stubGlobal(
      'fetch',
      fetchMock
    );

    const result = await createAiAPI().listProviderModels('ollama');

    expect(result).toMatchObject({
      ok: true,
      models: ['legacy-model'],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('bounds a hanging Ollama capability probe', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(
        async (_url: string, init?: RequestInit): Promise<Response> =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          })
      );
      vi.stubGlobal('fetch', fetchMock);

      const discovery = discoverOllamaModelCapabilities({
        config: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: '',
        },
        models: ['legacy-model'],
      });
      const settled = Promise.race([
        discovery,
        new Promise<null>(resolve => {
          setTimeout(() => resolve(null), 5100);
        }),
      ]);

      await vi.advanceTimersByTimeAsync(5100);

      expect(await settled).toEqual({});
    } finally {
      vi.useRealTimers();
    }
  });

  it('bounds a hanging provider model listing', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(async (_url: string, init?: RequestInit): Promise<Response> => {
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        })
      );

      const listing = listProviderModels({
        config: {
          apiKey: 'test-key',
          baseUrl: 'https://provider.example/v1',
          model: 'test-model',
        },
        strategy: {
          endpointPath: '/models',
          mapError: () => ({ code: 'retryable' }),
          resolveHeaders: () => undefined,
          resolveModels: () => [],
          requireApiKey: true,
        },
      });

      await vi.advanceTimersByTimeAsync(PROVIDER_MODEL_LIST_TIMEOUT_MS);

      await expect(listing).resolves.toEqual({
        ok: false,
        error: { code: 'retryable' },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects a paginated catalog when the declared total is missing', async () => {
    const { result } = await listTestPaginatedCatalog(() => ({
      output: {
        page_no: 1,
        page_size: 2,
        models: [{ model: 'model-a' }],
      },
    }));

    expect(result.ok).toBe(false);
  });

  it('rejects a paginated catalog when the provider reports an invalid page size', async () => {
    const { result } = await listTestPaginatedCatalog(() => ({
      output: {
        total: 1,
        page_no: 1,
        page_size: 0,
        models: [{ model: 'model-a' }],
      },
    }));

    expect(result.ok).toBe(false);
  });

  it('rejects a paginated catalog when fetched model count is below the declared total', async () => {
    const { fetchMock, result } = await listTestPaginatedCatalog(pageNo => ({
      output: {
        total: 3,
        page_no: pageNo,
        page_size: 2,
        models: [{ model: pageNo === 1 ? 'model-a' : 'model-b' }],
      },
    }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(false);
  });

  it('rejects a paginated catalog when pages repeat models and unique count is incomplete', async () => {
    const { result } = await listTestPaginatedCatalog(pageNo => ({
      output: {
        total: 3,
        page_no: pageNo,
        page_size: 2,
        models:
          pageNo === 1
            ? [{ model: 'model-a' }, { model: 'model-b' }]
            : [{ model: 'model-a' }],
      },
    }));

    expect(result.ok).toBe(false);
  });

  it('dispatches provider adapter model capability discovery', async () => {
    const discover = vi.fn(async (input: { models: string[] }) => ({
      [input.models[0] ?? '']: {
        reasoning: { supported: true, defaultEnabled: true },
      },
    }));

    const result = await discoverProviderModelCapabilities({
      strategy: 'provider_adapter',
      config: {
        apiKey: 'test-key',
        baseUrl: 'https://provider.example/v1',
        model: 'test-model',
      },
      models: ['test-model'],
      capabilityDiscoveryAdapter: discover,
    });

    expect(discover).toHaveBeenCalledWith(
      expect.objectContaining({
        models: ['test-model'],
        config: expect.objectContaining({ model: 'test-model' }),
      })
    );
    expect(result).toEqual({
      'test-model': {
        reasoning: { supported: true, defaultEnabled: true },
      },
    });
  });

  it('rejects provider capability discovery when its adapter is missing', async () => {
    await expect(
      discoverProviderModelCapabilities({
        strategy: 'provider_adapter',
        config: {
          apiKey: 'test-key',
          baseUrl: 'https://provider.example/v1',
          model: 'test-model',
        },
        models: ['test-model'],
      })
    ).rejects.toThrow('missing_model_capability_adapter');
  });

  it('fails provider model listing when provider has no runtime adapter', async () => {
    invokeMock = vi.fn();
    mockSettings({});

    const api = createAiAPI();
    const result = await api.listProviderModels('claude');

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('provider_not_configured');
  });

  it('validates Ollama model selection against available tags', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ models: [{ name: 'llama3' }] }), {
          status: 200,
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.validateProviderModel('ollama', {
      providerConfigs: {
        ollama: { model: 'mistral' },
      },
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('provider_not_configured');
  });

  it('returns discovered capabilities when validating one Ollama model', async () => {
    invokeMock = vi.fn();
    mockSettings({
      ollamaBaseUrl: 'http://localhost:11434',
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: [{ name: 'llama3' }] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          capabilities: ['completion', 'thinking'],
          model_info: { 'llama.context_length': 8192 },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createAiAPI().validateProviderModel('ollama', {
      providerConfigs: {
        ollama: { model: 'llama3' },
      },
    });

    expect(result).toMatchObject({
      ok: true,
      modelCapabilities: {
        llama3: {
          reasoning: {},
        },
      },
    });
  });

  it('fails provider model validation when provider has no runtime adapter', async () => {
    invokeMock = vi.fn();
    mockSettings({});

    const api = createAiAPI();
    const result = await api.validateProviderModel('claude');

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('provider_not_configured');
  });
});
