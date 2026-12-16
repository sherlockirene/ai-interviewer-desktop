/** 中文：TTS 账户目录必须按模型撤权，保留独立 BYOK/Local 路由。 */
import { describe, expect, it } from 'vitest';
import { createSettingsActions } from 'renderer/store/settings/settingsStore.actions';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import type { SettingsState } from 'renderer/store/settings/settingsStore.types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import { syncProviderCatalogOnAuthenticated } from '../providerCatalogSync';

const createStore = () => {
  let state = structuredClone(DEFAULT_SETTINGS) as SettingsState;
  const actions = createSettingsActions(updater => {
    const next = typeof updater === 'function' ? updater(state) : updater;
    state = { ...state, ...next };
  });
  state = { ...state, ...actions };
  return () => state;
};
const serverBinding = (modelId = 'qwen3-tts-flash') =>
  createCapabilityBinding({
    domain: 'tts',
    providerId: 'aliyun',
    serviceId: 'qwen-tts',
    source: 'server',
    modelId,
    validation: 'valid',
  });
const sync = async (
  getState: ReturnType<typeof createStore>,
  models?: string[]
) => {
  await syncProviderCatalogOnAuthenticated({
    settings: getState(),
    getLatestSettings: getState,
    authenticatedUserId: 'user-a',
    catalog: {
      aiProviders: [],
      sttProviders: [],
      providersByDomain: {
        ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        embedding: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
        stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        ...(models
          ? {
              tts: {
                providers: ['aliyun'],
                serverManagedProviders: ['aliyun'],
                providerConfigs: {
                  aliyun: { allowedModels: models, serviceIds: ['qwen-tts'] },
                },
              },
            }
          : {}),
      },
    },
  });
};

describe('TTS account catalog synchronization', () => {
  it('publishes only models supported by the installed TTS service without selecting a route', async () => {
    const getState = createStore();
    await sync(getState, [
      'qwen3-tts-flash',
      'qwen3-tts-flash-realtime',
      'cosyvoice-v3-flash',
      'qwen-plus',
    ]);
    expect(getState().serverManagedProvidersByDomain.tts).toEqual(['aliyun']);
    expect(
      getCapabilityModelCatalog({
        catalogs: getState().capabilityModelCatalogs,
        domain: 'tts',
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(['qwen3-tts-flash']);
    expect(Object.values(getState().capabilityBindingsById)).toContainEqual(
      serverBinding()
    );
    expect(getState().capabilitySelectionByDomain.tts ?? null).toBeNull();
  });

  it('revokes a removed model and its active selection without selecting another model', async () => {
    const getState = createStore();
    getState().setCapabilityRoute(serverBinding());
    await sync(getState, ['qwen3-tts-flash-2025-11-27']);
    expect(
      getState().capabilityBindingsById[serverBinding().bindingId]
    ).toBeUndefined();
    expect(getState().capabilitySelectionByDomain.tts ?? null).toBeNull();
  });

  it.each(['byok', 'local'] as const)(
    'missing optional TTS catalog clears Server only and preserves %s selection',
    async source => {
      const getState = createStore();
      const ownBinding = createCapabilityBinding({
        domain: 'tts',
        providerId: source === 'local' ? 'local-kokoro' : 'aliyun',
        serviceId: source === 'local' ? 'kokoro-v1_1' : 'qwen-tts',
        source,
        modelId: source === 'local' ? 'kokoro-v1_1' : 'qwen3-tts-flash',
        ...(source === 'byok'
          ? { secretsProfileId: 'default', credentialId: 'existing-key' }
          : {}),
        validation: 'valid',
      });
      getState().setCapabilityRoute(serverBinding());
      getState().setCapabilityModelCatalog('tts', 'aliyun', 'server', [
        'qwen3-tts-flash',
      ]);
      getState().setDomainServerManagedProviders('tts', ['aliyun']);
      getState().setCapabilityRoute(ownBinding);
      await sync(getState);
      expect(getState().serverManagedProvidersByDomain.tts).toEqual([]);
      expect(
        getState().capabilityBindingsById[serverBinding().bindingId]
      ).toBeUndefined();
      expect(getState().capabilityBindingsById[ownBinding.bindingId]).toEqual(
        ownBinding
      );
      expect(getState().capabilitySelectionByDomain.tts?.bindingId).toBe(
        ownBinding.bindingId
      );
      expect(
        getCapabilityModelCatalog({
          catalogs: getState().capabilityModelCatalogs,
          domain: 'tts',
          providerId: 'aliyun',
          source: 'server',
        })
      ).toEqual([]);
    }
  );
});
