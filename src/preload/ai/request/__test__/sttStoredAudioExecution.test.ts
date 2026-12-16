import { describe, expect, it, vi } from 'vitest';

import type { MeteredControlPlane } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { SttFileTranscriptionRequest } from 'shared/stt/fileTranscription';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import type { SttServiceDefinition } from '../stt/sttProviderRegistry';
import type { SttStoredAudioProviderAdapter } from '../stt/sttProviderAdapter';
import { executeSttStoredAudioTranscription } from '../stt/sttStoredAudioExecution';

const createRequest = (): SttFileTranscriptionRequest => ({
  /** 中文：保存音频请求的稳定身份，用于公共计费幂等。 */
  requestId: 'stored-audio-request-1',
  /** 中文：同一面试会话内的保存音频并发隔离键。 */
  scopeKey: 'interview-session-1',
  /** 中文：测试保存音频的绝对路径引用。 */
  storageRef: '/recordings/question-1.wav',
  /** 中文：设置层冻结的云端 Provider 文件路由。 */
  route: {
    domain: 'stt',
    providerId: 'future-cloud-stt',
    serviceId: 'future-cloud-file',
    executionKind: 'unary',
    mode: 'sentence_window_commit',
    audioSource: 'recording',
    source: 'server',
    model: 'future-model',
    selectionKey: 'future-cloud-stt:server:future-model',
    fallbackReason: null,
  },
});

const createControlPlane = () => {
  const authorize = {
    egressTicket: 'ticket-1',
    nonce: 'nonce-1',
    expiresAt: '2099-01-01T00:00:00.000Z',
    providerAuth: { delivery: 'none' as const },
  };
  const controlPlane: MeteredControlPlane = {
    reserve: vi.fn().mockResolvedValue({
      usageIntentId: 'intent-1',
      traceId: 'trace-1',
    }),
    authorize: vi.fn().mockResolvedValue(authorize),
    report: vi.fn().mockResolvedValue({ ok: true }),
    settle: vi.fn().mockResolvedValue({ ok: true }),
    cancel: vi.fn().mockResolvedValue({ ok: true }),
  };
  return { authorize, controlPlane };
};

