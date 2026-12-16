/** 中文：TTS 账户目录只发布可执行模型，撤权不影响 BYOK/Local，也不自动改选。 */
import type { AuthProviderCatalogSnapshot } from 'shared/auth/types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  TTS_SERVICE_CAPABILITIES,
  type TtsServiceCapability,
  supportsTtsModel,
} from 'shared/tts/providerCapabilities';
import type { SettingsStore } from '../syncProviderCatalogTypes';

/** 中文：同步 Server 模型与 Binding；旧服务端缺第五域等同于未授权。 */
export const syncTtsProviderCatalog = (input: {
  /** 中文：后端返回的账户能力、服务身份与模型授权快照。 */
  catalog: AuthProviderCatalogSnapshot;
  /** 中文：复用正式设置动作发布目录和撤销失效绑定。 */
  settings: SettingsStore;
  /** 中文：每次动作后读取最新选择，避免同步使用过期状态。 */
  getLatestSettings: () => SettingsStore;
  /** 中文：本次安装的 TTS 服务声明；默认来自正式 Provider Manifest。 */
  serviceCapabilities?: readonly TtsServiceCapability[];
}): void => {
  const { settings, catalog, getLatestSettings } = input;
  const domainCatalog = catalog.providersByDomain?.tts;
  const services = input.serviceCapabilities ?? TTS_SERVICE_CAPABILITIES;
  /** 中文：只包含前后端共同认可且模型唯一对应服务的可执行 Binding。 */
  const bindings = [
    ...new Set(domainCatalog?.serverManagedProviders ?? []),
  ].flatMap(providerId => {
    const config = domainCatalog?.providerConfigs[providerId];
    if (!domainCatalog?.providers.includes(providerId) || !config) return [];
    const installed = services.filter(
      service =>
        service.providerId === providerId &&
        service.sources.includes('server') &&
        config.serviceIds?.includes(service.serviceId)
    );
    return [...new Set(config.allowedModels ?? [])].flatMap(modelId => {
      const matching = installed.filter(service =>
        supportsTtsModel(service, modelId)
      );
      if (matching.length !== 1) return [];
      return [
        createCapabilityBinding({
          domain: 'tts',
          providerId,
          serviceId: matching[0].serviceId,
          source: 'server',
          modelId,
          validation: 'valid',
        }),
      ];
    });
  });
  const providers = [...new Set(bindings.map(binding => binding.providerId))];
  const declaredIds = new Set(bindings.map(binding => binding.bindingId));
  const previous = getLatestSettings();
  const stale = Object.values(previous.capabilityBindingsById)
    .filter(
      binding =>
        binding.domain === 'tts' &&
        binding.source === 'server' &&
        !declaredIds.has(binding.bindingId)
    )
    .map(binding => binding.bindingId);
  if (stale.length) settings.removeCapabilityBindingsById(stale);
  const previousProviders = new Set([
    ...(previous.serverManagedProvidersByDomain.tts ?? []),
    ...Object.keys(previous.capabilityModelCatalogs?.tts ?? {}),
  ]);
  for (const providerId of previousProviders) {
    if (!providers.includes(providerId))
      settings.setCapabilityModelCatalog('tts', providerId, 'server', []);
  }
  for (const providerId of providers) {
    settings.setCapabilityModelCatalog('tts', providerId, 'server', [
      ...new Set(
        bindings
          .filter(binding => binding.providerId === providerId)
          .map(binding => binding.modelId ?? '')
      ),
    ]);
  }
  for (const binding of bindings) settings.upsertCapabilityBinding(binding);
  const ownProviders = Object.values(getLatestSettings().capabilityBindingsById)
    .filter(binding => binding.domain === 'tts' && binding.source !== 'server')
    .map(binding => binding.providerId);
  settings.setDomainServerManagedProviders('tts', providers);
  settings.setDomainAvailableProviders('tts', [
    ...new Set([...ownProviders, ...providers]),
  ]);
};
