import { describe, expect, it, vi } from 'vitest';
import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';
import { getSttProviderCapability } from 'shared/stt/providerCapabilities';
import type { SttProviderCapability } from 'shared/stt/providerCapabilities';
import type { SttAudioInput, SttTranscript } from 'shared/stt/types';
import { createSttProviderRegistry } from '../stt/sttProviderRegistry';
import type {
  SttProviderAdapter,
  SttProviderSession,
  SttStreamingProviderAdapter,
} from '../stt/sttProviderAdapter';
import { executeSttSession } from '../stt/sttSessionExecution';
import {
  executeSttTranscription,
  type SttExecutionRequest,
} from '../stt/sttTranscriptionExecution';
import type { SttProviderResult } from '../stt/sttExecutionTypes';
import { createSttExecutionSelectionKey } from '../stt/sttExecutionTypes';

const audio: SttAudioInput = {
  /** 中文：测试用的最小音频字节，验证公共层不改写领域输入。 */
  audio: new Uint8Array([1, 2, 3]),
  /** 中文：测试音频的采样格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：当前 STT 公共输入统一使用 WAV。 */
  mimeType: 'audio/wav',
  /** 中文：测试音频来自设备输入。 */
  source: 'device',
};

const transcript: SttTranscript = {
  /** 中文：Provider 归一化后的转写文本。 */
  text: 'hello',
  /** 中文：测试结果没有时间片段。 */
  segments: [],
  /** 中文：领域结果创建时间。 */
  createdAt: 1_000,
  /** 中文：结果继承音频来源。 */
  source: 'device',
};

const createRequest = (
  /** 中文：本次 STT 请求采用的执行模式和阶段。 */
  input: Pick<SttExecutionRequest, 'mode' | 'operation' | 'requestId'>
): SttExecutionRequest => ({
  ...input,
  /** 中文：测试固定选择的 Provider 路由；不从设置 Store 读取。 */
  route: {
    domain: 'stt',
    providerId: 'openai',
    /** 中文：测试请求显式选择 OpenAI 当前窗口 Service。 */
    serviceId: 'openai-window',
    /** 中文：OpenAI 当前窗口 Service 使用单次执行形态。 */
    executionKind: 'unary',
    /** 中文：测试请求冻结调用方声明的音频调度模式。 */
    mode: input.mode,
    /** 中文：测试请求冻结设备音频来源。 */
    audioSource: 'audio_device',
    source: 'byok',
    model: 'whisper-1',
    selectionKey: createSttExecutionSelectionKey(
      'openai',
      'byok',
      'whisper-1',
      'openai-window'
    ),
    fallbackReason: null,
    providerConfig: {
      apiKey: 'test-key',
      baseUrl: 'https://provider.example/v1',
    },
  },
  /** 中文：本次请求交给 Provider Adapter 的音频输入。 */
  audio,
  /** 中文：两个测试请求属于同一会话，但请求身份不同。 */
  scopeKey: 'interview-session-1',
});

const createAdapter = (
  /** 中文：记录 Provider Adapter 实际收到的公共请求。 */
  calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]>,
  /** 中文：测试适配器归属的 Provider 标识。 */
  providerId = 'openai'
): SttProviderAdapter => ({
  /** 中文：测试适配器模拟 OpenAI STT。 */
  providerId,
  transcribe: vi.fn(async input => {
    calls.push(input);
    return {
      /** 中文：适配器只返回归一化领域结果，不返回业务页面状态。 */
      value: transcript,
      providerRequestId: input.request.requestId,
      usage: { seconds: 1 },
    };
  }),
});

const createStreamingAdapter = (
  /** 中文：测试长连接适配器归属的 Provider 标识。 */
  providerId: string,
  /** 中文：Provider 会话累计但未放入 stop 结果的用量快照。 */
  usage?: SttProviderResult['usage']
): SttStreamingProviderAdapter => {
  const session: SttProviderSession = {
    /** 中文：双 Service 测试不实际发送音频。 */
    sendAudio: vi.fn(),
    /** 中文：双 Service 测试不实际停止长连接。 */
    stop: vi.fn().mockResolvedValue({ value: transcript }),
    ...(usage !== undefined ? { getUsage: () => usage } : {}),
    /** 中文：双 Service 测试不实际取消长连接。 */
    cancel: vi.fn().mockResolvedValue(undefined),
    /** 中文：双 Service 测试只验证会话端口存在。 */
    onEvent: vi.fn(() => () => undefined),
  };
  return {
    /** 中文：测试适配器归属双 Service Provider。 */
    providerId,
    /** 中文：测试适配器打开一个长连接会话。 */
    open: vi.fn(async () => session),
  };
};

