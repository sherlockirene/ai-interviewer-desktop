import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAuthAPI } from '../authAPI';
import { parseProviderCatalogResponse } from '../authProviderCatalogParser';

const createTokenWithExp = (exp: number): string => {
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  return `header.${payload}.signature`;
};

const jsonResponse = (status: number, payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('createAuthAPI.getProviderCatalog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent catalog requests with one /me/providers call', async () => {
    let resolveCatalogResponse!: (value: Response) => void;
    const catalogResponse = new Promise<Response>(resolve => {
      resolveCatalogResponse = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockImplementationOnce(async () => catalogResponse);
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => 1_699_999_000_000,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    const firstCall = api.getProviderCatalog();
    const secondCall = api.getProviderCatalog();
    await Promise.resolve();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://localhost:8787/me/providers'
    );

    resolveCatalogResponse(
      jsonResponse(200, {
        sttProviders: ['tencent-asr'],
        aiProviders: ['ollama'],
        aiProviderConfigs: {
          ollama: {
            url: 'http://server-ollama:11434',
          },
        },
      })
    );

    const [firstCatalog, secondCatalog] = await Promise.all([
      firstCall,
      secondCall,
    ]);
    expect(firstCatalog).toEqual({
      sttProviders: ['tencent-asr'],
      aiProviders: ['ollama'],
      aiProviderConfigs: {
        ollama: {
          url: 'http://server-ollama:11434',
        },
      },
    });
    expect(secondCatalog).toEqual(firstCatalog);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reuses cached catalog inside ttl for same session', async () => {
    let now = 1_699_999_000_000;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockImplementation(async () =>
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['ollama'],
          aiProviderConfigs: {
            ollama: {
              url: 'http://server-ollama:11434',
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => now,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    await api.getProviderCatalog();
    now += 2_000;
    await api.getProviderCatalog();

    expect(fetchMock).toHaveBeenCalledTimes(2);

    now += 4_000;
    await api.getProviderCatalog();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('bypasses catalog cache when force is true', async () => {
    let now = 1_699_999_000_000;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockImplementation(async () =>
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['ollama'],
          aiProviderConfigs: {
            ollama: {
              url: 'http://server-ollama:11434',
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
      now: () => now,
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    await api.getProviderCatalog();
    now += 1_000;
    await api.getProviderCatalog({ force: true });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'http://localhost:8787/me/providers'
    );
  });

  it('drops invalid ai provider config urls while keeping provider ids', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['ollama'],
          aiProviderConfigs: {
            ollama: {
              url: 'not-a-url',
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const catalog = await api.getProviderCatalog();

    expect(catalog).toEqual({
      sttProviders: ['tencent-asr'],
      aiProviders: ['ollama'],
      aiProviderConfigs: {},
    });
  });

  it('normalizes custom and filters unknown ai providers via shared catalog metadata', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['custom', 'fooai', 'openai', 'openai'],
          aiProviderConfigs: {},
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const catalog = await api.getProviderCatalog();

    expect(catalog.aiProviders).toEqual(['ollama', 'openai']);
  });

  it('keeps aliyun reserve estimate config from the provider catalog', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['aliyun'],
          aiProviderConfigs: {
            aliyun: {
              url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              defaultModel: 'qwen-flash',
              allowedModels: ['qwen-flash', 'qwen3.5-flash'],
              modelCapabilities: {
                'qwen-flash': { inputModalities: ['text'] },
                'qwen3.7-plus': {
                  inputModalities: ['text', 'image'],
                  contextWindowTokens: 131072,
                  maxOutputTokens: 8192,
                  structuredOutput: 'json_schema',
                  runtimeContextWindowConfigurable: false,
                  reasoning: { supported: true, defaultEnabled: true },
                },
              },
              reserveEstimate: {
                defaultAmount: 768,
                modelAmounts: {
                  'qwen-flash': 512,
                  'qwen-max': 2048,
                },
              },
              reservePolicy: {
                defaultOutputTokens: 800,
                modelOutputTokens: {
                  'qwen-flash': 600,
                  'qwen3.5-flash': 700,
                },
              },
              dualChannelPricing: true,
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const catalog = await api.getProviderCatalog();

    expect(catalog).toMatchObject({
      aiProviders: ['aliyun'],
      aiProviderConfigs: {
        aliyun: {
          url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          defaultModel: 'qwen-flash',
          allowedModels: ['qwen-flash', 'qwen3.5-flash'],
          modelCapabilities: {
            'qwen-flash': { inputModalities: ['text'] },
            'qwen3.7-plus': {
              inputModalities: ['text', 'image'],
              contextWindowTokens: 131072,
              maxOutputTokens: 8192,
              structuredOutput: 'json_schema',
              runtimeContextWindowConfigurable: false,
              reasoning: { supported: true, defaultEnabled: true },
            },
          },
          reserveEstimate: {
            defaultAmount: 768,
            modelAmounts: {
              'qwen-flash': 512,
              'qwen-max': 2048,
            },
          },
          reservePolicy: {
            defaultOutputTokens: 800,
            modelOutputTokens: {
              'qwen-flash': 600,
              'qwen3.5-flash': 700,
            },
          },
          dualChannelPricing: true,
        },
      },
    });
  });

  it('保留服务端只返回部分字段的模型能力元数据', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['deepseek'],
          aiProviderConfigs: {
            deepseek: {
              url: 'https://api.deepseek.com',
              modelCapabilities: {
                /** 中文：故意不返回 inputModalities，验证解析器不丢弃整条记录。 */
                'deepseek-flash': { structuredOutput: 'json_object' },
              },
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({ baseUrl: 'http://localhost:8787' });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const catalog = await api.getProviderCatalog();

    expect(catalog.aiProviderConfigs?.deepseek?.modelCapabilities).toEqual({
      'deepseek-flash': { structuredOutput: 'json_object' },
    });
  });

  it('keeps generic ai provider configs for supported providers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['openai'],
          aiProviderConfigs: {
            openai: {
              url: 'https://api.openai.com/v1',
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const catalog = await api.getProviderCatalog();

    expect(catalog).toMatchObject({
      aiProviders: ['openai'],
      aiProviderConfigs: {
        openai: {
          url: 'https://api.openai.com/v1',
        },
      },
    });
  });

  it('parses providersByDomain and preserves embedding providers from backend catalog', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          user: { id: 'user_1' },
          accessToken: createTokenWithExp(1_700_000_000),
          refreshToken: 'refresh_1',
          sessionId: 'session_1',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          sttProviders: ['tencent-asr'],
          aiProviders: ['aliyun'],
          aiProviderConfigs: {
            aliyun: {
              url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            },
          },
          providersByDomain: {
            ai: {
              providers: ['aliyun'],
              serverManagedProviders: ['aliyun'],
              providerConfigs: {
                aliyun: {
                  url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                },
              },
            },
            embedding: {
              providers: ['aliyun'],
              serverManagedProviders: ['aliyun'],
              providerConfigs: {
                aliyun: {
                  url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                  allowedModels: ['text-embedding-v4'],
                  defaultModel: 'text-embedding-v4',
                },
              },
            },
            stt: {
              providers: ['tencent-asr'],
              serverManagedProviders: ['tencent-asr'],
              providerConfigs: {},
            },
            tts: [],
            ocr: {
              providers: [],
              serverManagedProviders: [],
              providerConfigs: {},
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createAuthAPI({
      baseUrl: 'http://localhost:8787',
    });

    await api.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    const catalog = await api.getProviderCatalog();

    expect(catalog.providersByDomain).toEqual({
      ai: {
        providers: ['aliyun'],
        serverManagedProviders: ['aliyun'],
        providerConfigs: {
          aliyun: {
            url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          },
        },
      },
      embedding: {
        providers: ['aliyun'],
        serverManagedProviders: ['aliyun'],
        providerConfigs: {
          aliyun: {
            url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            allowedModels: ['text-embedding-v4'],
            defaultModel: 'text-embedding-v4',
          },
        },
      },
      stt: {
        providers: ['tencent-asr'],
        serverManagedProviders: ['tencent-asr'],
        providerConfigs: {},
      },
      tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
      ocr: {
        providers: [],
        serverManagedProviders: [],
        providerConfigs: {},
      },
    });
  });
});

describe('parseProviderCatalogResponse', () => {
  it('保留 Server 能力的 max 档位及独立思考输出，拒绝异常数值声明', () => {
    const catalog = parseProviderCatalogResponse({ sttProviders: [], aiProviders: ['deepseek'], aiProviderConfigs: {
      deepseek: { url: 'https://api.deepseek.com', modelCapabilities: {
        model: { contextWindowTokens: 1048576, maxOutputTokens: 393216,
          reasoning: { supported: true, efforts: ['low', 'high', 'max'], defaultEffort: 'high', maxOutputTokens: 65536 } },
        invalid: { contextWindowTokens: 1.5, maxOutputTokens: Number.MAX_SAFE_INTEGER + 1 },
      } },
    } });
    expect(catalog?.aiProviderConfigs?.deepseek?.modelCapabilities).toEqual({ model: {
      contextWindowTokens: 1048576, maxOutputTokens: 393216,
      reasoning: { supported: true, efforts: ['low', 'high', 'max'], defaultEffort: 'high', maxOutputTokens: 65536 },
    } });
  });
  it('preserves declared Tencent STT service IDs from the Server catalog', () => {
    const catalog = parseProviderCatalogResponse({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
      providersByDomain: {
        ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        embedding: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
        stt: {
          providers: ['tencent-asr'],
          serverManagedProviders: ['tencent-asr'],
          providerConfigs: {
            'tencent-asr': {
              serviceIds: ['tencent-sentence', 'tencent-realtime'],
            },
          },
        },
        tts: [],
        ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
      },
    });

    expect(
      catalog?.providersByDomain?.stt.providerConfigs['tencent-asr']?.serviceIds
    ).toEqual(['tencent-sentence', 'tencent-realtime']);
  });
});
