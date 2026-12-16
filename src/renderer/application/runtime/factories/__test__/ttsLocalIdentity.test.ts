/** 中文：不同本地服务及模型版本不得共享部署就绪状态。 */
import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveTtsExecutionRoute } from '../ttsCapabilityRoute';

const service = {
  providerId: 'local-second', serviceId: 'second-v1', displayName: 'Second',
  sources: ['local'] as const, modelIdPattern: '^second-v1$',
  fixedModel: 'second-v1', resourceVersion: 'v2', defaultVoiceId: 'voice',
  voices: [{ id: 'voice', label: 'Voice' }],
};
const binding = createCapabilityBinding({ domain: 'tts', providerId: service.providerId,
  serviceId: service.serviceId, source: 'local', modelId: service.fixedModel, validation: 'valid' });
const resolve = (statuses: Record<string, { ready: boolean; resourceVersion: string }>) =>
  resolveTtsExecutionRoute({ selection: { domain: 'tts', bindingId: binding.bindingId }, binding,
    runtimeServiceKeys: ['local-second:second-v1'], localStatusByService: statuses,
    serverManagedProviders: [], providerBaseUrl: '', voiceByService: {}, serviceCapabilities: [service] });
describe('Local TTS resource identity', () => {
  it('allows the exact ready service and resource version', () => {
    expect(resolve({ 'local-second:second-v1': { ready: true, resourceVersion: 'v2' } }).status).toBe('available');
  });
  it('rejects another provider readiness and an old resource version', () => {
    expect(resolve({ 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v2' } }).status).toBe('unavailable');
    expect(resolve({ 'local-second:second-v1': { ready: true, resourceVersion: 'v1' } }).status).toBe('unavailable');
  });
  it('invalidates the route when the resource becomes unavailable', () => {
    expect(resolve({ 'local-second:second-v1': { ready: false, resourceVersion: 'v2' } }).status).toBe('unavailable');
  });
});
