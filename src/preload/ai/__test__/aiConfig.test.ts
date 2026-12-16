import { describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invoke(...args),
  },
}));

import { readSettingsSnapshot } from '../core/aiConfig';
import { resolveRuntimeProviderConfig } from '../core/aiConfig';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

describe('aiConfig readSettingsSnapshot', () => {
  it('在 Preload 边界丢弃缺少能力域和来源的旧模型目录', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          providerAvailableModels: {
            openai: ['gpt-4o-mini'],
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();

    expect(snapshot).not.toHaveProperty('providerAvailableModels');
  });

  it('在 Preload 读取边界丢弃旧的平面模型能力字段', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          aiModelCapabilities: {
            aliyun: { 'qwen-plus': { reasoning: { supported: true } } },
          },
          aiModelCapabilitiesBySource: {
            aliyun: {
              server: {
                'qwen-plus': { reasoning: { supported: true } },
              },
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();

    expect(snapshot).not.toHaveProperty('aiModelCapabilities');
    expect(snapshot.aiModelCapabilitiesBySource).toEqual({
      aliyun: {
        server: {
          'qwen-plus': { reasoning: { supported: true } },
        },
      },
    });
  });

  it('normalizes legacy custom provider metadata without exposing an active route mirror', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          aiProvider: 'custom',
          aiAvailableProviders: ['openai', 'custom'],
          aiProviderSource: {
            custom: 'byok',
          },
          aiLastValidatedAt: {
            custom: 123,
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();
    expect(snapshot).not.toHaveProperty('selectedProviderByDomain');
    expect(snapshot.aiAvailableProviders).toEqual(['openai', 'ollama']);
    expect(snapshot.providerSourceByDomain?.ai).toMatchObject({
      ollama: 'byok',
    });
    expect(snapshot.aiLastValidatedAt?.ollama).toBe(123);
    expect(snapshot).not.toHaveProperty('aiProvider');
    expect(snapshot).not.toHaveProperty('aiProviderSource');
  });

  it('在读取边界规范化旧来源元数据，但不从旧 Provider 镜像构造活动路由', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          /** 中文：旧版本顶层 Provider 选择字段。 */
          aiProvider: 'ollama',
          /** 中文：旧版本按 Provider 保存的来源字段。 */
          aiProviderSource: {
            ollama: 'byok',
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();

    expect(snapshot).not.toHaveProperty('selectedProviderByDomain');
    expect(snapshot.providerSourceByDomain?.ai).toEqual({
      ollama: 'byok',
    });
  });

  it('drops API keys from persisted config while retaining provider settings', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          openAiApiKey: 'legacy-openai',
          openAiBaseUrl: 'https://legacy.openai.local/v1',
          openAiModel: 'legacy-model',
          ollamaApiKey: 'legacy-ollama',
          ollamaBaseUrl: 'http://legacy-ollama:11434',
          ollamaModel: 'legacy-llama',
          providerConfigs: {
            openai: {
              apiKey: 'schema-openai',
              baseUrl: 'https://schema.openai.local/v1',
              model: 'schema-model',
            },
            claude: {
              apiKey: 'schema-claude',
              baseUrl: 'https://schema.claude.local/v1',
              model: 'claude-schema-model',
            },
            ollama: {
              apiKey: 'schema-ollama',
              baseUrl: 'http://schema-ollama:11434',
              model: 'schema-llama',
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();
    const openAi = resolveRuntimeProviderConfig(snapshot, 'openai');
    const claude = resolveRuntimeProviderConfig(snapshot, 'claude');
    const ollama = resolveRuntimeProviderConfig(snapshot, 'ollama');
    expect(openAi.apiKey).toBe('');
    expect(openAi.baseUrl).toBe('https://schema.openai.local/v1');
    expect(openAi.model).toBe('schema-model');
    expect(claude.apiKey).toBe('');
    expect(claude.baseUrl).toBe('https://schema.claude.local/v1');
    expect(claude.model).toBe('claude-schema-model');
    expect(ollama.apiKey).toBe('');
    expect(ollama.baseUrl).toBe('http://schema-ollama:11434');
    expect(ollama.model).toBe('schema-llama');
  });

  it('never exposes persisted legacy or nested API keys to the runtime snapshot', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          openAiApiKey: 'legacy-openai-secret',
          ollamaApiKey: 'legacy-ollama-secret',
          providerConfigs: {
            openai: {
              apiKey: 'nested-openai-secret',
              baseUrl: 'https://api.openai.com/v1',
              model: 'gpt-4o-mini',
            },
            ollama: {
              apiKey: 'nested-ollama-secret',
              baseUrl: 'http://localhost:11434',
              model: 'llama3',
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();

    expect(snapshot).not.toHaveProperty('openAiApiKey');
    expect(snapshot).not.toHaveProperty('ollamaApiKey');
    expect(snapshot.providerConfigs?.openai).toEqual({
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    });
    expect(snapshot.providerConfigs?.ollama).toEqual({
      baseUrl: 'http://localhost:11434',
      model: 'llama3',
    });
    expect(resolveRuntimeProviderConfig(snapshot, 'openai').apiKey).toBe('');
    expect(resolveRuntimeProviderConfig(snapshot, 'ollama').apiKey).toBe('');
  });

  it('supports provider-scoped override values', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          providerConfigs: {
            openai: {
              apiKey: 'schema-openai',
              baseUrl: 'https://schema.openai.local/v1',
              model: 'schema-model',
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();
    const openAi = resolveRuntimeProviderConfig(snapshot, 'openai', {
      apiKey: 'request-scoped-openai',
      model: 'override-model',
    });
    expect(openAi.apiKey).toBe('request-scoped-openai');
    expect(openAi.model).toBe('override-model');
    expect(openAi.baseUrl).toBe('https://schema.openai.local/v1');
  });

  it('reads runtime config only from normalized providerConfigs and env fallbacks', () => {
    const openAi = resolveRuntimeProviderConfig({
      providerConfigs: {},
    }, 'openai');

    expect(openAi.apiKey).toBe('');
    expect(openAi.baseUrl).toBe('https://api.openai.com/v1');
    expect(openAi.model).toBe('gpt-4o-mini');
  });

  it('does not expose platform env api keys through runtime config', () => {
    const previousOpenAiKey = process.env.OPENAI_API_KEY;
    const previousClaudeKey = process.env.CLAUDE_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-platform-openai';
    process.env.CLAUDE_API_KEY = 'sk-platform-claude';
    try {
      const openAi = resolveRuntimeProviderConfig({}, 'openai');
      const claude = resolveRuntimeProviderConfig({}, 'claude');

      expect(openAi.apiKey).toBe('');
      expect(claude.apiKey).toBe('');
    } finally {
      process.env.OPENAI_API_KEY = previousOpenAiKey;
      process.env.CLAUDE_API_KEY = previousClaudeKey;
    }
  });

  it('does not synthesize an ollama model when persisted config is empty', () => {
    const ollama = resolveRuntimeProviderConfig(
      {
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: '',
          },
        },
      },
      'ollama'
    );

    expect(ollama.baseUrl).toBe('http://localhost:11434');
    expect(ollama.model).toBe('');
  });

  it('does not fallback to default ollama model when snapshot has no ollama config', () => {
    const ollama = resolveRuntimeProviderConfig(
      {
        providerConfigs: {},
      },
      'ollama'
    );

    expect(ollama.baseUrl).toBe('http://localhost:11434');
    expect(ollama.model).toBe('');
  });

  it('uses generated manifest runtime defaults for every builtin provider', () => {
    const providerIds = [
      'openai',
      'claude',
      'ollama',
      'volcengine',
      'aliyun',
      'aliyun-mock',
      'openai-mock',
      'volcengine-mock',
      'claude-mock',
    ] as const;

    for (const providerId of providerIds) {
      const manifest = resolveBuiltinAiProviderManifest(providerId);
      const config = resolveRuntimeProviderConfig({}, providerId);

      expect(manifest).toBeDefined();
      expect(config.baseUrl).toBe(manifest?.runtimeDefaults.baseUrl);
      expect(config.model).toBe(
        manifest?.runtimeDefaults.model ||
          manifest?.runtimeDefaults.defaultModels?.[0] ||
          ''
      );
    }
  });

  it('resolves aliyun config from providerConfigs override', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          providerConfigs: {
            aliyun: {
              apiKey: 'aliyun-key',
              baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              model: 'qwen-flash',
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();
    const aliyun = resolveRuntimeProviderConfig(snapshot, 'aliyun');
    expect(aliyun.apiKey).toBe('');
    expect(aliyun.baseUrl).toBe('https://dashscope.aliyuncs.com/api/v1');
    expect(aliyun.model).toBe('qwen-flash');
  });

  it('keeps non-builtin provider id in source/config normalization', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          aiProvider: 'fooai',
          aiAvailableProviders: ['fooai', 'openai'],
          aiProviderSource: {
            fooai: 'byok',
          },
          providerConfigs: {
            fooai: {
              apiKey: 'foo-key',
              baseUrl: 'https://foo.example/v1',
              model: 'foo-model',
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();
    expect(snapshot).not.toHaveProperty('selectedProviderByDomain');
    expect(snapshot.aiAvailableProviders).toEqual(['fooai', 'openai']);
    expect(snapshot.providerSourceByDomain?.ai).toMatchObject({
      fooai: 'byok',
    });
    expect(
      resolveRuntimeProviderConfig(snapshot, 'fooai')
    ).toMatchObject({
      apiKey: '',
      baseUrl: 'https://foo.example/v1',
      model: 'foo-model',
    });
  });

  it('保留领域来源目录元数据，但不向请求快照暴露旧 Provider 镜像', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          selectedProviderByDomain: {
            ai: 'ollama',
          },
          providerSourceByDomain: {
            ai: {
              ollama: 'byok',
            },
          },
          availableProvidersByDomain: {
            ai: ['ollama'],
          },
          lastValidatedAtByDomain: {
            ai: {
              ollama: 321,
            },
          },
          providerConfigs: {
            ollama: {
              apiKey: '',
              baseUrl: 'http://localhost:11434',
              model: 'llama3.2',
            },
          },
        },
      })
    );

    const snapshot = await readSettingsSnapshot();
    expect(snapshot).not.toHaveProperty('selectedProviderByDomain');
    expect(snapshot.providerSourceByDomain?.ai).toMatchObject({
      ollama: 'byok',
    });
    expect(snapshot.aiAvailableProviders).toEqual(['ollama']);
    expect(snapshot.aiLastValidatedAt?.ollama).toBe(321);
  });

  it('领域来源元数据优先于旧来源镜像，且活动 Provider 只由正式 Binding 表达', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          /** 中文：旧版本遗留的全局 Provider 镜像。 */
          aiProvider: 'openai',
          /** 中文：设置页当前选择的领域 Provider。 */
          selectedProviderByDomain: {
            ai: 'aliyun',
          },
          /** 中文：旧来源镜像与当前领域来源故意冲突。 */
          aiProviderSource: {
            aliyun: 'server',
          },
          /** 中文：设置页当前选择的领域来源。 */
          providerSourceByDomain: {
            ai: {
              aliyun: 'byok',
            },
          },
          aiAvailableProviders: ['aliyun'],
        },
      })
    );

    const snapshot = await readSettingsSnapshot();

    expect(snapshot).not.toHaveProperty('selectedProviderByDomain');
    expect(snapshot.providerSourceByDomain?.ai).toMatchObject({
      aliyun: 'byok',
    });
    expect(snapshot).not.toHaveProperty('aiProvider');
    expect(snapshot).not.toHaveProperty('aiProviderSource');
  });

  it('keeps domain provider empty when snapshot has no selected provider', async () => {
    invoke.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          providerConfigs: {},
          aiAvailableProviders: [],
        },
      })
    );

    const snapshot = await readSettingsSnapshot();

    expect(snapshot).not.toHaveProperty('selectedProviderByDomain');
  });
});
