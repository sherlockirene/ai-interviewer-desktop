import { describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  createCapabilityCredentialKey,
  replaceCapabilityModelCatalog,
} from 'shared/capabilities/modelCatalog';
import { refreshByokModelCatalogs } from
  '../authSession/byokModelCatalogSync';

describe('refreshByokModelCatalogs', () => {
  it('启动时已有云端目录缓存（含空目录）不再请求模型列表', async () => {
    const credential = { secretsProfileId: 'default', credentialId: 'cached-key' };
    const catalogKey = createCapabilityCredentialKey(credential);
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', ...credential, modelId: 'chat', validation: 'valid' });
    const settings = { byokActiveProfileId: 'default', capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: binding.bindingId } }, capabilityBindingsById: { [binding.bindingId]: binding }, capabilityModelCatalogs: { ai: { deepseek: { byok: { [catalogKey]: [] } } } }, providerConfigs: { deepseek: { baseUrl: 'https://api.deepseek.com' } }, setDomainProviderHealth: vi.fn(), upsertCapabilityBinding: vi.fn() } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];
    const listProviderModels = vi.fn().mockResolvedValue({ ok: false });
    await refreshByokModelCatalogs({ settings, providers: ['deepseek'], listProviderModels, resolveByokApiKey: vi.fn().mockResolvedValue('fixture'), onlyMissing: true });
    expect(listProviderModels).not.toHaveBeenCalled();
  });
  const testCredential = {
    secretsProfileId: 'default',
    credentialId: 'test-key',
  };
  const testCredentialKey = createCapabilityCredentialKey(testCredential);

  /** 中文：为目录刷新测试构造正式 AI 路由，而非旧 Provider 镜像。 */
  const activeByokRoute = (providerId: string, modelId?: string) => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId,
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'test-key',
      modelId,
      validation: 'valid',
    });
    return {
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai' as const,
          bindingId: binding.bindingId,
          ...(modelId ? { modelId } : {}),
        },
      },
    };
  };

  it('刷新凭据 B 时只替换 B 的目录与能力快照，保留凭据 A 和 Server', async () => {
    const credentialA = {
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
    };
    const credentialB = {
      secretsProfileId: 'profile-b',
      credentialId: 'credential-b',
    };
    const keyA = createCapabilityCredentialKey(credentialA);
    const keyB = createCapabilityCredentialKey(credentialB);
    const listProviderModels = vi.fn().mockResolvedValue({
      ok: true,
      models: ['gpt-4.1-mini'],
      modelCatalogsByDomain: { ai: ['gpt-4.1-mini'] },
      modelCapabilities: {
        'gpt-4.1-mini': { reasoning: { supported: true } },
      },
    });
    const settings = {
      byokActiveProfileId: credentialA.secretsProfileId,
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: 'binding-openai' },
      },
      capabilityBindingsById: {
        'binding-openai': {
          bindingId: 'binding-openai',
          domain: 'ai',
          providerId: 'openai',
          serviceId: 'openai-chat',
          source: 'byok',
          secretsProfileId: credentialB.secretsProfileId,
          credentialId: credentialB.credentialId,
          validation: 'valid',
        },
      },
      providerConfigs: {
        openai: { baseUrl: 'https://api.openai.com/v1', model: '' },
      },
      providerSourceByDomain: { ai: { openai: 'byok' } },
      selectedModelByDomain: { ai: { openai: '' } },
      aiLastValidatedAt: { openai: null },
      aiServerManagedProviders: ['openai'],
      capabilityModelCatalogs: {
        ai: {
          openai: {
            byok: {
              [keyA]: ['gpt-4.1'],
              [keyB]: ['gpt-4o-mini'],
            },
            server: ['gpt-server'],
          },
        },
      },
      aiModelCapabilitiesBySource: {
        openai: {
          byok: {
            [keyA]: { 'gpt-4.1': { reasoning: { supported: true } } },
            [keyB]: { 'gpt-4o-mini': { reasoning: { supported: false } } },
          },
          server: { 'gpt-server': { reasoning: { supported: true } } },
        },
      },
      setCapabilityModelCatalog: vi.fn(),
      setAiModelCapabilitiesBySource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];
    settings.setCapabilityModelCatalog = (
      domain,
      providerId,
      source,
      models,
      credential
    ) => {
      if (source === 'byok' && !credential) {
        return;
      }
      const write = source === 'server'
        ? { domain, providerId, source, models }
        : { domain, providerId, source, models, credential: credential! };
      settings.capabilityModelCatalogs = replaceCapabilityModelCatalog(
        settings.capabilityModelCatalogs,
        write
      );
    };
    settings.setAiModelCapabilitiesBySource = next => {
      settings.aiModelCapabilitiesBySource = next;
    };

    await refreshByokModelCatalogs({
      settings,
      providers: ['openai'],
      listProviderModels,
      resolveByokApiKey: vi.fn().mockResolvedValue('resolved-key'),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(settings.capabilityModelCatalogs.ai?.openai).toEqual({
      byok: {
        [keyA]: ['gpt-4.1'],
        [keyB]: ['gpt-4.1-mini'],
      },
      server: ['gpt-server'],
    });
    expect(settings.aiModelCapabilitiesBySource.openai).toEqual({
      byok: {
        [keyA]: { 'gpt-4.1': { reasoning: { supported: true } } },
        [keyB]: {
          'gpt-4.1-mini': { reasoning: { supported: true } },
        },
      },
      server: { 'gpt-server': { reasoning: { supported: true } } },
    });
  });

  it('刷新活动 BYOK Provider 时使用正式 Binding 冻结的凭据引用', async () => {
    const listProviderModels = vi.fn().mockResolvedValue({
      ok: true,
      models: ['gpt-4.1-mini'],
    });
    const resolveByokApiKey = vi.fn().mockResolvedValue('resolved-key');
    const settings = {
      byokActiveProfileId: 'profile-current',
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: 'binding-openai' },
      },
      capabilityBindingsById: {
        'binding-openai': {
          bindingId: 'binding-openai',
          domain: 'ai',
          providerId: 'openai',
          serviceId: 'openai-chat',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
          credentialId: 'key-frozen',
          validation: 'valid',
        },
      },
      providerConfigs: {
        openai: { baseUrl: 'https://api.openai.com/v1', model: '' },
      },
      providerSourceByDomain: { ai: { openai: 'byok' } },
      selectedModelByDomain: { ai: { openai: '' } },
      aiLastValidatedAt: { openai: null },
      aiServerManagedProviders: [],
      aiModelCapabilitiesBySource: {},
      setCapabilityModelCatalog: vi.fn(),
      setAiModelCapabilitiesBySource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['openai'],
      listProviderModels,
      resolveByokApiKey,
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(resolveByokApiKey).toHaveBeenCalledWith({
      providerId: 'openai',
      profileId: 'profile-frozen',
      credentialId: 'key-frozen',
    });
    expect(listProviderModels).toHaveBeenCalledWith('openai', {
      providerConfigs: {
        openai: {
          apiKey: 'resolved-key',
          baseUrl: 'https://api.openai.com/v1',
          model: '',
        },
      },
    });
    expect(settings.providerConfigs.openai).not.toHaveProperty('apiKey');
  });

  it('does not mutate the formal route when another provider catalog is empty', async () => {
    const activeRoute = activeByokRoute('openai', 'gpt-4.1');
    const settings = {
      ...activeRoute,
      providerSourceByDomain: {
        ai: {
          openai: 'byok',
          ollama: 'server',
        },
      },
      selectedModelByDomain: {
        ai: {
          ollama: '',
        },
      },
      providerConfigs: {
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: '',
        },
      },
      aiLastValidatedAt: {
        ollama: 1_700_000_000_000,
      },
      aiServerManagedProviders: [],
      setCapabilityModelCatalog: vi.fn(),
      setProviderRuntimeConfigField: vi.fn(),
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['ollama'],
      listProviderModels: vi.fn().mockResolvedValue({
        ok: true,
        models: [],
      }),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(settings.capabilitySelectionByDomain.ai).toEqual(
      activeRoute.capabilitySelectionByDomain.ai
    );
  });

  it('preserves cached capabilities when the provider catalog request fails', async () => {
    const setAiModelCapabilitiesBySource = vi.fn();
    const settings = {
      ...activeByokRoute('ollama', 'llama3.1'),
      providerConfigs: {
        ollama: {
          apiKey: 'ollama-key',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [testCredentialKey]: {
              'llama3.1': { reasoning: { supported: true } },
            },
          },
          server: { 'server-model': { reasoning: { supported: true } } },
        },
      },
      setAiModelCapabilitiesBySource,
      setCapabilityModelCatalog: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      providerSourceByDomain: { ai: { ollama: 'byok' } },
      selectedModelByDomain: { ai: { ollama: 'llama3.1' } },
      aiServerManagedProviders: [],
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['ollama'],
      listProviderModels: vi.fn().mockResolvedValue({ ok: false }),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(setAiModelCapabilitiesBySource).not.toHaveBeenCalled();
    expect(settings.setCapabilityModelCatalog).not.toHaveBeenCalled();
  });

  it('clears stale capabilities when a successful catalog has no capabilities', async () => {
    const setAiModelCapabilitiesBySource = vi.fn();
    const settings = {
      ...activeByokRoute('ollama', 'llama3.1'),
      providerConfigs: {
        ollama: {
          apiKey: 'ollama-key',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [testCredentialKey]: {
              'llama3.1': { reasoning: { supported: true } },
            },
          },
          server: { 'server-model': { reasoning: { supported: true } } },
        },
      },
      setAiModelCapabilitiesBySource,
      setCapabilityModelCatalog: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      providerSourceByDomain: { ai: { ollama: 'byok' } },
      selectedModelByDomain: { ai: { ollama: 'llama3.1' } },
      aiServerManagedProviders: [],
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['ollama'],
      listProviderModels: vi.fn().mockResolvedValue({
        ok: true,
        models: ['llama3.1'],
      }),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(setAiModelCapabilitiesBySource).toHaveBeenCalledWith({
      ollama: {
        server: { 'server-model': { reasoning: { supported: true } } },
      },
    });
  });

  it('marks the BYOK provider invalid when its model catalog is empty', async () => {
    const settings = {
      ...activeByokRoute('ollama', 'llama3.1'),
      providerSourceByDomain: {
        ai: {
          ollama: 'byok',
        },
      },
      selectedModelByDomain: {
        ai: {
          ollama: '',
        },
      },
      providerConfigs: {
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: '',
        },
      },
      aiLastValidatedAt: {
        ollama: 1_700_000_000_000,
      },
      aiServerManagedProviders: [],
      setCapabilityModelCatalog: vi.fn(),
      setProviderRuntimeConfigField: vi.fn(),
      setDomainProviderHealth: vi.fn(),
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['ollama'],
      listProviderModels: vi.fn().mockResolvedValue({
        ok: true,
        models: [],
      }),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(settings.setDomainProviderHealth).toHaveBeenCalledWith(
      'ai',
      'ollama',
      expect.objectContaining({
        status: 'invalid',
        code: 'catalog_empty',
        canRevalidate: true,
        canDelete: true,
      })
    );
  });

  it('does not clear current byok model/selection when catalog request fails', async () => {
    const setProviderRuntimeConfigField = vi.fn();
    const settings = {
      ...activeByokRoute('ollama', 'llama3.1'),
      providerSourceByDomain: {
        ai: {
          ollama: 'byok',
        },
      },
      selectedModelByDomain: {
        ai: {
          ollama: 'llama3.1',
        },
      },
      providerConfigs: {
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
      aiLastValidatedAt: {
        ollama: 1_700_000_000_000,
      },
      aiServerManagedProviders: [],
      setCapabilityModelCatalog: vi.fn(),
      setProviderRuntimeConfigField,
      setDomainProviderHealth: vi.fn(),
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['ollama'],
      listProviderModels: vi.fn().mockResolvedValue({
        ok: false,
      }),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(setProviderRuntimeConfigField).not.toHaveBeenCalledWith(
      'ollama',
      'model',
      ''
    );
  });

  it('keeps selected provider and marks it invalid when current model is missing from byok catalog', async () => {
    const settings = {
      ...activeByokRoute('ollama', 'llama3.1'),
      providerSourceByDomain: {
        ai: {
          ollama: 'byok',
        },
      },
      selectedModelByDomain: {
        ai: {
          ollama: 'llama3.1',
        },
      },
      providerConfigs: {
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
      setCapabilityModelCatalog: vi.fn(),
      setProviderRuntimeConfigField: vi.fn(),
      setDomainProviderHealth: vi.fn(),
    } as unknown as Parameters<typeof refreshByokModelCatalogs>[0]['settings'];

    await refreshByokModelCatalogs({
      settings,
      providers: ['ollama'],
      listProviderModels: vi.fn().mockResolvedValue({
        ok: true,
        models: ['qwen2.5'],
        /** 中文：Provider Adapter 已将目录分类为 LLM 模型。 */
        modelCatalogsByDomain: { ai: ['qwen2.5'] },
      }),
      resolveByokCredentialId: vi.fn().mockResolvedValue('test-key'),
    });

    expect(settings.setProviderRuntimeConfigField).not.toHaveBeenCalledWith(
      'ollama',
      'model',
      'llama3'
    );
    expect(settings.setProviderRuntimeConfigField).not.toHaveBeenCalledWith(
      'ollama',
      'model',
      ''
    );
    expect(settings.setDomainProviderHealth).toHaveBeenCalledWith(
      'ai',
      'ollama',
      expect.objectContaining({
        status: 'invalid',
        code: 'model_unavailable',
      })
    );
  });
});