const createRegistry = (
  /** 中文：测试注册描述绑定的 STT 协议适配器。 */
  adapter: SttProviderAdapter,
  /** 中文：测试注册描述声明的模式能力。 */
  capability: SttProviderCapability = getSttProviderCapability('openai')
) =>
  createSttProviderRegistry([
    {
      /** 中文：测试 Provider 的唯一注册标识。 */
      providerId: adapter.providerId,
      /** 中文：测试 Registry 显式注册当前 Adapter 对应的单次 Service。 */
      services: [
        {
          /** 中文：Service 与测试 Adapter 属于同一 Provider。 */
          providerId: adapter.providerId,
          /** 中文：测试 Adapter 使用 OpenAI 当前窗口服务标识。 */
          serviceId: 'openai-window',
          /** 中文：测试 Adapter 使用单次执行形态。 */
          executionKind: 'unary',
          /** 中文：测试服务允许 BYOK 来源。 */
          supportedSources: ['byok', 'server'],
          /** 中文：测试服务按请求进入 Server 计费，便于验证公共生命周期。 */
          serverBillingKind: 'per_request',
          /** 中文：测试服务复用 Provider 的单项能力并扩展 Server 来源。 */
          capability: {
            ...capability.services[0],
            serverBillingKind: 'per_request',
            supportedSources: ['byok', 'server'],
            /** 中文：测试保存音频 Server 请求同样按次进入公共计费。 */
            storedAudio: {
              ...capability.services[0].storedAudio,
              serverBillingKind: 'per_request',
            },
            /** 中文：测试服务沿用 Provider 首项 Service 声明的模式集合。 */
            supportedModes: capability.services[0]?.supportedModes ?? [],
          },
          /** 中文：测试服务绑定调用方提供的协议 Adapter。 */
          adapter,
          /** 中文：测试服务声明 Server 执行工厂，满足 Server 路由的装配契约。 */
          serverExecutionFactory: {
            /** 中文：测试 Server 工厂与 Service 归属同一 Provider。 */
            providerId: adapter.providerId,
            /** 中文：测试工厂返回最小的公共执行依赖替身。 */
            create: vi.fn(() => ({}) as never),
          },
        },
      ],
    },
  ]);

const serverDescriptor: MeteredOperationDescriptor = {
  /** 中文：测试 Server STT 计费能力域。 */
  domain: 'stt',
  /** 中文：测试控制面登记的能力类型。 */
  providerType: 'STT',
  /** 中文：本次测试选择的 Provider。 */
  providerId: 'openai',
  /** 中文：Server 模式下的 STT 操作名称。 */
  operation: 'transcribe_final',
  /** 中文：本次测试选择的模型。 */
  model: 'whisper-1',
  /** 中文：Provider 出站请求由 Server 控制面授权。 */
  mode: 'server',
  /** 中文：本次请求必须经过平台计费生命周期。 */
  isServerManaged: true,
  reserve: {
    /** 中文：STT Server 请求按秒预留用量。 */
    usageUnit: 'second',
    usageQuantity: 1,
    /** 中文：测试请求幂等键前缀。 */
    idempotencyKeyPrefix: 'stt-reserve',
  },
  authorize: {
    /** 中文：测试请求摘要。 */
    requestDigest: 'stt-request-digest',
  },
};

const createControlPlane = (): MeteredControlPlane => ({
  /** 中文：模拟控制面预留、授权、上报、结算和取消接口。 */
  reserve: vi.fn(async () => ({
    usageIntentId: 'stt-intent-1',
    traceId: 'stt-trace-1',
  })),
  authorize: vi.fn(async () => ({
    egressTicket: 'ticket-1',
    nonce: 'nonce-1',
    expiresAt: new Date(Date.now() + 30_000).toISOString(),
    providerAuth: {
      delivery: 'headers' as const,
      headers: { Authorization: 'Bearer server-ticket' },
    },
  })),
  report: vi.fn(async () => ({ ok: true })),
  settle: vi.fn(async () => ({ ok: true })),
  cancel: vi.fn(async () => ({ ok: true })),
});

