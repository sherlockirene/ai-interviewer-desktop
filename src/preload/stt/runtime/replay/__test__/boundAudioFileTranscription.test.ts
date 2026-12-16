// 绑定音频文件转写的 provider 路由、并行输入与真正取消测试。
import { describe, expect, it, vi } from 'vitest';

import type {
  SttLocalSessionAdapter,
} from 'preload/ai/request/stt/sttProviderAdapter';
import type { SttServiceDefinition } from 'preload/ai/request/stt/sttProviderRegistry';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import {
  getSttServiceCapability,
} from 'shared/stt/providerCapabilities';
import {
  type BoundAudioFileTranscriptionDeps,
  createBoundAudioFileTranscriptionRuntime,
} from '../boundAudioFileTranscription';

const request = {
  requestId: 'file-request-1',
  storageRef: '/recordings/answer.wav',
  language: 'zh-CN',
    /** 中文：保存音频任务必须从设置边界携带完整 local 路由。 */
    route: {
      domain: 'stt' as const,
      providerId: 'macos' as const,
      /** 中文：保存音频任务使用 macOS 原生 STT 服务。 */
      serviceId: 'macos-native',
      /** 中文：macOS 保存音频沿用本地会话 Service 的执行形态。 */
      executionKind: 'local_session',
      /** 中文：保存音频请求的来源在冻结路由中固定为 recording。 */
      audioSource: 'recording',
      source: 'local' as const,
      /** 中文：保存音频任务沿用连续音频调度模式。 */
      mode: 'continuous_stream',
    model: null,
    selectionKey: 'stt:macos:local:',
    fallbackReason: null,
  } satisfies SttCapabilityRoute,
};

/** 中文：文件测试依赖，实际 runtime 只应消费按 Service 查找的 Registry。 */
type FileTestDeps = {
  readFile: ReturnType<typeof vi.fn>;
  createUnaryClient: ReturnType<typeof vi.fn>;
  createStreamingSession: ReturnType<typeof vi.fn>;
};

/** 中文：保存音频适配器测试中保留的基础依赖替身集合。 */
type FileTestRuntimeDeps = FileTestDeps & {
  /** 中文：由测试装配的文件 Provider 注册表。 */
  providerRegistry: ReturnType<typeof createFileServiceRegistry>;
};

const createDeps = (): FileTestRuntimeDeps => {
  const deps: FileTestDeps = {
    readFile: vi.fn().mockResolvedValue(
      new Uint8Array([
        82, 73, 70, 70, 36, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32,
        16, 0, 0, 0, 1, 0, 1, 0, 128, 62, 0, 0, 0, 125, 0, 0, 2, 0,
        16, 0, 100, 97, 116, 97, 0, 0, 0, 0,
      ])
    ),
    createUnaryClient: vi.fn(() => ({
      transcribe: vi.fn().mockResolvedValue({ text: '云端结果' }),
    })),
    createStreamingSession: vi.fn(() => ({
      /** 中文：默认公共文件 Session 返回统一文本结果。 */
      result: Promise.resolve({
        requestId: 'file-request-1',
        text: '公共链路结果',
      }),
      /** 中文：默认公共文件 Session 提供真正取消入口。 */
      cancel: vi.fn(),
    })),
  };
  return {
    ...deps,
    providerRegistry: createFileServiceRegistry(deps),
  };
};

