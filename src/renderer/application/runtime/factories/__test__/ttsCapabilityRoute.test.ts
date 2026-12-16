/** 中文：TTS 路由独立于文本模型，显式云端配置失败不偷偷降级。 */
import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveTtsExecutionRoute } from '../ttsCapabilityRoute';

const binding = createCapabilityBinding({
  domain: 'tts',
  providerId: 'aliyun',
  serviceId: 'qwen-tts',
  source: 'byok',
  modelId: 'qwen3-tts-flash',
  secretsProfileId: 'profile-a',
  credentialId: 'key-a',
  validation: 'valid',
});
const input = () => ({
  selection: { domain: 'tts' as const, bindingId: binding.bindingId },
  binding,
  runtimeServiceKeys: ['aliyun:qwen-tts', 'local-kokoro:kokoro-v1_1'],
  localStatusByService: { 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } },
  availableModels: ['qwen3-tts-flash'],
  serverManagedProviders: ['aliyun'],
  providerBaseUrl: 'https://dashscope.aliyuncs.com/api/v1',
  voiceByService: { [JSON.stringify(['aliyun', 'qwen-tts'])]: 'Ethan' },
});

describe('TTS route settings boundary', () => {
  it('freezes the exact model, voice and credential without using text settings', () => {
    const result = resolveTtsExecutionRoute(input());
    expect(result.status).toBe('available');
    if (result.status !== 'available') return;
    expect(result.route).toMatchObject({
      domain: 'tts',
      model: 'qwen3-tts-flash',
      credentialId: 'key-a',
      secretsProfileId: 'profile-a',
      voiceId: 'Ethan',
      source: 'byok',
    });
    expect(Object.isFrozen(result.route)).toBe(true);
    const next = resolveTtsExecutionRoute({ ...input(), voiceByService: {} });
    expect(next.status === 'available' && next.route.selectionKey).not.toBe(
      result.route.selectionKey
    );
  });

  it('defaults to Local only with no explicit selection and ready installed assets', () => {
    const result = resolveTtsExecutionRoute({
      ...input(),
      selection: null,
      binding: null,
    });
    expect(result.status === 'available' && result.route).toMatchObject({
      providerId: 'local-kokoro',
      source: 'local',
      model: 'kokoro-v1_1',
      voiceId: '3',
    });
    expect(
      resolveTtsExecutionRoute({
        ...input(),
        selection: null,
        binding: null,
        localStatusByService: {},
      }).status
    ).toBe('unavailable');
  });

  it.each([
    { runtimeServiceKeys: [] },
    { availableModels: [] },
    { binding: { ...binding, validation: 'invalid' as const } },
    { binding: { ...binding, credentialId: undefined } },
    { selection: { domain: 'tts' as const, bindingId: 'stale' } },
  ])(
    'rejects an invalid explicit cloud choice without Local fallback: %j',
    patch => {
      expect(resolveTtsExecutionRoute({ ...input(), ...patch }).status).toBe(
        'unavailable'
      );
    }
  );

  it('requires both the account allowlist and exact model catalog for Server', () => {
    const server = createCapabilityBinding({
      ...binding,
      source: 'server',
      secretsProfileId: undefined,
      credentialId: undefined,
    });
    const snapshot = {
      ...input(),
      binding: server,
      selection: { domain: 'tts' as const, bindingId: server.bindingId },
    };
    expect(resolveTtsExecutionRoute(snapshot).status).toBe('available');
    expect(
      resolveTtsExecutionRoute({ ...snapshot, serverManagedProviders: [] })
        .status
    ).toBe('unavailable');
    expect(
      resolveTtsExecutionRoute({ ...snapshot, availableModels: undefined })
        .status
    ).toBe('unavailable');
  });
});