describe('executeSttStoredAudioTranscription', () => {
  it('把云端原生文件接口接入公共计费生命周期', async () => {
    const request = createRequest();
    const adapter: SttStoredAudioProviderAdapter = {
      /** 中文：测试 Provider 原生文件协议适配器，不包含计费和业务逻辑。 */
      providerId: 'future-cloud-stt',
      transcribe: vi.fn().mockResolvedValue({
        value: {
          requestId: request.requestId,
          text: '完整的云端文件转写结果',
        },
        providerRequestId: 'provider-request-1',
        usage: { seconds: 4 },
        finishReason: 'succeeded',
      }),
    };
    const { authorize, controlPlane } = createControlPlane();
    const descriptor = {
      domain: 'stt' as const,
      providerType: 'STT',
      providerId: 'future-cloud-stt',
      operation: 'transcribe_file',
      model: 'future-model',
      mode: 'direct' as const,
      isServerManaged: true,
      reserve: {
        usageUnit: 'request',
        usageQuantity: 1,
        idempotencyKeyPrefix: 'stt-file-reserve',
      },
      authorize: { requestDigest: 'digest-1' },
    };
    const serverFactory = {
      /** 中文：测试工厂只装配公共控制面，不创建绕过生命周期的请求客户端。 */
      providerId: 'future-cloud-stt',
      create: vi.fn(() => ({ descriptor, controlPlane })),
    };
    const service: SttServiceDefinition = {
      providerId: 'future-cloud-stt',
      serviceId: 'future-cloud-file',
      executionKind: 'unary',
      supportedSources: ['server'],
      serverBillingKind: 'per_request',
      capability: {
        ...getSttServiceCapability('tencent-asr', 'tencent-sentence'),
        serviceId: 'future-cloud-file',
        supportedSources: ['server'],
        serverBillingKind: 'per_request',
        storedAudio: {
          /** 中文：该 Service 选择厂商原生文件接口。 */
          executionKind: 'provider_native',
          /** 中文：厂商文件接口按请求进入 Server 计费。 */
          serverBillingKind: 'per_request',
        },
      },
      adapter: { providerId: 'future-cloud-stt', transcribe: vi.fn() },
      storedAudioAdapter: adapter,
      storedAudioServerExecutionFactory: serverFactory,
    };
    const registry = {
      /** 中文：执行层只通过冻结 Provider + Service 路由解析实现。 */
      resolve: vi.fn(() => service),
    };

    const result = await executeSttStoredAudioTranscription(request, {
      registry,
      controlPlaneClient: undefined,
      reserveApiBaseUrl: 'http://control-plane.example',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    expect(result.value.text).toBe('完整的云端文件转写结果');
    expect(serverFactory.create).toHaveBeenCalledOnce();
    expect(authorize).toBeDefined();
    expect(adapter.transcribe).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ requestId: request.requestId }),
        context: expect.objectContaining({
          source: 'server',
          providerId: 'future-cloud-stt',
          authorize: expect.any(Object),
        }),
        signal: expect.any(AbortSignal),
      })
    );
    expect(controlPlane.reserve).toHaveBeenCalledOnce();
    expect(controlPlane.authorize).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(controlPlane.report).toHaveBeenCalledOnce();
      expect(controlPlane.settle).toHaveBeenCalledOnce();
    });
  });

  it('本地原生文件识别不进入 Server 计费生命周期', async () => {
    const request = {
      ...createRequest(),
      /** 中文：本地 Provider 不读取 Server 控制面。 */
      route: {
        ...createRequest().route,
        providerId: 'macos',
        serviceId: 'macos-native',
        executionKind: 'local_session' as const,
        source: 'local' as const,
        selectionKey: 'macos:local:macos-native',
      },
    };
    const adapter: SttStoredAudioProviderAdapter = {
      /** 中文：本地文件适配器只负责原生协议，不负责计费。 */
      providerId: 'macos',
      transcribe: vi.fn().mockResolvedValue({
        value: { requestId: request.requestId, text: '本地转写结果' },
        providerRequestId: 'macos-request-1',
        finishReason: 'succeeded',
      }),
    };
    const { controlPlane } = createControlPlane();
    const service: SttServiceDefinition = {
      providerId: 'macos',
      serviceId: 'macos-native',
      executionKind: 'local_session',
      supportedSources: ['local'],
      serverBillingKind: null,
      capability: getSttServiceCapability('macos', 'macos-native'),
      storedAudioAdapter: adapter,
    };

    const result = await executeSttStoredAudioTranscription(request, {
      /** 中文：文件执行只解析冻结的本地 Service。 */
      registry: { resolve: vi.fn(() => service) },
      /** 中文：即使调用方持有控制面，也不能被本地 Route 使用。 */
      controlPlaneClient: undefined,
    });

    expect(result.value.text).toBe('本地转写结果');
    expect(adapter.transcribe).toHaveBeenCalledOnce();
    expect(controlPlane.reserve).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
    expect(controlPlane.report).not.toHaveBeenCalled();
    expect(controlPlane.settle).not.toHaveBeenCalled();
  });

  it('Server 原生文件缺少计费工厂时在 Provider 调用前失败', async () => {
    const request = createRequest();
    const adapter: SttStoredAudioProviderAdapter = {
      /** 中文：该适配器故意存在，验证失败不是来自协议缺失。 */
      providerId: 'future-cloud-stt',
      transcribe: vi.fn().mockResolvedValue({
        value: { requestId: request.requestId, text: '不应被交付' },
        finishReason: 'succeeded',
      }),
    };
    const { controlPlane } = createControlPlane();
    const service: SttServiceDefinition = {
      providerId: 'future-cloud-stt',
      serviceId: 'future-cloud-file',
      executionKind: 'unary',
      supportedSources: ['server'],
      serverBillingKind: 'per_request',
      capability: {
        ...getSttServiceCapability('tencent-asr', 'tencent-sentence'),
        serviceId: 'future-cloud-file',
        supportedSources: ['server'],
        serverBillingKind: 'per_request',
        storedAudio: {
          /** 中文：能力明确要求 Provider 原生文件协议。 */
          executionKind: 'provider_native',
          /** 中文：Server 文件请求必须声明自己的按次计费粒度。 */
          serverBillingKind: 'per_request',
        },
      },
      adapter: { providerId: 'future-cloud-stt', transcribe: vi.fn() },
      storedAudioAdapter: adapter,
    };

    await expect(
      executeSttStoredAudioTranscription(request, {
        /** 中文：故意省略保存音频 Server 计费工厂。 */
        registry: { resolve: vi.fn(() => service) },
        controlPlaneClient: undefined,
      })
    ).rejects.toThrow(
      'STT service has no provider-native stored audio server execution factory'
    );
    expect(adapter.transcribe).not.toHaveBeenCalled();
    expect(controlPlane.reserve).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
  });
});
