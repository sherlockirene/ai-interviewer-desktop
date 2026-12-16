import { afterEach, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
vi.mock('../authRuntime', () => ({ waitForAuthStartupHydration: vi.fn().mockResolvedValue(undefined) }));
import { runStartupModelCatalogSync } from '../modelCatalogStartup';

const original = useSettingsStore.getState();
afterEach(() => { useSettingsStore.setState(original, true); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('未登录、无缓存时启动按凭据获取云模型目录', async () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'startup-key', modelId: 'deepseek-chat', validation: 'valid' });
  useSettingsStore.setState(state => ({ capabilitySelectionByDomain: { ...state.capabilitySelectionByDomain, ai: { domain: 'ai', bindingId: binding.bindingId } }, capabilityBindingsById: { [binding.bindingId]: binding }, capabilityModelCatalogs: {}, availableProvidersByDomain: { ...state.availableProvidersByDomain, ai: ['deepseek'] }, providerConfigs: { ...state.providerConfigs, deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' } } }));
  vi.stubGlobal('window', { App: { byokSecrets: { resolveAiRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: 'fixture', baseUrl: 'https://api.deepseek.com' }) } } });
  const list = vi.spyOn(PreloadSettingsValidationFacade.prototype, 'listProviderModels').mockResolvedValue({ ok: true, models: ['deepseek-chat'], modelCatalogsByDomain: { ai: ['deepseek-chat'] } });
  await runStartupModelCatalogSync();
  expect(list).toHaveBeenCalledTimes(1);
  expect(useSettingsStore.getState().capabilityModelCatalogs.ai?.deepseek?.byok).toBeDefined();
});
