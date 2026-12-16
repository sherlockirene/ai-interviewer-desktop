/** 中文：能力装配必须以实际 Adapter 为准，独立于其他能力的健康状态。 */
import { describe, expect, it } from 'vitest';
import { createAiCapabilityRuntime } from '../../../aiCapabilityRuntime';
import { createTtsProviderRegistry } from '../ttsProviderRegistry';
import type { TtsProviderAdapter } from '../ttsProviderAdapter';
import type { TtsServiceCapability } from 'shared/tts/providerCapabilities';

const adapter: TtsProviderAdapter = {
  providerId: 'voice-only',
  serviceId: 'speech',
  validate: () => undefined,
  synthesize: async () => ({
    value: { bytes: new ArrayBuffer(44), mimeType: 'audio/wav' },
  }),
};

// 中文：测试用服务声明与纯 TTS Adapter 共用一组 Provider/Service 身份。
const serviceCapability: TtsServiceCapability = {
  providerId: 'voice-only',
  serviceId: 'speech',
  displayName: 'Voice Only',
  sources: ['byok'],
  modelIdPattern: '^voice-v1$',
  defaultVoiceId: 'default',
  voices: [{ id: 'default', label: 'Default' }],
};

describe('TTS registry and composition root', () => {
  it('assembles Local speech independently of cloud credentials and LLM registrations', () => {
    const runtime = createAiCapabilityRuntime();
    expect(
      runtime.ttsProviderRegistry.has({
        providerId: 'local-kokoro',
        serviceId: 'kokoro-v1_1',
      })
    ).toBe(true);
    expect(runtime.llmProviderRegistry.has('local-kokoro')).toBe(false);
  });
  it('rejects duplicate service registrations', () => {
    expect(() =>
      createTtsProviderRegistry([adapter, adapter], [serviceCapability])
    ).toThrow();
  });
  it('rejects an adapter without a matching service declaration', () => {
    expect(() => createTtsProviderRegistry([adapter], [])).toThrow();
  });
  it('rejects a declared service without a registered adapter', () => {
    expect(() => createTtsProviderRegistry([], [serviceCapability])).toThrow();
  });
  it('requires additional TTS services to be declared at the composition root', () => {
    expect(() =>
      createAiCapabilityRuntime({
        additionalProviderPackages: [
          { providerId: 'voice-only', tts: [adapter] },
        ],
      })
    ).toThrow();
  });
  it('registers TTS independently without making an LLM provider executable', () => {
    const runtime = createAiCapabilityRuntime({
      additionalProviderPackages: [
        { providerId: 'voice-only', tts: [adapter] },
      ],
      additionalTtsServiceCapabilities: [serviceCapability],
    });
    expect(
      runtime.ttsProviderRegistry?.has({
        providerId: 'voice-only',
        serviceId: 'speech',
      })
    ).toBe(true);
    expect(runtime.llmProviderRegistry.has('voice-only')).toBe(false);
    expect(
      runtime.ttsProviderRegistry?.has({
        providerId: 'aliyun',
        serviceId: 'qwen-tts',
      })
    ).toBe(true);
  });
});
