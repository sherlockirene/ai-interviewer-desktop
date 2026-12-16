import { describe, expect, it, vi } from 'vitest';
import type { MeteredOperationDescriptor } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import type {
  SttAudioInput,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import { createSttProviderRegistry } from '../stt/sttProviderRegistry';
import type {
  SttProviderSession,
  SttLocalProviderSessionEvent,
  SttLocalSessionAdapter,
  SttStreamingProviderAdapter,
} from '../stt/sttProviderAdapter';
import {
  executeSttSession,
  type SttSessionExecutionRequest,
} from '../stt/sttSessionExecution';

const initialAudio: SttAudioInput = {
  /** 中文：会话打开时只提供空音频占位，后续片段通过 sendAudio 发送。 */
  audio: new Uint8Array(),
  /** 中文：测试会话使用统一的设备音频格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：测试会话使用 WAV 音频协议。 */
  mimeType: 'audio/wav',
  /** 中文：测试会话的音频来自设备。 */
  source: 'device',
};

const createProviderSession = () => {
  let listener:
    | Parameters<SttProviderSession['onEvent']>[0]
    | undefined;
  const session: SttProviderSession = {
    /** 中文：测试会话记录公共层发送的音频片段。 */
    sendAudio: vi.fn().mockResolvedValue(undefined),
    /** 中文：测试会话返回统一 STT 最终结果。 */
    stop: vi.fn().mockResolvedValue({
      value: {
        text: 'final transcript',
        segments: [],
        createdAt: 1_000,
        source: 'device',
      },
      providerRequestId: 'stream-provider-request',
      usage: { seconds: 2 },
    }),
    /** 中文：测试会话支持真正取消底层连接。 */
    cancel: vi.fn().mockResolvedValue(undefined),
    /** 中文：测试会话保存 Provider 事件订阅回调。 */
    onEvent: vi.fn(currentListener => {
      listener = currentListener;
      return () => {
        listener = undefined;
      };
    }),
  };
  return {
    session,
    emit: (event: Parameters<NonNullable<typeof listener>>[0]) =>
      listener?.(event),
  };
};

const createStreamingAdapter = (
  /** 中文：测试流式适配器对应的 Provider 标识。 */
  providerId: string
) => {
  const provider = createProviderSession();
  const adapter: SttStreamingProviderAdapter = {
    /** 中文：适配器只声明 Provider 归属，不决定业务状态。 */
    providerId,
    /** 中文：适配器根据公共输入打开一个具体 Service 会话。 */
    open: vi.fn(async () => provider.session),
  };
  return { adapter, provider };
};

const createLocalSessionAdapter = (
  /** 中文：测试本地 Service 对应的 Provider 标识。 */
  providerId: string
) => {
  let listener:
    | Parameters<SttLocalSessionAdapter['onEvent']>[0]
    | undefined;
  const adapter: SttLocalSessionAdapter & {
    /** 中文：可选的公共音频发送端口，模拟本地模型接收音频片段。 */
    sendAudio: ReturnType<typeof vi.fn>;
  } = {
    /** 中文：本地测试适配器固定归属一个 Provider。 */
    providerId,
    /** 中文：本地模型启动时接收公共路由、配置和会话身份。 */
    startListening: vi.fn().mockResolvedValue(undefined),
    /** 中文：本地模型可以选择接收公共会话发送的音频片段。 */
    sendAudio: vi.fn().mockResolvedValue(undefined),
    /** 中文：本地 Provider 事件由公共会话统一订阅。 */
    onEvent: vi.fn(currentListener => {
      listener = currentListener;
      return () => {
        if (listener === currentListener) {
          listener = undefined;
        }
      };
    }),
    /** 中文：本地会话停止动作必须真正释放底层识别资源。 */
    stop: vi.fn().mockResolvedValue(undefined),
  };
  return {
    adapter,
    emit: (event: SttLocalProviderSessionEvent) => listener?.(event),
  };
};

const createRequest = (): SttSessionExecutionRequest => ({
  /** 中文：测试长会话的稳定请求标识。 */
  requestId: 'stt-session-request-1',
  /** 中文：测试会话使用独立并发作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：测试跨进程会话身份。 */
  sessionId: 'stt-session-1',
  /** 中文：测试 Route 明确选择云端长连接执行形态。 */
  route: {
    domain: 'stt',
    providerId: 'dual-provider',
    serviceId: 'long-stream',
    executionKind: 'streaming',
    mode: 'continuous_stream',
    /** 中文：测试长连接冻结设备音频来源。 */
    audioSource: 'audio_device',
    source: 'byok',
    model: 'stream-model',
    selectionKey: 'stt:dual-provider:byok:stream-model:long-stream',
    fallbackReason: null,
  },
  /** 中文：公共请求的音频调度模式必须与冻结 Route 一致。 */
  mode: 'continuous_stream',
});

describe('STT session execution', () => {
  it('本地 Session 复用公共 ready/send/stop/onEvent 契约并保留 Service 文本投影', async () => {
    const providerId = 'local-session-provider';
    const { adapter, emit } = createLocalSessionAdapter(providerId);
    const route = {
      ...createRequest().route,
      /** 中文：本地测试路由使用 local_session 执行形态。 */
      providerId,
      serviceId: 'local-session',
      executionKind: 'local_session' as const,
      source: 'local' as const,
      model: undefined,
      selectionKey: `stt:${providerId}:local:local-session`,
    };
    const sessionContext = Object.freeze({
      /** 中文：本地 Session 使用冻结后的公共执行路由。 */
      route,
      /** 中文：本地 Session 的并发隔离作用域。 */
      scopeKey: 'local-session-scope',
      /** 中文：本地 Session 的会话代次。 */
      generation: 3,
      /** 中文：本地 Session 的跨层唯一身份。 */
      sessionId: 'local-session-1',
    });
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Registry 只注册本地 Provider 的 Service。 */
        providerId,
        services: [
          {
            /** 中文：本地 Service 归属测试 Provider。 */
            providerId,
            /** 中文：本地 Service 的稳定标识。 */
            serviceId: 'local-session',
            /** 中文：本地 Service 使用公共 local_session 形态。 */
            executionKind: 'local_session',
            /** 中文：本地 Service 只允许 local 来源。 */
            supportedSources: ['local'],
            /** 中文：本地 Service 不进入 Server 计费。 */
            serverBillingKind: null,
            /** 中文：复用 macOS 能力的文本声明验证公共投影接线。 */
              capability: {
                ...getSttServiceCapability('macos', 'macos-native'),
                serviceId: 'local-session',
                executionKind: 'local_session',
                supportedSources: ['local'],
                /** 中文：该测试只覆盖实时本地会话，不声明原生文件协议。 */
                storedAudio: {
                  executionKind: 'common_audio',
                  serverBillingKind: null,
                },
              },
            /** 中文：Service 绑定本地 Session 的通用生命周期适配器。 */
            sessionAdapter: adapter,
            /** 中文：模拟 Provider 专属文本协议在公共投影前声明替换语义。 */
            eventProjector: vi.fn(event => ({
              ...event,
              textMode: 'replace' as const,
            })),
          },
        ],
      },
    ]);
    const onSessionEvent = vi.fn();
    const onProviderResult = vi.fn();
    const session = executeSttSession(
      {
        ...createRequest(),
        /** 中文：本地 Session 请求冻结 local 路由和会话身份。 */
        route,
        sessionContext,
        /** 中文：本地模型使用启动时冻结的识别配置。 */
        listenConfig: { language: 'zh-CN' },
      } as SttSessionExecutionRequest,
      {
        /** 中文：执行层只消费显式注入的本地 Service Registry。 */
        registry,
        /** 中文：公共层向测试观察器交付归一化事件。 */
        onSessionEvent,
        /** 中文：公共层在停止后交付唯一最终结果。 */
        onProviderResult,
      }
    );

    await session.ready;
    await session.send(initialAudio);
    emit({
      /** 中文：本地 Provider 先交付当前分段的 partial。 */
      phase: 'partial',
      text: '候选',
      context: {
        /** 中文：事件沿用本地 Session 的代次。 */
        sessionGeneration: sessionContext.generation,
        /** 中文：事件沿用本地 Session 的作用域。 */
        scopeKey: sessionContext.scopeKey,
        /** 中文：事件沿用本地 Session 的唯一身份。 */
        sessionId: sessionContext.sessionId,
      },
      segmentIdentity: {
        /** 中文：分段身份必须属于当前本地 Session。 */
        sessionId: sessionContext.sessionId,
        /** 中文：测试当前识别分段编号。 */
        segmentId: 1,
        /** 中文：测试当前识别分段修订号。 */
        revision: 1,
      },
    });
    emit({
      /** 中文：本地 Provider 再交付同一分段的 final。 */
      phase: 'final',
      text: '候选答案',
      context: {
        /** 中文：final 事件沿用同一会话代次。 */
        sessionGeneration: sessionContext.generation,
        /** 中文：final 事件沿用同一会话作用域。 */
        scopeKey: sessionContext.scopeKey,
        /** 中文：final 事件沿用同一会话唯一身份。 */
        sessionId: sessionContext.sessionId,
      },
      segmentIdentity: {
        /** 中文：final 事件仍属于当前识别分段。 */
        sessionId: sessionContext.sessionId,
        /** 中文：final 事件沿用当前识别分段编号。 */
        segmentId: 1,
        /** 中文：final 事件使用更高修订号。 */
        revision: 2,
      },
    });
    const result = await session.stop();

    expect(adapter.startListening).toHaveBeenCalledWith(
      expect.objectContaining({
        route: expect.objectContaining({
          providerId,
          serviceId: 'local-session',
          executionKind: 'local_session',
        }),
        config: {
          /** 中文：本地会话配置沿用启动时冻结的识别语言。 */
          language: 'zh-CN',
          /** 中文：公共层始终把冻结路由的音频来源传给 Adapter。 */
          audioSource: 'audio_device',
        },
        context: {
          sessionGeneration: sessionContext.generation,
          scopeKey: sessionContext.scopeKey,
          sessionId: sessionContext.sessionId,
        },
      })
    );
    expect(adapter.sendAudio).toHaveBeenCalledWith({
      ...initialAudio,
      /** 中文：本地 Adapter 输入必须带有冻结 Route 的中性来源。 */
      audioSource: 'audio_device',
    });
    expect(onSessionEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'partial',
        value: expect.objectContaining({ text: '候选' }),
        providerId,
        scopeKey: sessionContext.scopeKey,
        segmentIdentity: expect.objectContaining({ segmentId: 1 }),
        textMode: 'replace',
      })
    );
    expect(adapter.stop).toHaveBeenCalledOnce();
    expect(result.value.text).toBe('候选答案');
    expect(onProviderResult).toHaveBeenCalledOnce();
  });

  it('本地 Session 取消会真正停止 Adapter，并结束公共会话而不是只改变页面状态', async () => {
    const providerId = 'local-cancel-provider';
    const { adapter } = createLocalSessionAdapter(providerId);
    const route = {
      ...createRequest().route,
      /** 中文：取消测试路由使用 local_session 执行形态。 */
      providerId,
      serviceId: 'local-session',
      executionKind: 'local_session' as const,
      source: 'local' as const,
      model: undefined,
      selectionKey: `stt:${providerId}:local:local-session`,
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：取消测试 Registry 只注册本地 Service。 */
        providerId,
        services: [
          {
            /** 中文：取消测试 Service 归属当前 Provider。 */
            providerId,
            /** 中文：取消测试 Service 的稳定标识。 */
            serviceId: 'local-session',
            /** 中文：取消测试 Service 使用本地会话形态。 */
            executionKind: 'local_session',
            /** 中文：取消测试 Service 只允许 local 来源。 */
            supportedSources: ['local'],
            /** 中文：取消测试不进入 Server 计费。 */
            serverBillingKind: null,
            /** 中文：复用 macOS 能力声明本地会话约束。 */
            capability: {
              ...getSttServiceCapability('macos', 'macos-native'),
              serviceId: 'local-session',
              executionKind: 'local_session',
              supportedSources: ['local'],
              /** 中文：取消测试只覆盖实时会话，不声明原生文件协议。 */
              storedAudio: {
                executionKind: 'common_audio',
                serverBillingKind: null,
              },
            },
            /** 中文：取消必须通过这个本地 Adapter 执行真实停止。 */
            sessionAdapter: adapter,
          },
        ],
      },
    ]);
    const session = executeSttSession(
      {
        ...createRequest(),
        /** 中文：取消测试冻结 local 路由和会话身份。 */
        route,
        sessionContext: Object.freeze({
          /** 中文：取消测试沿用 local 路由快照。 */
          route,
          /** 中文：取消测试使用独立作用域。 */
          scopeKey: 'local-cancel-scope',
          /** 中文：取消测试使用独立代次。 */
          generation: 4,
          /** 中文：取消测试使用独立会话身份。 */
          sessionId: 'local-cancel-session',
        }),
      } as SttSessionExecutionRequest,
      { registry }
    );

    await session.ready;
    await session.cancel();

    expect(adapter.stop).toHaveBeenCalledOnce();
  });

  it('按冻结的 Service 进入公共 AI 会话入口并交付归一化 STT 结果', async () => {
    const { adapter, provider } = createStreamingAdapter('dual-provider');
    const segmentIdentity: SttTranscriptSegmentIdentity = Object.freeze({
      /** 中文：分段身份沿用当前长会话，避免迟到事件混入其他会话。 */
      sessionId: 'stt-session-1',
      /** 中文：测试 Provider 当前交付第一个识别分段。 */
      segmentId: 1,
      /** 中文：测试 Provider 对同一分段交付第一次修订。 */
      revision: 1,
    });
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下同时存在单次和长连接 Service。 */
        providerId: 'dual-provider',
        services: [
          {
            /** 中文：长连接 Service 的 Provider 归属。 */
            providerId: 'dual-provider',
            /** 中文：长连接 Service 的稳定标识。 */
            serviceId: 'long-stream',
            /** 中文：长连接 Service 明确声明 streaming 形态。 */
            executionKind: 'streaming',
            /** 中文：测试长连接只允许 BYOK。 */
            supportedSources: ['byok'],
            /** 中文：测试长连接不进入 Server 计费。 */
            serverBillingKind: null,
            /** 中文：长连接 Service 使用独立能力声明。 */
            capability: {
              ...getSttServiceCapability('openai', 'openai-window'),
              serviceId: 'long-stream',
              executionKind: 'streaming',
              supportedSources: ['byok'],
            },
            /** 中文：Service 只绑定长连接适配器。 */
            streamingAdapter: adapter,
          },
        ],
      },
    ]);
    const onEvent = vi.fn();
    const onProviderResult = vi.fn();
    const session = executeSttSession(createRequest(), {
      /** 中文：STT 会话只使用注入的 Service Registry。 */
      registry,
      /** 中文：测试观察公共 STT 会话事件。 */
      onSessionEvent: onEvent,
      /** 中文：BYOK 也必须从公共会话入口观察最终 Provider 用量。 */
      onProviderResult,
    });

    await session.ready;
    await session.send(initialAudio);
    provider.emit({
      phase: 'partial',
      text: 'partial transcript',
      /** 中文：Provider 的归一化分段身份必须穿过公共会话层。 */
      segmentIdentity,
    });
    const result = await session.stop();

    expect(adapter.open).toHaveBeenCalledTimes(1);
    expect(provider.session.sendAudio).toHaveBeenCalledWith({
      ...initialAudio,
      /** 中文：初始音频必须携带冻结的中性来源身份。 */
      audioSource: 'audio_device',
    });
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'partial',
        value: expect.objectContaining({ text: 'partial transcript' }),
        providerId: 'dual-provider',
        requestKey: 'stt-session-request-1',
        /** 中文：业务事件必须能按分段身份隔离和去重。 */
        segmentIdentity,
      })
    );
    expect(result.value.text).toBe('final transcript');
    expect(onProviderResult).toHaveBeenCalledOnce();
    expect(onProviderResult).toHaveBeenCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({ text: 'final transcript' }),
        usage: { seconds: 2 },
      })
    );
  });

  it('把最终 Provider 结果交给 STT Server 计费适配器后再完成公共收口', async () => {
    const { adapter, provider } = createStreamingAdapter('dual-server');
    const descriptor: MeteredOperationDescriptor = {
      /** 中文：测试 Server 长会话使用 STT 计费域。 */
      domain: 'stt',
      /** 中文：控制面登记的能力类型。 */
      providerType: 'STT',
      /** 中文：本次测试固定使用双服务 Provider。 */
      providerId: 'dual-server',
      /** 中文：长会话的公共计费操作名称。 */
      operation: 'recognize_session',
      /** 中文：测试使用的长连接模型。 */
      model: 'stream-model',
      /** 中文：Server 会话的出站模式。 */
      mode: 'server',
      /** 中文：本次请求必须进入平台计费生命周期。 */
      isServerManaged: true,
      reserve: {
        /** 中文：长会话按秒预留最小用量。 */
        usageUnit: 'second',
        usageQuantity: 1,
        /** 中文：测试请求的幂等键前缀。 */
        idempotencyKeyPrefix: 'stt-session',
      },
      authorize: {
        /** 中文：测试请求摘要。 */
        requestDigest: 'stt-session-digest',
      },
    };
    const controlPlane = {
      /** 中文：模拟 Server 预留结果。 */
      reserve: vi.fn().mockResolvedValue({
        usageIntentId: 'stt-session-intent',
        traceId: 'stt-session-trace',
      }),
      /** 中文：模拟 Server 授权结果。 */
      authorize: vi.fn().mockResolvedValue({
        egressTicket: 'stt-session-ticket',
        nonce: 'stt-session-nonce',
        expiresAt: '2026-09-03T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      }),
      /** 中文：记录公共 report 调用。 */
      report: vi.fn().mockResolvedValue({ ok: true }),
      /** 中文：记录公共 settle 调用。 */
      settle: vi.fn().mockResolvedValue({ ok: true }),
      /** 中文：授权前回收预留；本测试正常停止时不应调用。 */
      cancel: vi.fn().mockResolvedValue({ ok: true }),
    };
    const onProviderResult = vi.fn();
    const serverOnProviderResult = vi
      .fn()
      .mockRejectedValue(new Error('usage observer failed'));
    const serverOnLifecycleEvent = vi.fn();
    const serverSessionFactory = vi.fn(() => ({
      /** 中文：Service 工厂为公共会话提供 Server 计费描述。 */
      descriptor,
      /** 中文：Service 工厂为公共会话提供统一控制面。 */
      controlPlane,
      /** 中文：记录最终结果，公共层随后才 report/settle。 */
      onProviderResult: serverOnProviderResult,
      /** 中文：记录 Server 会话公共生命周期，供 Debug 观察。 */
      onLifecycleEvent: serverOnLifecycleEvent,
    }));
    const legacyCreateServerExecution = vi.fn(() => ({
      /** 中文：仅用于锁定流式路径不得再读取旧的显式 Server 工厂。 */
      descriptor,
      /** 中文：仅用于验证旧的流式兼容旁路不会被调用。 */
      controlPlane,
    }));
    const serverService = Object.assign(
      {
        /** 中文：Server Service 的 Provider 归属。 */
        providerId: 'dual-server',
        /** 中文：Server Service 的稳定标识。 */
        serviceId: 'long-stream',
        /** 中文：Server Service 使用云端长连接形态。 */
        executionKind: 'streaming' as const,
        /** 中文：Server Service 只允许平台来源。 */
        supportedSources: ['server'] as const,
        /** 中文：Server Service 按会话时长计费。 */
        serverBillingKind: 'per_session_duration' as const,
        /** 中文：Service 能力元数据同步声明来源和计费粒度。 */
        capability: {
          ...getSttServiceCapability('openai', 'openai-window'),
          serviceId: 'long-stream',
          executionKind: 'streaming' as const,
          supportedSources: ['server'] as const,
          serverBillingKind: 'per_session_duration' as const,
          /** 中文：保存音频沿用公共长会话计费粒度。 */
          storedAudio: {
            executionKind: 'common_audio' as const,
            serverBillingKind: 'per_session_duration' as const,
          },
        },
        /** 中文：Server Service 绑定云端会话适配器。 */
        streamingAdapter: adapter,
      },
      {
        /** 中文：Server Service 绑定自己的会话计费工厂。 */
        serverSessionFactory: {
          /** 中文：工厂与 Service 归属同一 Provider。 */
          providerId: 'dual-server',
          /** 中文：工厂负责创建该 Service 的公共 Server 执行依赖。 */
          create: serverSessionFactory,
        },
      }
    );
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下注册一个 Server 长连接 Service。 */
        providerId: 'dual-server',
        services: [serverService],
      },
    ]);
    const onLifecycleEvent = vi.fn();
    const session = executeSttSession(
      {
        ...createRequest(),
        /** 中文：Server 测试路由冻结平台来源和长连接 Service。 */
        route: {
          ...createRequest().route,
          providerId: 'dual-server',
          serviceId: 'long-stream',
          executionKind: 'streaming',
          source: 'server',
          selectionKey: 'stt:dual-server:server:stream-model:long-stream',
        },
      },
      {
        /** 中文：公共执行只消费测试 Registry，不读取设置。 */
        registry,
        /** 中文：公共观察器必须独立收到最终结果。 */
        onProviderResult,
        /** 中文：公共观察器收到同一条会话生命周期。 */
        onLifecycleEvent,
        /** 中文：旧入口仍注入时，流式路径也必须忽略该兼容旁路。 */
        createServerExecution: legacyCreateServerExecution,
      }
    );

    await session.ready;
    await session.stop();

    expect(serverOnProviderResult).toHaveBeenCalledOnce();
    expect(serverOnProviderResult).toHaveBeenCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({ text: 'final transcript' }),
      })
    );
    expect(onProviderResult).toHaveBeenCalledOnce();
    expect(onProviderResult).toHaveBeenCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({ text: 'final transcript' }),
      })
    );
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
    expect(onLifecycleEvent.mock.calls.map(([event]) => event.state)).toEqual([
      'started',
      'succeeded',
    ]);
    expect(
      serverOnLifecycleEvent.mock.calls.map(([event]) => event.state)
    ).toEqual(['started', 'succeeded']);
    expect(serverOnLifecycleEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        providerId: 'dual-server',
        requestKey: 'stt-session-request-1',
        source: 'server',
      })
    );
    expect(serverSessionFactory).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          requestId: 'stt-session-request-1',
          route: expect.objectContaining({
            providerId: 'dual-server',
            serviceId: 'long-stream',
          }),
        }),
      })
    );
    expect(legacyCreateServerExecution).not.toHaveBeenCalled();
  });

  it('把流式 Provider 的 partial 用量交给 Server 计费观察器', async () => {
    const { adapter, provider } = createStreamingAdapter('usage-server');
    const descriptor: MeteredOperationDescriptor = {
      /** 中文：测试 Server 长会话使用 STT 计费域。 */
      domain: 'stt',
      /** 中文：控制面登记的能力类型。 */
      providerType: 'STT',
      /** 中文：本次测试固定使用带用量观察的 Provider。 */
      providerId: 'usage-server',
      /** 中文：长会话的公共计费操作名称。 */
      operation: 'recognize_session',
      /** 中文：测试使用的长连接模型。 */
      model: 'stream-model',
      /** 中文：Server 会话的出站模式。 */
      mode: 'server',
      /** 中文：本次请求必须进入平台计费生命周期。 */
      isServerManaged: true,
      reserve: {
        /** 中文：长会话按秒预留最小用量。 */
        usageUnit: 'second',
        usageQuantity: 1,
        /** 中文：测试请求的幂等键前缀。 */
        idempotencyKeyPrefix: 'stt-session-usage',
      },
      authorize: {
        /** 中文：测试请求摘要。 */
        requestDigest: 'stt-session-usage-digest',
      },
    };
    const controlPlane = {
      /** 中文：模拟 Server 预留结果。 */
      reserve: vi.fn().mockResolvedValue({
        usageIntentId: 'stt-session-usage-intent',
        traceId: 'stt-session-usage-trace',
      }),
      /** 中文：模拟 Server 授权结果。 */
      authorize: vi.fn().mockResolvedValue({
        egressTicket: 'stt-session-usage-ticket',
        nonce: 'stt-session-usage-nonce',
        expiresAt: '2026-09-03T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      }),
      /** 中文：记录公共 report 调用。 */
      report: vi.fn().mockResolvedValue({ ok: true }),
      /** 中文：记录公共 settle 调用。 */
      settle: vi.fn().mockResolvedValue({ ok: true }),
      /** 中文：取消测试预留；已授权后不应回滚。 */
      cancel: vi.fn().mockResolvedValue({ ok: true }),
    };
    const onProviderUsage = vi.fn();
    Object.assign(provider.session, {
      /** 中文：模拟 Provider 在 SSE 尚未交付时仍可读取最近累计用量。 */
      getUsage: () => ({ seconds: 4 }),
    });
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 注册一个 Server 长连接 Service。 */
        providerId: 'usage-server',
        services: [
          {
            /** 中文：Service 的 Provider 归属。 */
            providerId: 'usage-server',
            /** 中文：Service 的稳定标识。 */
            serviceId: 'long-stream',
            /** 中文：Service 使用云端 streaming 形态。 */
            executionKind: 'streaming',
            /** 中文：Service 只允许 Server 来源。 */
            supportedSources: ['server'],
            /** 中文：Service 按会话时长计费。 */
            serverBillingKind: 'per_session_duration',
            /** 中文：能力声明与运行时 Service 保持一致。 */
            capability: {
              ...getSttServiceCapability('aliyun-stt-mock', 'aliyun-streaming-mock'),
              serviceId: 'long-stream',
              executionKind: 'streaming',
              supportedSources: ['server'],
              serverBillingKind: 'per_session_duration',
              /** 中文：保存音频沿用公共长会话计费粒度。 */
              storedAudio: {
                executionKind: 'common_audio',
                serverBillingKind: 'per_session_duration',
              },
            },
            /** 中文：Service 绑定测试 Provider 会话适配器。 */
            streamingAdapter: adapter,
            /** 中文：Service 绑定 Server 会话计费工厂。 */
            serverSessionFactory: {
              /** 中文：工厂归属当前测试 Provider。 */
              providerId: 'usage-server',
              /** 中文：工厂创建公共计费描述和用量观察器。 */
              create: vi.fn(() => ({
                descriptor,
                controlPlane,
                onProviderUsage,
              })),
            },
          },
        ],
      },
    ]);

    const session = executeSttSession(
      {
        ...createRequest(),
        /** 中文：测试路由冻结 Server Provider 和长连接 Service。 */
        route: {
          ...createRequest().route,
          providerId: 'usage-server',
          serviceId: 'long-stream',
          executionKind: 'streaming',
          source: 'server',
          selectionKey: 'stt:usage-server:server:stream-model:long-stream',
        },
      },
      { registry }
    );

    await session.ready;
    provider.emit({
      phase: 'partial',
      text: 'partial transcript',
      usage: { seconds: 3 },
    });
    await session.cancel();

    expect(onProviderUsage).toHaveBeenCalledWith({ seconds: 3 });
    expect(onProviderUsage).toHaveBeenCalledWith({ seconds: 4 });
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
  });

  it('Provider 会话打开失败时先走公共计费收口，再交付 STT 错误映射', async () => {
    const providerId = 'failing-server';
    const adapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器模拟云端会话建立阶段的网络失败。 */
      providerId,
      open: vi.fn().mockRejectedValue(new TypeError('socket closed')),
    };
    const descriptor: MeteredOperationDescriptor = {
      /** 中文：测试 Server 长会话使用 STT 计费域。 */
      domain: 'stt',
      /** 中文：控制面登记的能力类型。 */
      providerType: 'STT',
      /** 中文：本次测试固定使用失败 Provider。 */
      providerId,
      /** 中文：长会话使用统一会话操作名。 */
      operation: 'recognize_session',
      /** 中文：测试会话使用的模型。 */
      model: 'stream-model',
      /** 中文：Server 会话进入平台计费链。 */
      mode: 'server',
      /** 中文：本次请求必须执行公共计费生命周期。 */
      isServerManaged: true,
      reserve: {
        /** 中文：长会话按秒预留最小用量。 */
        usageUnit: 'second',
        usageQuantity: 1,
        /** 中文：测试请求的幂等键前缀。 */
        idempotencyKeyPrefix: 'stt-session-failure',
      },
      authorize: {
        /** 中文：测试请求摘要。 */
        requestDigest: 'stt-session-failure-digest',
      },
    };
    const controlPlane = {
      /** 中文：模拟 Server 预留结果。 */
      reserve: vi.fn().mockResolvedValue({
        usageIntentId: 'stt-session-failure-intent',
        traceId: 'stt-session-failure-trace',
      }),
      /** 中文：模拟 Server 授权结果。 */
      authorize: vi.fn().mockResolvedValue({
        egressTicket: 'stt-session-failure-ticket',
        nonce: 'stt-session-failure-nonce',
        expiresAt: '2026-09-03T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      }),
      /** 中文：记录 Provider 失败前的公共观察回调。 */
      report: vi.fn().mockResolvedValue({ ok: true }),
      /** 中文：记录公共结算收口。 */
      settle: vi.fn().mockResolvedValue({ ok: true }),
      /** 中文：失败阶段不应把已授权消费回收成未发生。 */
      cancel: vi.fn().mockResolvedValue({ ok: true }),
    };
    const onProviderFailure = vi.fn();
    const mapProviderError = vi
      .fn()
      .mockReturnValue({ code: 'retryable', reason: 'network_unreachable' });
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个会话 Service。 */
        providerId,
        services: [
          {
            /** 中文：Service 的 Provider 归属。 */
            providerId,
            /** 中文：Service 的稳定标识。 */
            serviceId: 'long-stream',
            /** 中文：Service 明确声明云端长连接形态。 */
            executionKind: 'streaming',
            /** 中文：测试 Service 只允许平台来源。 */
            supportedSources: ['server'],
            /** 中文：测试 Service 按会话时长计费。 */
            serverBillingKind: 'per_session_duration',
            /** 中文：能力描述与 Service 注册保持一致。 */
            capability: {
              ...getSttServiceCapability('openai', 'openai-window'),
              serviceId: 'long-stream',
              executionKind: 'streaming',
              supportedSources: ['server'],
              serverBillingKind: 'per_session_duration',
              /** 中文：保存音频沿用公共长会话计费粒度。 */
              storedAudio: {
                executionKind: 'common_audio',
                serverBillingKind: 'per_session_duration',
              },
            },
            /** 中文：Service 绑定会失败的云端会话适配器。 */
            streamingAdapter: adapter,
            /** 中文：注册阶段要求 Server 长会话声明自己的计费工厂。 */
            serverSessionFactory: {
              /** 中文：测试工厂归属当前失败 Provider。 */
              providerId,
              /** 中文：失败路径由 Service 工厂创建公共计费依赖。 */
              create: vi.fn(() => ({
                descriptor,
                controlPlane,
                /** 中文：失败事件只观察，不承担计费收口。 */
                onProviderFailure,
                /** 中文：公共 report/settle 完成后再转换为业务错误。 */
                mapProviderError,
              })),
            },
          },
        ],
      },
    ]);

    const session = executeSttSession(
      {
        ...createRequest(),
        /** 中文：测试路由冻结失败 Provider 和 Server 来源。 */
        route: {
          ...createRequest().route,
          providerId,
          serviceId: 'long-stream',
          source: 'server',
          selectionKey: `stt:${providerId}:server:stream-model:long-stream`,
        },
      },
      {
        /** 中文：公共执行只消费测试 Registry。 */
        registry,
      }
    );

    await expect(session.ready).rejects.toEqual({
      code: 'retryable',
      reason: 'network_unreachable',
    });
    expect(onProviderFailure).toHaveBeenCalledOnce();
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
    expect(mapProviderError).toHaveBeenCalledOnce();
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });
});
