// @vitest-environment jsdom
// 中文：实际 Store、凭据 Facade 和补查结果的接线验证。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { startModelCapabilityRuntime, retrySelectedModelCapabilities, modelCapabilityDiscoveryStore } from '../modelCapabilityRuntime';

let stop: (() => void) | undefined;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const credential = { secretsProfileId: 'fixture', credentialId: 'credential' };
const binding = (source: 'byok' | 'server' = 'byok') => createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source, modelId: 'local-model', validation: 'valid', ...credential });
afterEach(() => { stop?.(); stop = undefined; useSettingsStore.setState(DEFAULT_SETTINGS); vi.restoreAllMocks(); });

describe('模型能力运行时', () => {
  it('启动和切换模型不自动发出能力探测，用户手动重试才请求', async () => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useSettingsStore.getState().setCapabilityRoute(binding());
    const validate = vi.fn().mockResolvedValue({ ok: true, modelCapabilities: { 'local-model': { inputModalities: ['text'] } } });
    Object.defineProperty(window, 'App', { configurable: true, value: { ai: { validateProviderModel: validate }, byokSecrets: { resolveAiRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: '', baseUrl: 'http://fixture' }) } } });
    stop = startModelCapabilityRuntime();
    await flush();
    expect(validate).not.toHaveBeenCalled();
    await retrySelectedModelCapabilities();
    expect(validate).toHaveBeenCalledTimes(1);
  });
  it('安全存储中的实际地址变化后不能继续借用旧地址能力', async () => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useSettingsStore.getState().setCapabilityRoute(binding());
    useSettingsStore.setState({ aiModelCapabilitiesBySource: { ollama: { byok: { [createCapabilityCredentialKey(credential)]: {
      'local-model': { discoveredAtEndpoint: 'http://old', inputModalities: ['text', 'image'], reasoning: { supported: false } },
    } } } } });
    Object.defineProperty(window, 'App', { configurable: true, value: { ai: { validateProviderModel: vi.fn().mockResolvedValue({ ok: false }) }, byokSecrets: { resolveAiRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: '', baseUrl: 'http://new' }) } } });
    stop = startModelCapabilityRuntime();
    await retrySelectedModelCapabilities();
    expect(useSettingsStore.getState().aiModelCapabilitiesBySource.ollama?.byok?.[createCapabilityCredentialKey(credential)]?.['local-model']).toBeUndefined();
    expect(modelCapabilityDiscoveryStore.getState().status).toBe('error');
  });
  it('手动补查精确凭据并写入原来源，重复 Store 更新不联网', async () => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useSettingsStore.getState().setCapabilityRoute(binding());
    const resolve = vi.fn().mockResolvedValue({ apiKey: '', baseUrl: 'http://fixture' });
    const validate = vi.fn().mockResolvedValue({ ok: true, modelCapabilities: { 'local-model': { inputModalities: ['text', 'image'], reasoning: { supported: false } } } });
    Object.defineProperty(window, 'App', { configurable: true, value: { ai: { validateProviderModel: validate }, byokSecrets: { resolveAiRuntimeCredential: resolve } } });
    stop = startModelCapabilityRuntime();
    await flush();
    await retrySelectedModelCapabilities();
    expect(resolve).toHaveBeenCalledWith('ollama', 'credential', expect.any(String), 'fixture');
    expect(validate).toHaveBeenCalledWith('ollama', expect.objectContaining({ providerConfigs: { ollama: { apiKey: '', baseUrl: 'http://fixture', model: 'local-model' } } }));
    const saved = useSettingsStore.getState().aiModelCapabilitiesBySource.ollama?.byok?.[createCapabilityCredentialKey(credential)];
    expect(saved?.['local-model']?.inputModalities).toContain('image');
    useSettingsStore.setState({ aiDefaultReasoning: { mode: 'enabled' } });
    await flush();
    expect(validate).toHaveBeenCalledOnce();
    expect(modelCapabilityDiscoveryStore.getState().status).toBe('ready');
  });
  it('Server 不读取本地凭据，失败后可重试且不清空已有快照', async () => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useSettingsStore.getState().setCapabilityRoute(binding('server'));
    const resolve = vi.fn().mockResolvedValue({ apiKey: '', baseUrl: 'http://fixture' });
    const validate = vi.fn().mockResolvedValue({ ok: false });
    Object.defineProperty(window, 'App', { configurable: true, value: { ai: { validateProviderModel: validate }, byokSecrets: { resolveAiRuntimeCredential: resolve } } });
    stop = startModelCapabilityRuntime();
    await flush();
    expect(resolve).not.toHaveBeenCalled();
    useSettingsStore.getState().setCapabilityRoute(binding());
    await flush();
    await retrySelectedModelCapabilities();
    expect(modelCapabilityDiscoveryStore.getState().status).toBe('error');
    validate.mockResolvedValue({ ok: true, modelCapabilities: { 'local-model': { inputModalities: ['text'] } } });
    await retrySelectedModelCapabilities();
    expect(modelCapabilityDiscoveryStore.getState().status).toBe('ready');
    expect(validate).toHaveBeenCalledTimes(2);
  });
});
