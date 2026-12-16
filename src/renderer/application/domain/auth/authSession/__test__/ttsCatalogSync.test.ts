/** 中文：任意已安装 TTS 服务的 Server 同步与撤权边界。 */
import { expect, it } from 'vitest';
import { createSettingsActions } from 'renderer/store/settings/settingsStore.actions';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import type { SettingsState } from 'renderer/store/settings/settingsStore.types';
import type { TtsServiceCapability } from 'shared/tts/providerCapabilities';
import { syncTtsProviderCatalog } from '../catalogSync/ttsCatalogSync';
/** 中文：无厂商命名规则的已安装服务声明。 */
const service: TtsServiceCapability = {
  providerId: 'voice-only',
  serviceId: 'speech',
  displayName: 'Voice Only',
  sources: ['server', 'byok'],
  modelIdPattern: '^speech-v1$',
  defaultVoiceId: 'neutral',
  voices: [{ id: 'neutral', label: 'Neutral' }],
};
/** 中文：非 TTS 能力目录保持为空，防止测试借用其他能力配置。 */
const emptyDomain = {
  providers: [],
  serverManagedProviders: [],
  providerConfigs: {},
};
const setup = () => {
  let state = structuredClone(DEFAULT_SETTINGS) as SettingsState;
  const actions = createSettingsActions(updater => {
    state = {
      ...state,
      ...(typeof updater === 'function' ? updater(state) : updater),
    };
  });
  state = { ...state, ...actions };
  return {
    getState: () => state,
    sync: (
      services: readonly TtsServiceCapability[] = [service],
      ids: string[] = ['speech'],
      models: string[] = ['speech-v1']
    ) =>
      syncTtsProviderCatalog({
        settings: state,
        getLatestSettings: () => state,
        serviceCapabilities: services,
        catalog: {
          aiProviders: [],
          sttProviders: [],
          providersByDomain: {
            ai: emptyDomain,
            embedding: emptyDomain,
            stt: emptyDomain,
            ocr: emptyDomain,
            tts: {
              providers: ['voice-only'],
              serverManagedProviders: ['voice-only'],
              providerConfigs: {
                'voice-only': { allowedModels: models, serviceIds: ids },
              },
            },
          },
        },
      }),
  };
};
it('发布新服务目录并保留刷新前已选中的有效 Binding', () => {
  const { sync, getState } = setup();
  sync();
  expect(getState().serverManagedProvidersByDomain.tts).toEqual(['voice-only']);
  const binding = Object.values(getState().capabilityBindingsById).find(
    item => item.providerId === 'voice-only'
  )!;
  expect(binding).toMatchObject({
    serviceId: 'speech',
    modelId: 'speech-v1',
    source: 'server',
  });
  getState().setCapabilityRoute(binding);
  sync();
  expect(getState().capabilitySelectionByDomain.tts?.bindingId).toBe(
    binding.bindingId
  );
  sync([service], [], []);
  expect(getState().capabilitySelectionByDomain.tts ?? null).toBeNull();
  expect(getState().serverManagedProvidersByDomain.tts).toEqual([]);
});
it.each(['unknown', 'missing', 'model', 'source', 'ambiguous'])(
  '拒绝 %s 服务身份或模型',
  kind => {
    const { sync, getState } = setup();
    const services =
      kind === 'unknown'
        ? []
        : kind === 'source'
          ? [{ ...service, sources: ['byok'] as const }]
          : kind === 'ambiguous'
            ? [service, { ...service, serviceId: 'other' }]
            : [service];
    sync(
      services,
      kind === 'missing'
        ? []
        : kind === 'ambiguous'
          ? ['speech', 'other']
          : ['speech'],
      kind === 'model' ? ['unsupported'] : ['speech-v1']
    );
    expect(getState().serverManagedProvidersByDomain.tts).toEqual([]);
    expect(
      Object.values(getState().capabilityBindingsById).filter(
        item => item.source === 'server'
      )
    ).toEqual([]);
  }
);
