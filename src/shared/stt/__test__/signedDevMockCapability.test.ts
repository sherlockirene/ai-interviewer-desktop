import { afterEach, describe, expect, it, vi } from 'vitest';

describe('签名开发包的 STT Mock 能力', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('生产构建模式显式启用开发 Mock 时，能力目录包含 Mock 服务', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('ENABLE_DEV_STT_MOCK', '1');
    vi.resetModules();
    const { STT_PROVIDER_CAPABILITIES } = await import('../providerCapabilities');
    expect(STT_PROVIDER_CAPABILITIES['aliyun-stt-mock']?.services[0]?.serviceId).toBe('aliyun-streaming-mock');
    const { createAiCapabilityRuntime } = await import('preload/ai/aiCapabilityRuntime');
    const { createDevMockSttRuntimeRegistration, createDevMockSttStreamingAdapter } = await import('preload/ai/request/stt/devMockSttAdapter');
    const { createDevMockSttServerSessionFactory } = await import('preload/ai/request/stt/devMockSttServerSession');
    const mock = createDevMockSttRuntimeRegistration({
      /** 中文：签名开发包使用的 Mock 流式适配器。 */
      streamingAdapter: createDevMockSttStreamingAdapter(),
      /** 中文：注册时不触发网络请求的 Mock 计费会话工厂。 */
      serverSessionFactory: createDevMockSttServerSessionFactory({ reserveApiBaseUrl: 'http://localhost:8787', reserveAmount: 60, reserveExpiresInSeconds: 300 }),
    });
    const runtime = createAiCapabilityRuntime({ additionalProviderPackages: [{ providerId: mock.providerId, stt: mock.entry }] });
    expect(runtime.sttProviderRegistry.resolve({ providerId: 'aliyun-stt-mock', serviceId: 'aliyun-streaming-mock' })).toBeDefined();
  });

  it('生产构建未启用开发 Mock 时不暴露 Mock 能力', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('ENABLE_DEV_STT_MOCK', '0');
    vi.resetModules();
    const { STT_PROVIDER_CAPABILITIES } = await import('../providerCapabilities');
    expect(STT_PROVIDER_CAPABILITIES['aliyun-stt-mock']).toBeUndefined();
  });
});
