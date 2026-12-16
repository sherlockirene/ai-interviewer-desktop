// 正式 Store/Registry 边界只读取 TTS 选择及该 Binding 精确模型目录。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

import { getSelectedTtsCapabilityRoute } from '../selectedTtsCapabilityRoute';

const deps = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, keys: [] as string[], localModels: { prompted: true, models: [] as Array<{ model: { id: string; capability: string; version: string }; phase: string; downloadedBytes: number; runtimeReady: boolean }> } }));
vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: { getState: () => deps.settings },
}));
vi.mock('../capabilityAvailability', () => ({
  getRuntimeCapabilityAvailabilitySnapshot: () => ({ ttsServiceKeys: deps.keys }),
}));
vi.mock('renderer/application/runtime/bootstrap/localModelsRuntime', () => ({
  getLocalModelsRuntime: () => ({ getState: () => deps.localModels as never }),
}));
const binding = (source: 'byok' | 'server' = 'byok') => createCapabilityBinding({
  domain: 'tts', providerId: 'aliyun', serviceId: 'qwen-tts', source,
  modelId: 'qwen3-tts-flash', validation: 'valid',
  ...(source === 'byok' ? { secretsProfileId: 'profile', credentialId: 'key1' } : {}),
});
const select = (value: CapabilityBinding) => {
  deps.settings.capabilitySelectionByDomain = { tts: { domain: 'tts', bindingId: value.bindingId } };
  deps.settings.capabilityBindingsById = { [value.bindingId]: value };
};
beforeEach(() => {
  deps.keys = ['aliyun:qwen-tts', 'local-kokoro:kokoro-v1_1'];
  deps.settings = {
    capabilitySelectionByDomain: {}, capabilityBindingsById: {},
    capabilityModelCatalogs: { tts: { aliyun: {
      byok: { [createCapabilityCredentialKey({ secretsProfileId: 'profile', credentialId: 'key1' })]: ['qwen3-tts-flash'] },
      server: ['qwen3-tts-flash'],
    } } },
    providerConfigs: {}, serverManagedProvidersByDomain: { tts: ['aliyun'] },
    ttsVoiceByService: { [JSON.stringify(['aliyun', 'qwen-tts'])]: 'Ethan' },
  };
  deps.localModels = {
    prompted: true,
    models: [{
      model: { id: 'local-kokoro', capability: 'tts', version: 'v1.1-zh-fp32' },
      phase: 'ready',
      downloadedBytes: 1,
      runtimeReady: true,
    }],
  };
});
describe('selected TTS route', () => {
  it('未选择且资源就绪时默认 Local，资源缺失时不可用', async () => {
    const get = getSelectedTtsCapabilityRoute;
    const result = get({ 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } });
    expect(result.status === 'available' && result.route.source).toBe('local');
    expect(get({}).status).toBe('unavailable');
  });
  it('删除中的本地资源不能再生成 TTS 执行路由', async () => {
    deps.localModels.models[0] = {
      ...deps.localModels.models[0],
      phase: 'deleting',
    };
    const result = getSelectedTtsCapabilityRoute({
      'local-kokoro:kokoro-v1_1': {
        ready: true,
        resourceVersion: 'v1.1-zh-fp32',
      },
    });
    expect(result.status).toBe('unavailable');
  });
  it('读取精确 BYOK 目录和地区地址，不读取文本模型或其他凭据目录', async () => {
    const get = getSelectedTtsCapabilityRoute;
    select(binding());
    deps.settings.providerConfigs = { aliyun: { baseUrl: 'https://dashscope-intl.aliyuncs.com/api/v1' } };
    expect(get({})).toMatchObject({ status: 'available', route: {
      model: 'qwen3-tts-flash', voiceId: 'Ethan', credentialId: 'key1',
      baseUrl: 'https://dashscope-intl.aliyuncs.com/api/v1',
    } });
    select({ ...binding(), credentialId: 'missing' });
    expect(get({ 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } }).status).toBe('unavailable');
  });
  it('Server 使用账户目录且受授权控制，撤销后不默认 Local', async () => {
    const get = getSelectedTtsCapabilityRoute;
    select(binding('server'));
    expect(get({})).toMatchObject({ status: 'available', route: { source: 'server' } });
    deps.settings.serverManagedProvidersByDomain = { tts: [] };
    expect(get({ 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } }).status).toBe('unavailable');
  });
  it('拒绝失效 Binding 和运行时未注册的服务', async () => {
    const get = getSelectedTtsCapabilityRoute;
    select(binding());
    deps.keys = [];
    expect(get({ 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } }).status).toBe('unavailable');
    deps.keys = ['local-kokoro:kokoro-v1_1'];
    deps.settings.capabilityBindingsById = {};
    expect(get({ 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } }).status).toBe('unavailable');
  });
});
