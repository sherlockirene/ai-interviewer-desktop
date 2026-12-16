// 中文：启动目录失败不得破坏已冻结的路由，并且通知必须定位真实能力。
import i18next from 'i18next';
import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { NotificationCenter } from '../../../notification/core/NotificationCenter';
import { mapErrorToNotification } from '../../../notification/mappings/shared/notificationMappings';
import { syncProviderCatalogOnAuthenticated } from '../providerCatalogSync';

const credential = {
  secretsProfileId: 'default',
  credentialId: 'saved-key',
};
const credentialKey = createCapabilityCredentialKey(credential);

/** 中文：真实 Store 中已保存且有效的两条不同能力路由。 */
const seedRoutes = () => {
  const ai = createCapabilityBinding({
    domain: 'ai',
    providerId: 'aliyun',
    serviceId: 'llm',
    source: 'byok',
    ...credential,
    modelId: 'qwen-plus',
    validation: 'valid',
  });
  const embedding = createCapabilityBinding({
    domain: 'embedding',
    providerId: 'ollama',
    serviceId: 'embedding',
    source: 'byok',
    ...credential,
    modelId: 'embeddinggemma:latest',
    validation: 'valid',
  });
  useSettingsStore.setState({
    ...DEFAULT_SETTINGS,
    byokActiveProfileId: credential.secretsProfileId,
    aiAvailableProviders: ['aliyun', 'ollama'],
    aiLastValidatedAt: { aliyun: 1, ollama: 1 },
    lastValidatedAtByDomain: {
      ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
      ai: { aliyun: 1, ollama: 1 },
      embedding: { ollama: 1 },
    },
    capabilityModelCatalogs: {
      ai: {
        aliyun: { byok: { [credentialKey]: ['qwen-plus'] } },
        ollama: { byok: { [credentialKey]: ['gemma3:4b'] } },
      },
      embedding: {
        ollama: { byok: { [credentialKey]: ['embeddinggemma:latest'] } },
      },
    },
    aiModelCapabilitiesBySource: {
      ollama: {
        byok: {
          [credentialKey]: {
            'gemma3:4b': { reasoning: { supported: true } },
          },
        },
      },
    },
  });
  useSettingsStore.getState().setCapabilityRoute(ai);
  useSettingsStore.getState().setCapabilityRoute(embedding);
  return { ai, embedding };
};

