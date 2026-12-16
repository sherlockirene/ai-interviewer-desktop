import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

const fixtures = vi.hoisted(() => ({ state: {} as any, notify: vi.fn(), probe: vi.fn(), subscribe: vi.fn(() => () => {}) }));
vi.mock('renderer/store/settings/useSettingsStore', () => ({ useSettingsStore: { getState: () => fixtures.state, subscribe: fixtures.subscribe } }));
vi.mock('renderer/application/runtime/factories/memoryDependencyProbe', () => ({ probeOllamaEmbedding: fixtures.probe }));
vi.mock('renderer/facade/domain/SettingsFacade', () => ({ PreloadSettingsValidationFacade: class {} }));
vi.mock('../notificationRuntime', () => ({ reportCapabilitySelectionFailure: fixtures.notify }));
import { startCapabilityHealthRuntime } from '../capabilityHealthRuntime';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
const binding = (domain: 'ai' | 'embedding', providerId: string, modelId: string) => createCapabilityBinding({ domain, providerId, serviceId: domain, source: 'byok', secretsProfileId: 'p', credentialId: 'key', modelId, validation: 'valid' });
const enableApi = () => vi.stubGlobal('window', { App: { byokSecrets: { resolveAiRuntimeCredential: vi.fn() } } });

describe('capability health runtime', () => {
  it('启动不探测云服务，Ollama 只在启动时查询一次而不定时保活', async () => {
    vi.useFakeTimers();
    const cloud = binding('ai', 'deepseek', 'chat'); const local = binding('embedding', 'ollama', 'embed');
    fixtures.state = { capabilityFallbackEnabled: false, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: cloud.bindingId }, embedding: { domain: 'embedding', bindingId: local.bindingId } }, capabilityBindingsById: { [cloud.bindingId]: cloud, [local.bindingId]: local }, providerConfigs: { deepseek: { baseUrl: 'https://api.deepseek.com' }, ollama: { baseUrl: 'http://localhost:11434' } } };
    fixtures.probe.mockResolvedValue('ok'); enableApi();
    const stop = startCapabilityHealthRuntime();
    await vi.advanceTimersByTimeAsync(95_000);
    expect(fixtures.probe).toHaveBeenCalledTimes(1);
    expect(fixtures.probe).toHaveBeenCalledWith(expect.objectContaining({ providerId: 'ollama' }), expect.anything());
    stop();
  });
  it('首选云服务及云备用服务均不发起启动探测', async () => {
    const cloud = binding('ai', 'deepseek', 'chat');
    fixtures.state = { capabilityFallbackEnabled: true, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: cloud.bindingId } }, capabilityBindingsById: { [cloud.bindingId]: cloud }, providerConfigs: { deepseek: { baseUrl: 'https://api.deepseek.com' } } };
    fixtures.probe.mockResolvedValue('ok'); enableApi();
    const stop = startCapabilityHealthRuntime();
    await Promise.resolve();
    expect(fixtures.probe).not.toHaveBeenCalled();
    stop();
  });
  it('不相关的绑定更新不会再次探测本地服务', async () => {
    const local = binding('ai', 'ollama', 'gemma');
    fixtures.state = { capabilityFallbackEnabled: false, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: local.bindingId } }, capabilityBindingsById: { [local.bindingId]: local }, providerConfigs: { ollama: { baseUrl: 'http://localhost:11434' } } };
    fixtures.probe.mockResolvedValue('ok'); enableApi();
    const stop = startCapabilityHealthRuntime();
    await vi.waitFor(() => expect(fixtures.probe).toHaveBeenCalledTimes(1));
    const previous = fixtures.state;
    fixtures.state = { ...previous, capabilityBindingsById: { ...previous.capabilityBindingsById } };
    const calls = fixtures.subscribe.mock.calls as unknown as [(state: unknown, previous: unknown) => void][];
    calls.at(-1)![0](fixtures.state, previous);
    await Promise.resolve();
    expect(fixtures.probe).toHaveBeenCalledTimes(1);
    stop();
  });
  it('本地文本和向量模型故障分别通知且不改首选', async () => {
    const ai = binding('ai', 'ollama', 'gemma'); const embedding = binding('embedding', 'ollama', 'nomic');
    const selections = { ai: { domain: 'ai', bindingId: ai.bindingId }, embedding: { domain: 'embedding', bindingId: embedding.bindingId } };
    fixtures.state = { capabilityFallbackEnabled: false, capabilitySelectionByDomain: selections, capabilityBindingsById: { [ai.bindingId]: ai, [embedding.bindingId]: embedding }, providerConfigs: { ollama: { baseUrl: 'http://localhost:11434' } } };
    fixtures.probe.mockResolvedValue('service_unavailable'); enableApi();
    const stop = startCapabilityHealthRuntime();
    await vi.waitFor(() => expect(fixtures.notify).toHaveBeenCalledTimes(2));
    expect(fixtures.notify).toHaveBeenCalledWith(expect.objectContaining({ domain: 'ai', providerId: 'ollama' }));
    expect(fixtures.notify).toHaveBeenCalledWith(expect.objectContaining({ domain: 'embedding', providerId: 'ollama' }));
    expect(fixtures.state.capabilitySelectionByDomain).toEqual(selections);
    stop();
  });
});
