import { describe, expect, it, vi } from 'vitest';

import type { SttAudioInput } from 'shared/stt/types';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttServiceDefinition,
  SttServiceResolver,
} from 'preload/ai/request/stt/sttProviderRegistry';
import { testSttProviderRegistry } from 'preload/ai/request/__test__/testkit/sttProviderRegistry.testkit';

const executeSttTranscriptionMock = vi.hoisted(() => vi.fn());
const resolveSttExecutionServiceMock = vi.hoisted(() => vi.fn());

vi.mock('preload/ai/request/stt/sttTranscriptionExecution', () => ({
  executeSttTranscription: executeSttTranscriptionMock,
}));

vi.mock('preload/ai/request/stt/sttExecutionServiceResolver', () => ({
  resolveSttExecutionService: resolveSttExecutionServiceMock,
}));

resolveSttExecutionServiceMock.mockImplementation(
  (
    /** 中文：测试使用的冻结 STT 路由引用。 */
    route: Pick<SttCapabilityRoute, 'providerId' | 'serviceId'>,
    /** 中文：测试注入的 STT Service Registry。 */
    registry: SttServiceResolver
  ): SttServiceDefinition =>
    registry.resolve({
      providerId: route.providerId,
      serviceId: route.serviceId,
    })
);

import { createSttBatchClient } from '../../infra/client';

const audio: SttAudioInput = {
  /** 中文：测试用的最小 WAV 输入，验证 timeout 只在公共接线层传递。 */
  audio: new Uint8Array([1, 2, 3]),
  /** 中文：测试输入的采样格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：批处理客户端当前统一接收 WAV。 */
  mimeType: 'audio/wav',
  /** 中文：测试音频来自设备侧。 */
  source: 'device',
};

const route: SttCapabilityRoute = {
  /** 中文：测试路由属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：测试使用 OpenAI 兼容的云端 Provider。 */
  providerId: 'openai',
  /** 中文：测试使用 OpenAI 当前窗口服务。 */
  serviceId: 'openai-window',
  /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：测试使用用户直连，不触发 Server 计费。 */
  source: 'byok',
  /** 中文：测试使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：超时测试冻结设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：测试使用的 Whisper 模型。 */
  model: 'whisper-1',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:openai:byok:whisper-1',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
};

describe('createSttBatchClient timeout wiring', () => {
  it('未显式配置时也把统一 STT 超时预算交给公共执行核心', async () => {
    executeSttTranscriptionMock.mockResolvedValueOnce({
      /** 中文：模拟公共 STT 执行核心返回的统一领域结果。 */
      value: { text: 'ok' },
    });

    const client = createSttBatchClient({
      /** 中文：客户端只消费设置层冻结的路由快照。 */
      executionRoute: route,
      /** 中文：超时测试显式注入运行时 Registry。 */
      registry: testSttProviderRegistry,
      /** 中文：控制面参数在 BYOK 测试中不参与执行。 */
      reserveApiBaseUrl: 'http://control-plane.example',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(audio)).resolves.toEqual({ text: 'ok' });
    expect(executeSttTranscriptionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        /** 中文：默认预算必须由公共 STT 接线统一注入。 */
        timeoutMs: 30_000,
      }),
      expect.anything()
    );
  });

  it('显式配置的 STT 超时预算覆盖默认值', async () => {
    executeSttTranscriptionMock.mockResolvedValueOnce({
      /** 中文：模拟一次成功的公共 STT 执行结果。 */
      value: { text: 'ok' },
    });

    const client = createSttBatchClient({
      /** 中文：显式配置仍使用同一个冻结路由。 */
      executionRoute: route,
      /** 中文：自定义超时测试显式注入运行时 Registry。 */
      registry: testSttProviderRegistry,
      reserveApiBaseUrl: 'http://control-plane.example',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
      /** 中文：测试业务侧可按需要缩短公共请求预算。 */
      timeoutMs: 1_500,
    });

    await expect(client.transcribe(audio)).resolves.toEqual({ text: 'ok' });
    expect(executeSttTranscriptionMock).toHaveBeenCalledWith(
      expect.objectContaining({ timeoutMs: 1_500 }),
      expect.anything()
    );
  });

  it('Batch 入口拒绝 streaming Service，避免长连接误走单次请求链', () => {
    const streamingRoute: SttCapabilityRoute = {
      ...route,
      /** 中文：测试路由故意声明云端长连接执行形态。 */
      serviceId: 'future-stream',
      executionKind: 'streaming',
      source: 'server',
    };
    const serverExecutionFactory = {
      /** 中文：如果边界校验缺失，该工厂会被错误调用。 */
      providerId: 'openai',
      create: vi.fn(),
    };
    const streamingService: SttServiceDefinition = {
      /** 中文：模拟长连接服务归属 OpenAI Provider。 */
      providerId: 'openai',
      /** 中文：模拟一个尚未接入真实厂商的长连接 Service。 */
      serviceId: 'future-stream',
      /** 中文：该测试 Service 故意声明 streaming 执行形态。 */
      executionKind: 'streaming',
      /** 中文：模拟 Server 长连接只允许平台来源。 */
      supportedSources: ['server'],
      /** 中文：模拟按会话时长计费的服务声明。 */
      serverBillingKind: 'per_session_duration',
      /** 中文：能力描述与注册 Service 身份保持一致。 */
      capability: {
        serviceId: 'future-stream',
        executionKind: 'streaming',
        supportedSources: ['server'],
        supportedModes: ['continuous_stream'],
        serverBillingKind: 'per_session_duration',
        /** 中文：该测试只验证实时长连接，保存音频默认复用公共链。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_session_duration',
        },
        textNormalization: {
          partialTextIsCumulative: true,
          finalTextIsCumulative: true,
        },
      },
      /** 中文：Batch 边界校验前不应打开该长连接适配器。 */
      streamingAdapter: {
        providerId: 'openai',
        open: vi.fn(),
      },
      serverExecutionFactory,
    };
    const registry: SttServiceResolver = {
      /** 中文：模拟 Registry 返回一个长连接 Service。 */
      resolve: vi.fn(() => streamingService),
    };

    expect(() =>
      createSttBatchClient({
        /** 中文：Batch 端口只应接收 unary Service。 */
        executionRoute: streamingRoute,
        registry,
        reserveApiBaseUrl: 'http://control-plane.example',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      })
    ).toThrow(
      'STT batch client only supports unary services: openai:future-stream'
    );
    expect(serverExecutionFactory.create).not.toHaveBeenCalled();
  });
});