const createFileServiceRegistry = (
  /** 中文：测试按 Service 装配不同 Provider 的运行时实现。 */
  deps: FileTestDeps
) => ({
  resolve: vi.fn(
    (query: { providerId: string; serviceId: string }): SttServiceDefinition => {
      const { providerId, serviceId } = query;
      if (providerId === 'macos' && serviceId === 'macos-native') {
        const sessionAdapter: SttLocalSessionAdapter = {
          /** 中文：测试本地 Service 使用公共会话启动端口。 */
          providerId,
          startListening: vi.fn().mockResolvedValue(undefined),
          /** 中文：测试本地 Service 使用公共会话音频输入端口。 */
          sendAudio: vi.fn().mockResolvedValue(undefined),
          /** 中文：测试本地 Service 暴露归一化事件订阅端口。 */
          onEvent: vi.fn(() => () => undefined),
          /** 中文：测试本地 Service 使用公共停止生命周期。 */
          stop: vi.fn().mockResolvedValue(undefined),
        };
        return {
          /** 中文：macOS 保存音频服务归属 macOS Provider。 */
          providerId,
          /** 中文：macOS 保存音频服务使用稳定 Service 标识。 */
          serviceId,
          /** 中文：macOS 保存音频沿用本地会话执行形态。 */
          executionKind: 'local_session',
          /** 中文：macOS 保存音频服务只允许 local 来源。 */
          supportedSources: ['local'],
          /** 中文：本地保存音频服务不进入 Server 计费。 */
          serverBillingKind: null,
          /** 中文：保存音频复用 macOS Service 能力描述。 */
          capability: getSttServiceCapability('macos', serviceId),
          /** 中文：保存音频与实时识别共用本地会话 Adapter。 */
          sessionAdapter,
        };
      }
      const capabilityProviderId =
        providerId === 'tencent-asr' ? 'tencent-asr' : 'openai';
      const capabilityServiceId =
        capabilityProviderId === 'tencent-asr'
          ? 'tencent-sentence'
          : 'openai-window';
      return {
        /** 中文：云端保存音频服务归属调用方冻结的 Provider。 */
        providerId,
        /** 中文：云端保存音频服务使用调用方冻结的 Service 标识。 */
        serviceId,
        /** 中文：当前云端保存音频能力按窗口执行单次请求。 */
        executionKind: 'unary',
        /** 中文：测试云端服务允许 BYOK 和 Server 来源。 */
        supportedSources: ['byok', 'server'],
        /** 中文：测试云端服务的计费粒度由能力描述决定。 */
        serverBillingKind:
          capabilityProviderId === 'tencent-asr' ? 'per_request' : null,
        /** 中文：云端保存音频服务能力来自对应 Service 描述。 */
        capability: getSttServiceCapability(
          capabilityProviderId,
          capabilityServiceId
        ),
        /** 中文：普通 unary Service 只注册公共执行链需要的协议适配器。 */
        adapter: {
          providerId,
          transcribe: vi.fn(),
        },
      };
    }
  ),
});

