// 中文：应用启动时按冻结凭据补齐缺失的云端模型目录。
import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import { waitForAuthStartupHydration } from './authRuntime';
import { reportCapabilitySelectionFailure } from './notificationRuntime';

/** 无论登录状态，只为缺失目录的明确凭据请求云端模型列表。 */
export async function runStartupModelCatalogSync(): Promise<void> {
  await waitForAuthStartupHydration();
  const settings = useSettingsStore.getState();
  const api = typeof window === 'undefined' ? undefined : window.App?.byokSecrets;
  if (!api?.resolveAiRuntimeCredential) return;
  const groups = new Map<string, typeof settings.capabilityBindingsById[string]>();
  for (const binding of Object.values(settings.capabilityBindingsById)) {
    if (!['ai', 'embedding', 'tts'].includes(binding.domain) || binding.providerId === 'ollama' || binding.source !== 'byok' || !binding.credentialId || !binding.secretsProfileId) continue;
    const manifest = resolveBuiltinAiProviderManifest(binding.providerId);
    if (!manifest?.validationAdapter.listModels?.supported) continue;
    const credential = { credentialId: binding.credentialId, secretsProfileId: binding.secretsProfileId };
    if (getCapabilityModelCatalog({ catalogs: settings.capabilityModelCatalogs, domain: binding.domain, providerId: binding.providerId, source: 'byok', credential }) !== undefined) continue;
    groups.set(JSON.stringify([binding.providerId, credential.secretsProfileId, credential.credentialId]), binding);
  }
  const facade = new PreloadSettingsValidationFacade();
  for (const binding of groups.values()) {
    const credentialId = binding.credentialId;
    const secretsProfileId = binding.secretsProfileId;
    if (!credentialId || !secretsProfileId) continue;
    const baseUrl = settings.providerConfigs[binding.providerId]?.baseUrl ?? resolveBuiltinAiProviderManifest(binding.providerId)?.runtimeDefaults?.baseUrl ?? '';
    try {
      const resolved = await api.resolveAiRuntimeCredential(binding.providerId, credentialId, baseUrl, secretsProfileId);
      if (!resolved) continue;
      const result = await facade.listProviderModels(binding.providerId, { providerConfigs: { [binding.providerId]: { apiKey: resolved.apiKey, baseUrl: resolved.baseUrl || baseUrl, model: '' } } });
      if (!result.ok || !result.modelCatalogsByDomain) {
        if (settings.capabilitySelectionByDomain[binding.domain]?.bindingId === binding.bindingId)
          reportCapabilitySelectionFailure({ domain: binding.domain, providerId: binding.providerId, serviceId: binding.serviceId, source: 'byok', reason: 'model_catalog_refresh_failed' });
        continue;
      }
      const latest = useSettingsStore.getState();
      const current = latest.capabilityBindingsById[binding.bindingId];
      if (!current || current.credentialId !== credentialId || current.secretsProfileId !== secretsProfileId || (latest.providerConfigs[binding.providerId]?.baseUrl ?? baseUrl) !== baseUrl) continue;
      for (const domain of ['ai', 'embedding', 'tts'] as const) {
        const models = result.modelCatalogsByDomain[domain];
        if (models !== undefined) latest.setCapabilityModelCatalog(domain, binding.providerId, 'byok', models, { credentialId, secretsProfileId });
      }
    } catch {
      if (settings.capabilitySelectionByDomain[binding.domain]?.bindingId === binding.bindingId)
        reportCapabilitySelectionFailure({ domain: binding.domain, providerId: binding.providerId, serviceId: binding.serviceId, source: 'byok', reason: 'model_catalog_refresh_failed' });
    }
  }
}
