// 中文：Ollama 启动目录写回现有缓存，不改变用户选中的服务和模型。
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import type { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

/** 只发布当前冻结配置返回的目录；失败和过期结果不清空缓存。 */
export function publishOllamaStartupCatalog(input: { settings: ReturnType<typeof useSettingsStore.getState>; binding: CapabilityBinding; model: string; baseUrl: string; result: { ok: boolean; modelCatalogsByDomain?: ModelCatalogsByDomain } }): void {
  const { settings, binding, result } = input;
  if (!result.ok || !result.modelCatalogsByDomain || binding.source !== 'byok' || !binding.credentialId || !binding.secretsProfileId) return;
  const selection = settings.capabilitySelectionByDomain[binding.domain];
  const actual = selection && settings.capabilityBindingsById[selection.bindingId];
  const baseUrl = settings.providerConfigs.ollama?.baseUrl ?? resolveBuiltinAiProviderManifest('ollama')?.runtimeDefaults?.baseUrl;
  if (!actual || actual.bindingId !== binding.bindingId || (selection?.modelId ?? actual.modelId) !== input.model || baseUrl !== input.baseUrl) return;
  const credential = { secretsProfileId: binding.secretsProfileId, credentialId: binding.credentialId };
  for (const domain of ['ai', 'embedding', 'tts'] as const) {
    const models = result.modelCatalogsByDomain[domain];
    if (models !== undefined) settings.setCapabilityModelCatalog(domain, 'ollama', 'byok', models, credential);
  }
}
