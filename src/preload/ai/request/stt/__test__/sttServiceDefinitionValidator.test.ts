import { describe, expect, it, vi } from 'vitest';
import type { SttProviderAdapter } from '../sttProviderAdapter';
import type { SttStoredAudioProviderAdapter } from '../sttProviderAdapter';
import type { SttServiceDefinition } from '../sttProviderRegistry';
import { validateSttServiceDefinition } from '../sttServiceDefinitionValidator';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';

const createAdapter = (
  /** 中文：测试适配器对应的 Provider 标识。 */
  providerId: string
): SttProviderAdapter => ({
  providerId,
  transcribe: vi.fn(),
});

const createStoredAudioAdapter = (
  /** 中文：测试保存音频适配器归属的 Provider 标识。 */
  providerId: string
): SttStoredAudioProviderAdapter => ({
  providerId,
  transcribe: vi.fn(),
});

const createValidService = (): SttServiceDefinition => ({
  /** 中文：测试 Service 归属的 Provider 标识。 */
  providerId: 'openai',
  /** 中文：测试 Service 的稳定标识。 */
  serviceId: 'openai-window',
  /** 中文：测试 Service 使用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：测试 Service 允许 BYOK 来源。 */
  supportedSources: ['byok'],
  /** 中文：BYOK Service 不进入 Server 计费。 */
  serverBillingKind: null,
  /** 中文：能力元数据与 Service 身份保持一致。 */
  capability: getSttServiceCapability('openai', 'openai-window'),
  /** 中文：适配器与 Service 归属同一 Provider。 */
  adapter: createAdapter('openai'),
});

describe('validateSttServiceDefinition', () => {
  it('接受完整且一致的 Service 定义', () => {
    expect(() =>
      validateSttServiceDefinition(createValidService(), 'openai', 'openai-window')
    ).not.toThrow();
  });

  it('拒绝能力元数据与 Service 执行形态不一致的定义', () => {
    const service = createValidService();

    expect(() =>
      validateSttServiceDefinition(
        {
          ...service,
          /** 中文：故意制造 Service 与能力描述的执行形态不一致。 */
          executionKind: 'streaming',
        },
        'openai',
        'openai-window'
      )
    ).toThrow('STT service capability execution mismatch: openai:openai-window');
  });

  it('拒绝适配器归属不同 Provider 的定义', () => {
    const service = createValidService();

    expect(() =>
      validateSttServiceDefinition(
        {
          ...service,
          /** 中文：故意把适配器绑定到另一个 Provider。 */
          adapter: createAdapter('tencent-asr'),
        },
        'openai',
        'openai-window'
      )
    ).toThrow('STT service adapter mismatch: openai:openai-window');
  });

  it('允许云端 unary Service 注册 Provider 原生保存音频适配器', () => {
    expect(() =>
      validateSttServiceDefinition(
        {
          ...createValidService(),
          /** 中文：云端文件接口属于 Service 的协议适配，不应受实时执行形态限制。 */
          capability: {
            ...getSttServiceCapability('openai', 'openai-window'),
            /** 中文：该测试 Service 声明使用 Provider 原生文件协议。 */
            storedAudio: {
              executionKind: 'provider_native',
              serverBillingKind: null,
            },
          },
          storedAudioAdapter: createStoredAudioAdapter('openai'),
        },
        'openai',
        'openai-window'
      )
    ).not.toThrow();
  });

  it('拒绝声明 Provider 原生保存音频却缺少文件适配器的 Service', () => {
    const service = createValidService();

    expect(() =>
      validateSttServiceDefinition(
        {
          ...service,
          /** 中文：故意声明原生文件协议但不提供对应 Adapter。 */
          capability: {
            ...service.capability,
            storedAudio: {
              executionKind: 'provider_native',
              serverBillingKind: null,
            },
          },
        },
        'openai',
        'openai-window'
      )
    ).toThrow(
      'STT provider-native stored audio service requires adapter: openai:openai-window'
    );
  });

  it('拒绝云端 Provider 原生文件能力缺少公共计费工厂', () => {
    const service = createValidService();
    const capability = {
      ...service.capability,
      supportedSources: ['server'] as const,
      serverBillingKind: 'per_request' as const,
      storedAudio: {
        /** 中文：测试 Service 选择厂商原生文件接口。 */
        executionKind: 'provider_native' as const,
        /** 中文：云端文件请求必须声明独立的按次计费粒度。 */
        serverBillingKind: 'per_request' as const,
      },
    };

    expect(() =>
      validateSttServiceDefinition(
        {
          ...service,
          supportedSources: ['server'],
          serverBillingKind: 'per_request',
          capability,
          storedAudioAdapter: createStoredAudioAdapter('openai'),
          /** 中文：普通 unary Server 工厂已提供，单独验证文件工厂缺失。 */
          serverExecutionFactory: {
            providerId: 'openai',
            create: vi.fn() as never,
          },
        },
        'openai',
        'openai-window'
      )
    ).toThrow(
      'STT server provider-native stored audio service requires execution factory: openai:openai-window'
    );
  });
});
