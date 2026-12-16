import { afterEach, describe, expect, it } from 'vitest';

import { syncProviderCatalogOnAuthenticated } from '../providerCatalogSync';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

describe('Embedding catalog route protection', () => {
  it.each(['validation_required', 'validation_failed'] as const)('启动区分旧缺验证与实际失败 %s，始终保留原选择', async validationReason => {
    const embedding = createCapabilityBinding({ domain: 'embedding', providerId: 'aliyun', serviceId: 'embedding', source: 'byok', secretsProfileId: 'default', credentialId: 'key', modelId: 'vector', validation: 'invalid', validationReason });
    const ai = createCapabilityBinding({ ...embedding, domain: 'ai', serviceId: 'llm', modelId: 'chat', validation: 'valid', validationReason: undefined });
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, capabilityBindingsById: { [embedding.bindingId]: embedding, [ai.bindingId]: ai }, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: ai.bindingId, modelId: 'chat' }, embedding: { domain: 'embedding', bindingId: embedding.bindingId, modelId: 'vector' } }, availableProvidersByDomain: { ...DEFAULT_SETTINGS.availableProvidersByDomain, ai: ['aliyun'], embedding: ['aliyun'] }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, ai: { aliyun: 'byok' }, embedding: { aliyun: 'byok' } }, aiLastValidatedAt: { aliyun: 123 }, lastValidatedAtByDomain: { ...DEFAULT_SETTINGS.lastValidatedAtByDomain, ai: { aliyun: 123 }, embedding: { aliyun: null } } });
    for (const domain of ['ai', 'embedding'] as const) useSettingsStore.getState().setCapabilityModelCatalog(domain, 'aliyun', 'byok', domain === 'ai' ? ['chat'] : ['vector'], { secretsProfileId: 'default', credentialId: 'key' });
    await syncProviderCatalogOnAuthenticated({ catalog: { aiProviders: [], sttProviders: [], providersByDomain: { ai: { providers: [], serverManagedProviders: [], providerConfigs: {} }, embedding: { providers: [], serverManagedProviders: [], providerConfigs: {} }, stt: { providers: [], serverManagedProviders: [], providerConfigs: {} }, tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
                                                                                                                                                                                                                                                                                                                                                  ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} } } }, settings: useSettingsStore.getState(), getLatestSettings: useSettingsStore.getState, authenticatedUserId: 'user', resolveByokCredentialId: async () => 'key' });
    const state = useSettingsStore.getState();
    expect(state.capabilitySelectionByDomain.embedding?.bindingId).toBe(embedding.bindingId);
    const recoverable = validationReason === 'validation_required';
    expect(state.capabilityBindingsById[embedding.bindingId]?.validation).toBe(recoverable ? 'valid' : 'invalid');
    expect(state.providerHealthByDomain.embedding.aliyun).toMatchObject({ status: recoverable ? 'valid' : 'invalid', code: recoverable ? null : 'validation_failed' });
  });
  afterEach(() => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    useSettingsStore.persist.clearStorage();
  });

  it('preserves the active BYOK model when its model catalog has not loaded', async () => {
    useSettingsStore.persist.clearStorage();
    const credentialId = 'aliyun-embedding-key';
    const secretsProfileId = 'work';
    const modelId = 'text-embedding-v3';
    const serverDefaultModelId = 'text-embedding-v4';
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId,
      credentialId,
      modelId,
      validation: 'valid',
    });

    // 中文：活动 Binding 是路由真相；空目录模拟设置缓存尚未补齐 Provider 投影。
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding',
          bindingId: binding.bindingId,
          modelId,
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          aliyun: '',
        },
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          aliyun: 'byok',
        },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: [],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        embedding: [],
      },
      byokActiveProfileId: secretsProfileId,
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.lastValidatedAtByDomain.embedding,
          aliyun: 1_790_000_000_000,
        },
      },
      capabilityModelCatalogs: {
        embedding: {
          aliyun: {
            // 中文：目录尚未加载不能成为覆盖正式 Binding 模型的理由。
            byok: {},
            server: [modelId],
          },
        },
      },
    });

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: [],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: [serverDefaultModelId],
                defaultModel: serverDefaultModelId,
              },
            },
          },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: useSettingsStore.getState(),
      authenticatedUserId: 'user-with-byok',
      resolveByokCredentialId: async ({ providerId, profileId }) =>
        providerId === 'aliyun' && profileId === secretsProfileId
          ? credentialId
          : null,
    });

    const state = useSettingsStore.getState();
    const selection = state.capabilitySelectionByDomain.embedding;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;

    expect(selectedBinding).toMatchObject({
      domain: 'embedding',
      providerId: 'aliyun',
      source: 'byok',
      secretsProfileId,
      credentialId,
      modelId,
      validation: 'valid',
    });
  });

  it('still creates the initial Server Binding through the formal route flow', async () => {
    useSettingsStore.persist.clearStorage();

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: [],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['text-embedding-v3'],
                defaultModel: 'text-embedding-v3',
              },
            },
          },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: useSettingsStore.getState(),
      authenticatedUserId: 'first-login-user',
    });

    const state = useSettingsStore.getState();
    const selection = state.capabilitySelectionByDomain.embedding;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;

    expect(selectedBinding).toMatchObject({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'text-embedding-v3',
      validation: 'valid',
    });
  });

  it('restores a remembered Server Binding through the formal route flow', async () => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      domainLastAuthenticatedSelectionByUser: {
        rememberedUser: {
          ai: { provider: null, source: null, model: null },
          embedding: {
            provider: 'aliyun',
            source: 'server',
            model: 'text-embedding-v3',
          },
          stt: { provider: null, source: null, model: null },
          tts: { provider: null, source: null, model: null },
          ocr: { provider: null, source: null, model: null },
        },
      },
    });

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: [],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['text-embedding-v3'],
                defaultModel: 'text-embedding-v3',
              },
            },
          },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: useSettingsStore.getState(),
      authenticatedUserId: 'rememberedUser',
    });

    const state = useSettingsStore.getState();
    const selection = state.capabilitySelectionByDomain.embedding;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;

    expect(selectedBinding).toMatchObject({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'text-embedding-v3',
      validation: 'valid',
    });
  });
});
