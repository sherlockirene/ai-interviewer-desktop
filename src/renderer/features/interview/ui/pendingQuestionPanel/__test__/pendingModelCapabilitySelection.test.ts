// 验证输入控件使用任务实际模型与对应服务地址的能力。
import { afterEach, expect, it } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { readPendingModelCapabilities } from '../usePendingModelCapabilities';

const original = useSettingsStore.getState();
afterEach(() => useSettingsStore.setState(original, true));
it('DeepSeek Pro 不支持图片时禁用直接发送图片', () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'c', modelId: 'deepseek-v4-pro', validation: 'valid' });
  const key = createCapabilityCredentialKey({ secretsProfileId: 'p', credentialId: 'c' });
  useSettingsStore.setState(state => ({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByTask: { ...state.capabilitySelectionByTask, 'interview-answer': { domain: 'ai', bindingId: binding.bindingId, modelId: 'deepseek-v4-pro' } }, aiModelCapabilitiesBySource: { deepseek: { byok: { [key]: { 'deepseek-flash': { inputModalities: ['text', 'image'] }, 'deepseek-v4-pro': { inputModalities: ['text'] } } } } } }));
  expect(readPendingModelCapabilities()).toMatchObject({ selectedAiModel: 'deepseek-v4-pro', directImageSupported: false });
});
it('忽略来自旧服务地址的图片能力快照', () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'c', modelId: 'custom-model', validation: 'valid' });
  const key = createCapabilityCredentialKey({ secretsProfileId: 'p', credentialId: 'c' });
  useSettingsStore.setState(state => ({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByTask: { ...state.capabilitySelectionByTask, 'interview-answer': { domain: 'ai', bindingId: binding.bindingId } }, providerConfigs: { ...state.providerConfigs, deepseek: { baseUrl: 'https://new.example', model: 'custom-model' } }, aiModelCapabilitiesBySource: { deepseek: { byok: { [key]: { 'custom-model': { inputModalities: ['text', 'image'], discoveredAtEndpoint: 'https://old.example' } } } } } }));
  expect(readPendingModelCapabilities().directImageSupported).toBe(false);
});