describe('启动目录恢复', () => {
  let center: NotificationCenter;
  beforeEach(async () => {
    center = new NotificationCenter();
    await i18next.changeLanguage('zh-CN');
  });
  afterEach(async () => {
    center.dispose();
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    useSettingsStore.persist.clearStorage();
    await i18next.changeLanguage('en');
  });

  it('已确认 Ollama 连接拒绝时两能力统一原因，成功恢复后保留选择', async () => {
    const { embedding } = seedRoutes();
    const ai = createCapabilityBinding({ ...embedding, domain: 'ai', serviceId: 'llm', modelId: 'gemma3:4b' });
    useSettingsStore.getState().setCapabilityRoute(ai);
    const sync = (ok: boolean) => syncProviderCatalogOnAuthenticated({
      forceByokCatalogRefresh: true,
      catalog: { aiProviders: [], sttProviders: [] }, settings: useSettingsStore.getState(), getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: null, resolveByokApiKey: async () => 'test-only', resolveByokCredentialId: async () => credential.credentialId,
      listProviderModels: async () => ok
        ? { ok: true, modelCatalogsByDomain: { ai: ['gemma3:4b'], embedding: ['embeddinggemma:latest'] } }
        : { ok: false, error: { code: 'provider_not_configured', reason: 'ollama_connection_refused' } },
    });
    await sync(false);
    for (const domain of ['ai', 'embedding'] as const) {
      expect(useSettingsStore.getState().providerHealthByDomain[domain].ollama?.code).toBe('service_unreachable');
    }
    await sync(true);
    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai?.bindingId).toBe(ai.bindingId);
    expect(useSettingsStore.getState().capabilitySelectionByDomain.embedding?.bindingId).toBe(embedding.bindingId);
    expect(useSettingsStore.getState().capabilityBindingsById[embedding.bindingId].validation).toBe('valid');
  });

  it.each(['failed', 'throw'] as const)(
    'Ollama 刷新 %s 时保留目录、模型能力和两条正式选择',
    async failure => {
      const { ai, embedding } = seedRoutes();
      const logger = createMockLogger();
      const oldCapabilities =
        useSettingsStore.getState().aiModelCapabilitiesBySource;
      await syncProviderCatalogOnAuthenticated({
      forceByokCatalogRefresh: true,
        catalog: { aiProviders: [], sttProviders: [] },
        settings: useSettingsStore.getState(),
        getLatestSettings: useSettingsStore.getState,
        authenticatedUserId: null,
        notificationCenter: center,
        logger,
        resolveByokApiKey: async () => 'test-only-key',
        resolveByokCredentialId: async () => credential.credentialId,
        listProviderModels: async providerId => {
          if (providerId === 'ollama') {
            if (failure === 'throw') throw new Error('network unavailable');
            return { ok: false };
          }
          return { ok: true, modelCatalogsByDomain: { ai: ['qwen-plus'] } };
        },
      });
      const settings = useSettingsStore.getState();
      expect(settings.providerHealthByDomain.embedding.ollama).toMatchObject({ status: 'invalid', code: 'catalog_refresh_failed' });
      expect(settings.capabilityBindingsById[embedding.bindingId].validationReason).toBe('catalog_refresh_failed');
      expect(settings.capabilitySelectionByDomain.ai?.bindingId).toBe(
        ai.bindingId
      );
      expect(settings.capabilitySelectionByDomain.embedding?.bindingId).toBe(
        embedding.bindingId
      );
      expect(
        settings.capabilityModelCatalogs.embedding?.ollama?.byok?.[
          credentialKey
        ]
      ).toEqual(['embeddinggemma:latest']);
      expect(settings.aiModelCapabilitiesBySource.ollama).toEqual(
        oldCapabilities.ollama
      );
      const messages = center.getState().messages;
      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatchObject({
        code: 'retryable',
        reason: 'model_catalog_refresh_failed',
        capabilityContext: {
          domain: 'embedding',
          providerId: 'ollama',
          source: 'byok',
        },
        action: {
          id: 'open_settings',
          settingsTarget: {
            section: 'provider',
            domain: 'embedding',
            providerId: 'ollama',
          },
        },
      });
      expect(messages[0].message).toContain('Ollama');
      expect(messages[0].message).toContain('向量模型');
      expect(messages[0].message).toContain('保留');
      expect(messages[0].message).not.toContain('No available provider');
      expect(logger.warn).toHaveBeenCalledWith('byok.catalog.refresh.failed', {
        providerId: 'ollama',
        affectedDomains: ['embedding'],
        cachedCatalogPreserved: true,
      });
      expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(
        'test-only-key'
      );
    }
  );

  it('此前缓存已空时，临时刷新失败也不重复冒充配置失效', async () => {
    seedRoutes();
    useSettingsStore
      .getState()
      .setCapabilityModelCatalog('embedding', 'ollama', 'byok', [], credential);
    await syncProviderCatalogOnAuthenticated({
      forceByokCatalogRefresh: true,
      catalog: { aiProviders: [], sttProviders: [] },
      settings: useSettingsStore.getState(),
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: null,
      notificationCenter: center,
      resolveByokApiKey: async () => 'test-only-key',
      resolveByokCredentialId: async () => credential.credentialId,
      listProviderModels: async providerId =>
        providerId === 'ollama'
          ? { ok: false }
          : { ok: true, modelCatalogsByDomain: { ai: ['qwen-plus'] } },
    });
    expect(center.getState().messages).toHaveLength(1);
    expect(center.getState().messages[0].reason).toBe(
      'model_catalog_refresh_failed'
    );
  });

  it('没有选择 Ollama 能力时，后台目录失败不提示也不影响 DashScope', async () => {
    const { ai } = seedRoutes();
    useSettingsStore.getState().clearCapabilitySelection('embedding');
    await syncProviderCatalogOnAuthenticated({
      forceByokCatalogRefresh: true,
      catalog: { aiProviders: [], sttProviders: [] },
      settings: useSettingsStore.getState(),
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: null,
      notificationCenter: center,
      resolveByokApiKey: async () => 'test-only-key',
      resolveByokCredentialId: async () => credential.credentialId,
      listProviderModels: async providerId =>
        providerId === 'ollama'
          ? { ok: false }
          : { ok: true, modelCatalogsByDomain: { ai: ['qwen-plus'] } },
    });
    expect(center.getState().messages).toHaveLength(0);
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.ai?.bindingId
    ).toBe(ai.bindingId);
  });

  it('确定的鉴权失败保留缓存，但提示凭据配置而不是连接错误', async () => {
    seedRoutes();
    await syncProviderCatalogOnAuthenticated({
      forceByokCatalogRefresh: true,
      catalog: { aiProviders: [], sttProviders: [] },
      settings: useSettingsStore.getState(),
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: null,
      notificationCenter: center,
      resolveByokApiKey: async () => 'test-only-key',
      resolveByokCredentialId: async () => credential.credentialId,
      listProviderModels: async providerId =>
        providerId === 'aliyun'
          ? {
              ok: false,
              error: {
                code: 'provider_not_configured',
                message: 'private-error-key',
              },
            }
          : {
              ok: true,
              modelCatalogsByDomain: {
                ai: ['gemma3:4b'],
                embedding: ['embeddinggemma:latest'],
              },
            },
    });
    const messages = center.getState().messages;
    expect(messages).toHaveLength(1);
    expect(messages[0].code).toBe('provider_not_configured');
    expect(messages[0].capabilityContext?.providerId).toBe('aliyun');
    expect(messages[0].message).toContain('BYOK 凭据');
    expect(messages[0].message).not.toContain('private-error-key');
    expect(
      useSettingsStore.getState().capabilityModelCatalogs.ai?.aliyun?.byok?.[
        credentialKey
      ]
    ).toEqual(['qwen-plus']);
  });

  it('已确认目录不含选中模型时使用对应能力的中文设置提示', async () => {
    seedRoutes();
    useSettingsStore
      .getState()
      .setCapabilityModelCatalog('embedding', 'ollama', 'byok', [], credential);
    await syncProviderCatalogOnAuthenticated({
      forceByokCatalogRefresh: true,
      catalog: { aiProviders: [], sttProviders: [] },
      settings: useSettingsStore.getState(),
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: null,
      notificationCenter: center,
      resolveByokCredentialId: async () => credential.credentialId,
    });
    const messages = center.getState().messages;
    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain('向量模型');
    expect(messages[0].message).toContain('Ollama');
    expect(messages[0].action?.settingsTarget?.domain).toBe('embedding');
    expect(messages[0].message).not.toContain('No available provider');
  });

  it.each(['zh-CN', 'en'] as const)(
    '刷新通知遵循当前语言 %s 且按能力分别去重',
    async language => {
      await i18next.changeLanguage(language);
      for (const domain of ['ai', 'embedding'] as const) {
        const notification = mapErrorToNotification({
          source: 'ai',
          error: { code: 'retryable', reason: 'model_catalog_refresh_failed' },
          capabilityContext: {
            domain,
            providerId: 'ollama',
            providerDisplayName: 'Ollama',
            source: 'byok',
          },
        }).notification;
        expect(notification).not.toBeNull();
        center.notify(notification!);
        center.notify(notification!);
      }
      const messages = center.getState().messages;
      expect(messages).toHaveLength(2);
      for (const message of messages) {
        expect(message.message).toContain(
          language === 'zh-CN' ? '已保留' : 'unchanged'
        );
        expect(message.action?.settingsTarget?.domain).toBe(
          message.capabilityContext?.domain
        );
      }
    }
  );
});