describe('STT capability execution', () => {
  it('长占用和按次模式共用同一个公共执行入口', async () => {
    const calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]> = [];
    const adapter = createAdapter(calls);
    const registry = createRegistry(adapter, {
      ...getSttProviderCapability('openai'),
      services: [
        {
          ...getSttProviderCapability('openai').services[0]!,
          /** 中文：测试一个 Provider 同时声明两种公共 STT 模式。 */
          supportedModes: ['continuous_stream', 'sentence_window_commit'],
        },
      ],
    });

    const continuousResult = await executeSttTranscription(
      createRequest({
        requestId: 'stt-partial-1',
        mode: 'continuous_stream',
        operation: 'partial',
      }),
      { registry }
    );
    const sentenceResult = await executeSttTranscription(
      createRequest({
        requestId: 'stt-commit-1',
        mode: 'sentence_window_commit',
        operation: 'commit',
      }),
      { registry }
    );

    expect(calls).toHaveLength(2);
    expect(calls.map(call => [call.request.mode, call.request.operation])).toEqual([
      ['continuous_stream', 'partial'],
      ['sentence_window_commit', 'commit'],
    ]);
    expect(calls[0]?.request.audio).not.toBe(audio);
    expect(calls[1]?.request.audio).not.toBe(audio);
    expect(calls[0]?.request.audio.audioSource).toBe('audio_device');
    expect(calls[1]?.request.audio.audioSource).toBe('audio_device');
    expect(continuousResult.value).toBe(transcript);
    expect(sentenceResult.value).toBe(transcript);
  });

  it('拒绝音频输入与冻结 Route 来源不一致，避免跨来源串用', async () => {
    const calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]> = [];
    const adapter = createAdapter(calls);
    const registry = createRegistry(adapter);
    const request = createRequest({
      requestId: 'stt-source-mismatch',
      mode: 'continuous_stream',
      operation: 'final',
    });
    request.audio = { ...request.audio, audioSource: 'system_audio' };

    await expect(executeSttTranscription(request, { registry })).rejects.toThrow(
      'STT audio source mismatch'
    );
    expect(adapter.transcribe).not.toHaveBeenCalled();
  });

  it('路由指定的 STT Service 未注册时返回统一配置错误', async () => {
    const request = createRequest({
      requestId: 'stt-service-not-registered',
      mode: 'continuous_stream',
      operation: 'final',
    });

    await expect(
      executeSttTranscription(request, {
        /** 中文：空 Registry 模拟运行时缺少对应 STT Adapter。 */
        registry: createSttProviderRegistry([]),
      })
    ).rejects.toMatchObject({
      /** 中文：能力装配失败必须进入统一错误映射，而不是暴露裸 Error。 */
      code: 'provider_not_configured',
      reason: 'stt_service_not_registered',
    });
  });

  it('公共执行根据冻结的 serviceId 选择对应 Adapter，不使用 Provider 默认 Adapter', async () => {
    const unaryAdapter = createAdapter([], 'dual-provider');
    const streamingAdapter = createStreamingAdapter('dual-provider');
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试双 Service Provider 的唯一归属标识。 */
        providerId: 'dual-provider',
        /** 中文：两个服务绑定不同 Adapter，验证执行选择不能只看 Provider。 */
        services: [
          {
            /** 中文：按次服务归属双 Service Provider。 */
            providerId: 'dual-provider',
            /** 中文：按次服务的稳定标识。 */
            serviceId: 'single-sentence',
            /** 中文：按次服务使用单次执行形态。 */
            executionKind: 'unary',
            /** 中文：按次服务允许 BYOK 来源。 */
            supportedSources: ['byok'],
            /** 中文：按次服务不进入 Server 会话计费。 */
            serverBillingKind: null,
            /** 中文：按次 Service 的专属协议 Adapter。 */
            adapter: unaryAdapter,
            /** 中文：按次服务能力声明句窗调度模式。 */
            capability: {
              ...getSttProviderCapability('openai').services[0],
              serviceId: 'single-sentence',
              supportedModes: ['sentence_window_commit'],
            },
          },
          {
            /** 中文：长连接服务归属双 Service Provider。 */
            providerId: 'dual-provider',
            /** 中文：长连接服务的稳定标识。 */
            serviceId: 'long-stream',
            /** 中文：长连接服务使用流式会话形态。 */
            executionKind: 'streaming',
            /** 中文：长连接服务允许 BYOK 来源。 */
            supportedSources: ['byok'],
            /** 中文：测试长连接服务不进入 Server 会话计费。 */
            serverBillingKind: null,
            /** 中文：长连接 Service 的专属协议 Adapter。 */
            streamingAdapter,
            /** 中文：长连接服务能力声明连续调度模式。 */
            capability: {
              ...getSttProviderCapability('openai').services[0],
              serviceId: 'long-stream',
              executionKind: 'streaming',
              supportedModes: ['continuous_stream'],
            },
          },
        ],
      },
    ]);
    const request: SttExecutionRequest = {
      ...createRequest({
        requestId: 'dual-service-request',
        mode: 'sentence_window_commit',
        operation: 'commit',
      }),
      /** 中文：公共执行请求改用双 Service Provider 的按次服务。 */
      route: {
        ...createRequest({
          requestId: 'dual-service-route',
          mode: 'sentence_window_commit',
          operation: 'commit',
        }).route,
        providerId: 'dual-provider',
        serviceId: 'single-sentence',
        executionKind: 'unary',
        /** 中文：双 Service 测试路由冻结句窗音频调度模式。 */
        mode: 'sentence_window_commit',
        selectionKey: 'stt:dual-provider:byok:test-model:single-sentence',
      },
    };

    await executeSttTranscription(request, { registry });

    expect(unaryAdapter.transcribe).toHaveBeenCalledTimes(1);
    expect(streamingAdapter.open).not.toHaveBeenCalled();
  });

  it('长会话 stop 未携带用量时沿用 Provider 的累计用量快照', async () => {
    const streamingAdapter = createStreamingAdapter('usage-stream', {
      seconds: 5,
    });
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试长会话 Provider 的唯一注册标识。 */
        providerId: 'usage-stream',
        services: [
          {
            /** 中文：测试长会话 Service 的唯一标识。 */
            providerId: 'usage-stream',
            serviceId: 'usage-streaming',
            executionKind: 'streaming',
            supportedSources: ['byok'],
            serverBillingKind: null,
            /** 中文：Provider 只在 getUsage 暴露累计时长。 */
            streamingAdapter,
            capability: {
              ...getSttProviderCapability('openai').services[0]!,
              serviceId: 'usage-streaming',
              executionKind: 'streaming',
              supportedSources: ['byok'],
              serverBillingKind: null,
              supportedModes: ['continuous_stream'],
            },
          },
        ],
      },
    ]);
    const usageEvents: AiCapabilityUsageEvent[] = [];
    const session = executeSttSession(
      {
        /** 中文：公共长会话请求只携带冻结的 Service 路由。 */
        requestId: 'stt-session-usage-fallback',
        mode: 'continuous_stream',
        route: {
          ...createRequest({
            requestId: 'stt-session-usage-route',
            mode: 'continuous_stream',
            operation: 'partial',
          }).route,
          providerId: 'usage-stream',
          serviceId: 'usage-streaming',
          executionKind: 'streaming',
          mode: 'continuous_stream',
          selectionKey: 'stt:usage-stream:byok:test-model:usage-streaming',
        },
        initialAudio: audio,
      },
      {
        /** 中文：公共执行只消费同一份运行时 Registry。 */
        registry,
        onUsageEvent: event => usageEvents.push(event),
      }
    );

    await session.ready;
    const result = await session.stop();

    expect(result).toMatchObject({
      usageSource: 'provider',
      capabilityUsage: { unit: 'second', quantity: 5 },
    });
    expect(usageEvents.at(-1)).toMatchObject({
      phase: 'terminal',
      usageSource: 'provider',
      usage: { unit: 'second', quantity: 5 },
    });
  });

  it('拒绝请求模式与冻结路由模式不一致，避免执行层重新推断调度策略', async () => {
    const calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]> = [];
    const adapter = createAdapter(calls);
    const registry = createRegistry(adapter, {
      ...getSttProviderCapability('openai'),
      services: [
        {
          ...getSttProviderCapability('openai').services[0]!,
          /** 中文：测试服务同时声明两种模式，专门验证 Route 与请求的交叉校验。 */
          supportedModes: ['continuous_stream', 'sentence_window_commit'],
        },
      ],
    });
    const request = createRequest({
      requestId: 'stt-mode-drift',
      mode: 'continuous_stream',
      operation: 'final',
    });
    request.route = {
      ...request.route,
      /** 中文：故意让冻结 Route 与请求模式不一致，模拟调用方漂移。 */
      mode: 'sentence_window_commit',
    };

    await expect(executeSttTranscription(request, { registry })).rejects.toThrow(
      'STT route mode mismatch'
    );
    expect(adapter.transcribe).not.toHaveBeenCalled();
  });

  it('执行入口使用调用方冻结的 Provider 路由，不读取任务或设置状态', async () => {
    const calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]> = [];
    const adapter = createAdapter(calls);
    const registry = createRegistry(adapter);

    const result = await executeSttTranscription(
      {
        ...createRequest({
          requestId: 'stt-route-1',
          mode: 'continuous_stream',
          operation: 'final',
        }),
        /** 中文：路由由上层设置解析阶段冻结后传入执行层。 */
        route: {
          domain: 'stt',
          providerId: 'openai',
          /** 中文：路由显式选择 OpenAI 当前窗口服务。 */
          serviceId: 'openai-window',
          /** 中文：OpenAI 当前窗口服务属于单次执行形态。 */
          executionKind: 'unary',
          /** 中文：路由冻结连续音频调度模式。 */
          mode: 'continuous_stream',
          /** 中文：路由冻结设备音频来源。 */
          audioSource: 'audio_device',
          source: 'byok',
          model: 'whisper-large-v3',
          selectionKey: createSttExecutionSelectionKey(
            'openai',
            'byok',
            'whisper-large-v3'
          ),
          fallbackReason: null,
          providerConfig: {
            apiKey: 'frozen-key',
            baseUrl: 'https://provider.example/v1',
          },
        },
      },
      { registry }
    );

    expect(calls[0]?.request.route).toEqual({
      domain: 'stt',
      providerId: 'openai',
      serviceId: 'openai-window',
      executionKind: 'unary',
      /** 中文：执行结果断言使用连续音频调度模式。 */
      mode: 'continuous_stream',
      /** 中文：执行结果必须沿用调用方冻结的设备音频来源。 */
      audioSource: 'audio_device',
      source: 'byok',
      model: 'whisper-large-v3',
      selectionKey: 'stt:openai:byok:whisper-large-v3',
      fallbackReason: null,
      providerConfig: {
        apiKey: 'frozen-key',
        baseUrl: 'https://provider.example/v1',
      },
    });
    expect(result.providerId).toBe('openai');
    expect(result.model).toBe('whisper-large-v3');
    expect(result.source).toBe('byok');
    expect(result.requestKey).toBe('stt-route-1');
    expect(result.scopeKey).toBe('interview-session-1');
  });

  it('STT Provider 秒数进入公共用量出口，缺失时明确为零而不伪造', async () => {
    const usageEvents: AiCapabilityUsageEvent[] = [];
    const providerUsageAdapter = createAdapter([]);
    const providerUsageResult = await executeSttTranscription(
      createRequest({
        requestId: 'stt-usage-provider',
        mode: 'continuous_stream',
        operation: 'final',
      }),
      {
        registry: createRegistry(providerUsageAdapter),
        onUsageEvent: event => usageEvents.push(event),
      }
    );

    expect(providerUsageResult).toMatchObject({
      usage: { seconds: 1 },
      usageSource: 'provider',
      capabilityUsage: { unit: 'second', quantity: 1 },
    });
    expect(usageEvents.at(-1)).toMatchObject({
      domain: 'stt',
      operation: 'transcribe_final',
      providerId: 'openai',
      requestKey: 'stt-usage-provider',
      phase: 'terminal',
      state: 'succeeded',
      usageSource: 'provider',
      usage: { unit: 'second', quantity: 1 },
    });

    const noUsageAdapter: SttProviderAdapter = {
      /** 中文：模拟没有返回任何时长证据的 STT Provider。 */
      providerId: 'openai',
      transcribe: vi.fn().mockResolvedValue({
        /** 中文：仍有有效转写文本，但不能据此猜测计费时长。 */
        value: transcript,
      }),
    };
    const noUsageEvents: AiCapabilityUsageEvent[] = [];
    const noUsageResult = await executeSttTranscription(
      createRequest({
        requestId: 'stt-usage-missing',
        mode: 'continuous_stream',
        operation: 'final',
      }),
      {
        registry: createRegistry(noUsageAdapter),
        onUsageEvent: event => noUsageEvents.push(event),
      }
    );

    expect(noUsageResult).toMatchObject({
      usageSource: 'zero',
      capabilityUsage: { unit: 'request', quantity: 0 },
    });
    expect(noUsageEvents.at(-1)).toMatchObject({
      phase: 'terminal',
      state: 'succeeded',
      usageSource: 'zero',
      usage: { unit: 'request', quantity: 0 },
    });
  });

  it('等待 unary Provider 结果观察器完成后再进入 report/settle', async () => {
    const calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]> = [];
    const adapter = createAdapter(calls);
    const registry = createRegistry(adapter, {
      ...getSttProviderCapability('openai'),
      services: [
        {
          ...getSttProviderCapability('openai').services[0]!,
          /** 中文：异步观察器测试使用句窗模式。 */
          supportedModes: ['sentence_window_commit'],
        },
      ],
    });
    const report = vi.fn(async () => ({ ok: true }));
    const settle = vi.fn(async () => ({ ok: true }));
    const order: string[] = [];
    let observerStarted = false;
    let releaseObserver: (() => void) | undefined;
    const observerReady = new Promise<void>(resolve => {
      releaseObserver = resolve;
    });
    const controlPlane = {
      ...createControlPlane(),
      report,
      settle,
    };
    const serverRequest: SttExecutionRequest = {
      ...createRequest({
        requestId: 'stt-server-observer-order',
        mode: 'sentence_window_commit',
        operation: 'commit',
      }),
      /** 中文：异步观察器测试使用冻结的 Server 路由。 */
      route: {
        ...createRequest({
          requestId: 'stt-server-observer-route',
          mode: 'sentence_window_commit',
          operation: 'commit',
        }).route,
        source: 'server',
        audioSource: 'recording',
        selectionKey: createSttExecutionSelectionKey(
          'openai',
          'server',
          'whisper-1',
          'openai-window'
        ),
      },
    };
    let resultResolved = false;
    const resultPromise = executeSttTranscription(serverRequest, {
      registry,
      createServerExecution: () => ({
        descriptor: serverDescriptor,
        controlPlane,
        /** 中文：故意延迟用量写回，验证公共生命周期必须等待它。 */
        onProviderResult: async () => {
          observerStarted = true;
          order.push('observer-start');
          await observerReady;
          order.push('observer-end');
        },
      }),
    }).then(result => {
      resultResolved = true;
      return result;
    });

    try {
      await vi.waitFor(() => expect(observerStarted).toBe(true));
      await new Promise(resolve => setTimeout(resolve, 0));
      /** 中文：观察器未完成时，公共执行和结算都不能提前结束。 */
      expect(resultResolved).toBe(false);
      expect(report).not.toHaveBeenCalled();
      expect(settle).not.toHaveBeenCalled();
    } finally {
      releaseObserver?.();
    }

    await resultPromise;
    await vi.waitFor(() => expect(report).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(settle).toHaveBeenCalledOnce());
    expect(order).toEqual(['observer-start', 'observer-end']);
  });

  it('Server STT 仍由公共执行核心完成计费生命周期', async () => {
    const calls: Array<Parameters<SttProviderAdapter['transcribe']>[0]> = [];
    const adapter = createAdapter(calls);
    const registry = createRegistry(adapter, {
      ...getSttProviderCapability('openai'),
      services: [
        {
          ...getSttProviderCapability('openai').services[0]!,
          /** 中文：Server 测试需要验证句窗模式也走公共执行核心。 */
          supportedModes: ['continuous_stream', 'sentence_window_commit'],
        },
      ],
    });
    const controlPlane = createControlPlane();
    const serverRequest: SttExecutionRequest = {
      ...createRequest({
        requestId: 'stt-server-1',
        mode: 'sentence_window_commit',
        operation: 'final',
      }),
      /** 中文：Server 路由只声明来源，凭证由公共控制面生命周期注入。 */
      route: {
        domain: 'stt' as const,
        providerId: 'openai',
        /** 中文：Server 测试显式选择 OpenAI 当前窗口服务。 */
        serviceId: 'openai-window',
        /** 中文：Server 测试使用单次执行形态。 */
        executionKind: 'unary',
        /** 中文：Server 测试冻结句窗音频调度模式。 */
        mode: 'sentence_window_commit',
        /** 中文：Server 测试冻结保存音频来源。 */
        audioSource: 'recording',
        source: 'server' as const,
        model: 'whisper-1',
        selectionKey: createSttExecutionSelectionKey(
          'openai',
          'server',
          'whisper-1'
        ),
        fallbackReason: null,
      },
    };

    const result = await executeSttTranscription(serverRequest, {
      registry,
      /** 中文：能力层只负责提供该 Provider/操作的计费执行依赖。 */
      createServerExecution: () => ({
        descriptor: serverDescriptor,
        controlPlane,
      }),
    });

    expect(result.source).toBe('server');
    expect(result.traceId).toBe('stt-trace-1');
    expect(controlPlane.reserve).toHaveBeenCalledTimes(1);
    expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    expect(calls[0]?.context.source).toBe('server');
    expect(calls[0]?.context.authorize?.egressTicket).toBe('ticket-1');
  });
});