describe('createBoundAudioFileTranscriptionRuntime', () => {
  it.each(['starting', 'listening', 'stopping'] as const)(
    'does not block saved audio while physical STT capture is %s',
    async _status => {
      const deps = createDeps();
      const runtime = createBoundAudioFileTranscriptionRuntime(deps);

      await expect(runtime.transcribe(request)).resolves.toEqual({
        requestId: request.requestId,
        text: '公共链路结果',
      });
    }
  );

  it('routes macOS files through the common recording Session', async () => {
    const deps = createDeps();
    const runtime = createBoundAudioFileTranscriptionRuntime(deps);

    await expect(runtime.transcribe(request)).resolves.toEqual({
      requestId: 'file-request-1',
      text: '公共链路结果',
    });

    expect(deps.createStreamingSession).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          requestId: request.requestId,
          route: expect.objectContaining(request.route),
        }),
        context: expect.objectContaining({
          scopeKey: expect.any(String),
          sessionId: expect.any(String),
        }),
        signal: expect.any(AbortSignal),
      })
    );
    expect(deps.readFile).not.toHaveBeenCalled();
  });

  it('local_session 文件通过公共录音输入和 Session 执行，不再走专用文件旁路', async () => {
    const deps = createDeps();
    const commonSession = {
      /** 中文：公共文件 Session 返回与现有业务相同的统一文本结果。 */
      result: Promise.resolve({
        requestId: request.requestId,
        text: '公共链路结果',
      }),
      /** 中文：取消必须由公共 Session 继续传递到 Provider 生命周期。 */
      cancel: vi.fn(),
    };
    const createStreamingSession = vi.fn(() => commonSession);
    const runtime = createBoundAudioFileTranscriptionRuntime({
      ...deps,
      /** 中文：测试注入与实时 STT 共用的录音 Session 工厂。 */
      createStreamingSession,
    });

    await expect(runtime.transcribe(request)).resolves.toEqual({
      requestId: request.requestId,
      text: '公共链路结果',
    });

    expect(createStreamingSession).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          route: expect.objectContaining({
            executionKind: 'local_session',
            audioSource: 'recording',
          }),
        }),
        context: expect.objectContaining({
          sessionId: expect.any(String),
        }),
        signal: expect.any(AbortSignal),
      })
    );
  });

  it('local_session 提供保存音频协议时走 Provider 文件适配器而不是公共流式输入', async () => {
    const deps = createDeps();
    const localService = deps.providerRegistry.resolve({
      providerId: request.route.providerId,
      serviceId: request.route.serviceId,
    });
    /** 中文：模拟 macOS 原生文件协议返回完整尾部文本，验证不会被实时流截断。 */
    const storedTranscribe = vi.fn().mockResolvedValue({
      /** 中文：Provider 原生结果沿用公共 MeteredProviderResult 信封。 */
      value: {
        requestId: request.requestId,
        text: '我会按照您的指示，继续完成后面的全部回答',
      },
      finishReason: 'succeeded',
    });
    const storedCancel = vi.fn();
    const createStreamingSession = vi.fn(() => ({
      /** 中文：如果错误走公共流式路径，测试会得到这个哨兵结果。 */
      result: Promise.resolve({
        requestId: request.requestId,
        text: '错误的公共流式结果',
      }),
      cancel: vi.fn(),
    }));
    const runtime = createBoundAudioFileTranscriptionRuntime({
      ...deps,
      providerRegistry: {
        resolve: vi.fn().mockReturnValue({
          ...localService,
          /** 中文：保存音频协议只属于该 Service 的 Provider Adapter。 */
          storedAudioAdapter: {
            providerId: request.route.providerId,
            transcribe: storedTranscribe,
            cancel: storedCancel,
          },
        }),
      },
      createStreamingSession,
    });

    await expect(runtime.transcribe(request)).resolves.toEqual({
      requestId: request.requestId,
      text: '我会按照您的指示，继续完成后面的全部回答',
    });

    expect(storedTranscribe).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          requestId: request.requestId,
          storageRef: request.storageRef,
          route: expect.objectContaining(request.route),
        }),
        signal: expect.any(AbortSignal),
      })
    );
    expect(createStreamingSession).not.toHaveBeenCalled();
    expect(deps.readFile).not.toHaveBeenCalled();
    expect(storedCancel).not.toHaveBeenCalled();
  });

  it('取消保存音频时按稳定请求 ID取消 Provider 文件协议', async () => {
    const deps = createDeps();
    const localService = deps.providerRegistry.resolve({
      providerId: request.route.providerId,
      serviceId: request.route.serviceId,
    });
    /** 中文：模拟原生文件识别尚未结束，等待公共取消作用域收口。 */
    const storedTranscribe = vi.fn(
      () => new Promise<{ requestId: string; text: string }>(() => undefined)
    );
    const storedCancel = vi.fn().mockResolvedValue(undefined);
    const runtime = createBoundAudioFileTranscriptionRuntime({
      ...deps,
      providerRegistry: {
        resolve: vi.fn().mockReturnValue({
          ...localService,
          /** 中文：取消测试使用同一个 Provider 文件协议端口。 */
          storedAudioAdapter: {
            providerId: request.route.providerId,
            transcribe: storedTranscribe,
            cancel: storedCancel,
          },
        }),
      },
    });

    const pending = runtime.transcribe(request);
    await vi.waitFor(() => expect(storedTranscribe).toHaveBeenCalledOnce());
    runtime.cancel(request.requestId);

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(storedCancel).toHaveBeenCalledWith(request.requestId);
  });

  it('rejects a file request without a frozen route before choosing a provider', async () => {
    const deps = createDeps();
    const runtime = createBoundAudioFileTranscriptionRuntime(deps);

    await expect(
      runtime.transcribe({
        ...request,
        route: undefined,
      } as unknown as typeof request)
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'stt_route_required',
    });
    expect(deps.readFile).not.toHaveBeenCalled();
  });

  it('reads WAV and routes a frozen unary provider through the common client', async () => {
    const deps = createDeps();
    const runtime = createBoundAudioFileTranscriptionRuntime(deps);
    const cloudRequest = {
      ...request,
      providerId: 'tencent-asr' as const,
      /** 中文：绑定保存音频任务沿用设置层冻结的 Server 路由。 */
      route: {
        domain: 'stt' as const,
        providerId: 'tencent-asr' as const,
        /** 中文：绑定保存音频任务使用 Tencent 一句话服务。 */
        serviceId: 'tencent-sentence',
        /** 中文：Tencent 保存音频能力采用单次执行形态。 */
        executionKind: 'unary',
        /** 中文：Tencent 文件转写固定消费保存的录音。 */
        audioSource: 'recording',
        source: 'server' as const,
        /** 中文：绑定保存音频任务使用句窗提交模式。 */
        mode: 'sentence_window_commit',
        model: 'SentenceRecognition',
        selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
        fallbackReason: null,
      } satisfies SttCapabilityRoute,
      /** 中文：绑定音频所属的业务会话隔离键。 */
      scopeKey: 'session-1',
    };

    await expect(runtime.transcribe(cloudRequest)).resolves.toEqual({
      requestId: 'file-request-1',
      text: '云端结果',
    });

    expect(deps.createUnaryClient).toHaveBeenCalledWith(
      expect.objectContaining({
        route: cloudRequest.route,
        signal: expect.any(AbortSignal),
      })
    );
    const client = deps.createUnaryClient.mock.results[0]?.value;
    expect(client.transcribe).toHaveBeenCalledWith(
      expect.objectContaining({
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        /** 中文：保存音频必须保留 recording 来源身份。 */
        audioSource: 'recording',
      }),
      {
        /** 中文：绑定音频请求必须沿用启动时冻结的稳定请求 ID。 */
        requestId: 'file-request-1',
        /** 中文：绑定音频请求必须沿用启动时冻结的业务会话隔离键。 */
        scopeKey: 'session-1',
        /** 中文：绑定音频请求沿用公共 STT 会话身份。 */
        sessionId: 'stt-file-session-file-request-1',
        /** 中文：保存音频请求沿用句窗执行模式。 */
        mode: 'sentence_window_commit',
        /** 中文：句窗保存音频只交付 commit 终态。 */
        operation: 'commit',
      }
    );
  });

  it('普通 unary Service 通过公共 unary client 执行保存音频', async () => {
    const unaryAdapter = {
      /** 中文：模拟未来本地 unary Provider 的普通协议适配器。 */
      providerId: 'future-local-provider',
      transcribe: vi.fn(),
    };
    const unaryClient = {
      /** 中文：模拟由公共 STT unary 执行入口创建的客户端。 */
      transcribe: vi.fn().mockResolvedValue({ text: '通用 unary 结果' }),
    };
    const createUnaryClient = vi.fn(() => unaryClient);
    const service: SttServiceDefinition = {
      /** 中文：测试未来本地模型 Provider 的保存音频能力。 */
      providerId: 'future-local-provider',
      /** 中文：测试普通 unary Service 使用稳定标识。 */
      serviceId: 'future-local-unary',
      /** 中文：本地模型仍使用公共 unary 执行形态。 */
      executionKind: 'unary',
      /** 中文：该未来本地 Service 只允许 local 来源。 */
      supportedSources: ['local'],
      /** 中文：本地 unary 不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：能力元数据与运行时 Service 的执行形态保持一致。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-local-unary',
        supportedSources: ['local'],
        serverBillingKind: null,
      },
      /** 中文：普通 unary 只需要标准 Provider Adapter，不提供文件旁路 Adapter。 */
      adapter: unaryAdapter,
    };
    const deps = {
      ...createDeps(),
      providerRegistry: {
        resolve: vi.fn().mockReturnValue(service),
      },
      createUnaryClient,
    };
    const runtime = createBoundAudioFileTranscriptionRuntime(deps as never);
    const unaryRequest = {
      ...request,
      /** 中文：绑定音频请求使用未来本地 unary Provider 的冻结路由。 */
      route: {
        ...request.route,
        providerId: 'future-local-provider',
        serviceId: 'future-local-unary',
        executionKind: 'unary' as const,
        /** 中文：未来本地 unary 测试消费保存的录音。 */
        audioSource: 'recording' as const,
        source: 'local' as const,
        mode: 'continuous_stream' as const,
      },
    };

    await expect(runtime.transcribe(unaryRequest)).resolves.toEqual({
      requestId: request.requestId,
      text: '通用 unary 结果',
    });
    expect(createUnaryClient).toHaveBeenCalledWith(
      expect.objectContaining({
        route: unaryRequest.route,
        signal: expect.any(AbortSignal),
      })
    );
    expect(unaryClient.transcribe).toHaveBeenCalled();
    expect(unaryAdapter.transcribe).not.toHaveBeenCalled();
  });

  it('cancels native and cloud requests by stable request id', async () => {
    const deps = createDeps();
    let releaseUnary: ((value: { text: string }) => void) | undefined;
    const commonPromise = new Promise<{ requestId: string; text: string }>(
      () => undefined
    );
    const commonCancel = vi.fn();
    deps.createStreamingSession.mockReturnValueOnce({
      /** 中文：模拟公共 local_session 文件任务尚未完成。 */
      result: commonPromise,
      /** 中文：取消通过公共 Session 继续进入底层会话。 */
      cancel: commonCancel,
    });
    const unaryPromise = new Promise<{ text: string }>(resolve => {
      releaseUnary = resolve;
    });
    deps.createUnaryClient.mockReturnValueOnce({
      transcribe: vi.fn(() => unaryPromise),
    });
    const runtime = createBoundAudioFileTranscriptionRuntime(deps);

    const nativePending = runtime.transcribe(request);
    await vi.waitFor(() => {
      expect(deps.createStreamingSession).toHaveBeenCalledOnce();
    });
    runtime.cancel('file-request-1');
    await vi.waitFor(() => {
      expect(commonCancel).toHaveBeenCalledOnce();
    });
    await expect(nativePending).rejects.toMatchObject({ name: 'AbortError' });
    expect(commonCancel).toHaveBeenCalledOnce();

    const unaryPending = runtime.transcribe({
      ...request,
      requestId: 'file-request-2',
      route: {
        ...request.route,
        providerId: 'openai',
        /** 中文：云端替换路由使用 OpenAI 当前窗口服务。 */
        serviceId: 'openai-window',
        /** 中文：OpenAI 保存音频能力采用单次执行形态。 */
        executionKind: 'unary',
        source: 'byok',
        /** 中文：云端替换路由使用连续音频调度模式。 */
        mode: 'continuous_stream',
        model: 'whisper-1',
        selectionKey: 'stt:openai:byok:whisper-1',
      },
    });
    await vi.waitFor(() => {
      expect(deps.createUnaryClient).toHaveBeenCalledTimes(1);
    });
    const unaryConfig = deps.createUnaryClient.mock.calls[0]?.[0];
    runtime.cancel('file-request-2');
    expect(unaryConfig?.signal.aborted).toBe(true);
    releaseUnary?.({ text: '迟到结果' });
    await expect(unaryPending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('uses the file Provider Registry instead of branching on provider id', async () => {
    const commonResult = Promise.resolve({
      requestId: request.requestId,
      text: 'Registry 结果',
    });
    const createStreamingSession = vi.fn<
      NonNullable<BoundAudioFileTranscriptionDeps['createStreamingSession']>
    >(() => ({
      /** 中文：Registry 选中的公共 Session 返回统一文件结果。 */
      result: commonResult,
      /** 中文：Registry 选中的公共 Session 暴露取消端口。 */
      cancel: vi.fn(),
    }));
    const service = {
      /** 中文：测试保存音频服务固定归属 macOS。 */
      providerId: 'macos',
      /** 中文：测试保存音频服务使用 macOS Service 标识。 */
      serviceId: 'macos-native',
      /** 中文：测试保存音频服务使用本地会话执行形态。 */
      executionKind: 'local_session' as const,
      /** 中文：测试保存音频服务只允许 local 来源。 */
      supportedSources: ['local'] as const,
      /** 中文：测试保存音频服务不参与 Server 计费。 */
      serverBillingKind: null,
      /** 中文：测试保存音频服务能力复用 macOS Service 描述。 */
      capability: getSttServiceCapability('macos', 'macos-native'),
      /** 中文：测试保存音频服务绑定通用本地会话 Adapter。 */
      sessionAdapter: {
        /** 中文：公共 Session 负责调用本地 Service 的启动生命周期。 */
        providerId: 'macos',
        startListening: vi.fn().mockResolvedValue(undefined),
        /** 中文：保存音频由公共录音输入发送标准音频。 */
        sendAudio: vi.fn().mockResolvedValue(undefined),
        /** 中文：公共 Session 订阅归一化 Provider 事件。 */
        onEvent: vi.fn(() => () => undefined),
        /** 中文：公共 Session 负责停止本地 Service。 */
        stop: vi.fn().mockResolvedValue(undefined),
      },
    } satisfies SttServiceDefinition;
    const resolve = vi.fn().mockReturnValue(service);
    const deps = {
      ...createDeps(),
      providerRegistry: { resolve },
      createStreamingSession,
    };
    const runtime = createBoundAudioFileTranscriptionRuntime(
      deps as never
    );

    await expect(runtime.transcribe(request)).resolves.toEqual({
      requestId: request.requestId,
      text: 'Registry 结果',
    });

    expect(resolve).toHaveBeenCalledWith({
      providerId: request.route.providerId,
      serviceId: request.route.serviceId,
    });
    expect(createStreamingSession).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          route: expect.objectContaining(request.route),
          scopeKey: expect.any(String),
          sessionId: expect.any(String),
        }),
      })
    );
    expect(deps.readFile).not.toHaveBeenCalled();
  });

  it('由文件会话执行边界注入冻结路由和会话身份', async () => {
    const createStreamingSession = vi.fn<
      NonNullable<BoundAudioFileTranscriptionDeps['createStreamingSession']>
    >(() => ({
      /** 中文：公共文件 Session 返回统一结果，业务不接触 Provider 协议。 */
      result: Promise.resolve({
      /** 中文：模拟文件 Provider 返回的统一文本结果。 */
      requestId: request.requestId,
      text: '冻结上下文结果',
      }),
      /** 中文：公共文件 Session 提供与实时 STT 一致的取消端口。 */
      cancel: vi.fn(),
    }));
    const service = {
      /** 中文：测试通过 Registry 选择 macOS 保存音频 Service。 */
      providerId: 'macos',
      /** 中文：测试使用 macOS 原生保存音频 Service。 */
      serviceId: 'macos-native',
      /** 中文：测试保存音频 Service 使用本地会话形态。 */
      executionKind: 'local_session' as const,
      /** 中文：测试保存音频 Service 只允许本地来源。 */
      supportedSources: ['local'] as const,
      /** 中文：测试保存音频 Service 不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：测试保存音频 Service 的能力元数据。 */
      capability: getSttServiceCapability('macos', 'macos-native'),
      /** 中文：测试保存音频 Service 绑定通用本地会话 Adapter。 */
      sessionAdapter: {
        /** 中文：公共 Session 负责调用本地 Service 的启动生命周期。 */
        providerId: 'macos',
        startListening: vi.fn().mockResolvedValue(undefined),
        /** 中文：保存音频由公共录音输入发送标准音频。 */
        sendAudio: vi.fn().mockResolvedValue(undefined),
        /** 中文：公共 Session 订阅归一化 Provider 事件。 */
        onEvent: vi.fn(() => () => undefined),
        /** 中文：公共 Session 负责停止本地 Service。 */
        stop: vi.fn().mockResolvedValue(undefined),
      },
    } satisfies SttServiceDefinition;
    const resolve = vi.fn().mockReturnValue(service);
    const deps = {
      ...createDeps(),
      providerRegistry: { resolve },
      createStreamingSession,
    };
    const runtime = createBoundAudioFileTranscriptionRuntime(
      deps as never
    );

    await runtime.transcribe({
      ...request,
      /** 中文：验证执行边界会补齐缺失的文件会话作用域。 */
      scopeKey: undefined,
      /** 中文：验证执行边界会补齐缺失的文件会话身份。 */
      sessionId: undefined,
    });

    const providerInput = createStreamingSession.mock.calls[0]?.[0];
    expect(resolve).toHaveBeenCalledWith({
      providerId: request.route.providerId,
      serviceId: request.route.serviceId,
    });
    expect(providerInput?.request.route).not.toBe(request.route);
    expect(Object.isFrozen(providerInput?.request.route)).toBe(true);
    expect(providerInput?.request.scopeKey).toEqual(expect.any(String));
    expect(providerInput?.request.sessionId).toEqual(expect.any(String));
  });

  it('保存音频遇到 streaming Service 时交给统一 Session 输入链', async () => {
    const streamingSession = {
      /** 中文：模拟公共 streaming Session 返回的最终文件转写结果。 */
      result: Promise.resolve({
        requestId: 'streaming-file-request',
        text: '保存音频流式结果',
      }),
      /** 中文：取消必须真正进入公共长连接取消边界。 */
      cancel: vi.fn(),
    };
    const service: SttServiceDefinition = {
      /** 中文：测试长连接文件输入归属未来 Provider。 */
      providerId: 'future-provider',
      /** 中文：测试使用长连接 Service。 */
      serviceId: 'future-long-stream',
      /** 中文：保存音频不改变 Provider 的 streaming 执行形态。 */
      executionKind: 'streaming',
      /** 中文：测试 Service 使用 BYOK 来源。 */
      supportedSources: ['byok'],
      /** 中文：BYOK 不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：测试能力描述声明 streaming。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
      },
      /** 中文：Provider 只提供长连接 Adapter，不提供保存音频旁路 Adapter。 */
      streamingAdapter: {
        /** 中文：长连接 Adapter 归属测试 Provider。 */
        providerId: 'future-provider',
        /** 中文：实际 Session 由统一文件输入测试替身提供。 */
        open: vi.fn(),
      },
    };
    const resolve = vi.fn().mockReturnValue(service);
    const createStreamingSession = vi.fn().mockReturnValue(streamingSession);
    const runtime = createBoundAudioFileTranscriptionRuntime({
      /** 中文：文件运行时只通过 Registry 识别 Service 形态。 */
      providerRegistry: { resolve },
      /** 中文：文件音频通过公共 Session 输入工厂交给 streaming 执行。 */
      createStreamingSession,
    });

    const streamingRequest = {
      ...request,
      /** 中文：测试保存音频使用长连接 Provider 路由。 */
      route: {
        ...request.route,
        providerId: 'future-provider',
        serviceId: 'future-long-stream',
        executionKind: 'streaming' as const,
        /** 中文：文件长连接测试消费保存的录音。 */
        audioSource: 'recording' as const,
        source: 'byok' as const,
        mode: 'continuous_stream' as const,
      },
    };

    await expect(runtime.transcribe(streamingRequest)).resolves.toEqual({
      requestId: 'streaming-file-request',
      text: '保存音频流式结果',
    });
    expect(createStreamingSession).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining(streamingRequest),
        context: expect.objectContaining({
          scopeKey: expect.any(String),
          sessionId: expect.any(String),
        }),
        signal: expect.any(AbortSignal),
      })
    );
  });

  it('保存音频 Session 失败时保留执行阶段和底层原因', async () => {
    const deps = createDeps();
    const cause = new Error('sherpa session failed');
    deps.createStreamingSession.mockReturnValueOnce({
      /** 中文：模拟本地模型 Session 在执行期间失败。 */
      result: Promise.reject(cause),
      /** 中文：失败后仍必须提供真实资源释放入口。 */
      cancel: vi.fn(),
    });
    const runtime = createBoundAudioFileTranscriptionRuntime(deps);

    await expect(runtime.transcribe(request)).rejects.toMatchObject({
      code: 'stt_file_transcription_failed',
      stage: 'session',
      providerId: 'macos',
      serviceId: 'macos-native',
      requestId: request.requestId,
      causeMessage: 'sherpa session failed',
    });
  });
});
