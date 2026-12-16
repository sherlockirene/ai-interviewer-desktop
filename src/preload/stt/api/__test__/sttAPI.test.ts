// Unit tests for the preload STT API bridge behavior.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STT_IPC_CHANNELS } from '@shared/stt/ipc';
import { AUTHORIZATION_CENTER_IPC_CHANNELS } from '@shared/permissions/authorizationIpc';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttLocalSessionAdapter,
  SttLocalProviderSessionEvent,
  SttProviderAdapter,
  SttProviderSession,
  SttStreamingProviderAdapter,
} from 'preload/ai/request/stt/sttProviderAdapter';
import {
  createSttProviderRegistry,
  type SttServiceDefinition,
} from 'preload/ai/request/stt/sttProviderRegistry';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import type { AudioChunk } from 'shared/audio/types';
import type { SttAudioSourceRegistry } from '../../../audio/sttAudioSourceRegistry';
import { createAiCapabilityRuntime } from 'preload/ai/aiCapabilityRuntime';
import { createSttAPI as createSttAPIRuntime } from '../sttApi';

type SttAPIOptions = Parameters<typeof createSttAPIRuntime>[0];

/** 中文：测试默认从运行时装配根取得 Registry，模拟真实 preload 注入关系。 */
const createSttAPI = (options: Partial<SttAPIOptions> = {}) =>
  createSttAPIRuntime({
    /** 中文：每个测试 API 实例使用独立的完整 STT Registry。 */
    providerRegistry: createAiCapabilityRuntime().sttProviderRegistry,
    ...options,
  });

const createTestWav = (): Uint8Array =>
  new Uint8Array([
    82, 73, 70, 70, 44, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32,
    16, 0, 0, 0, 1, 0, 1, 0, 128, 62, 0, 0, 0, 125, 0, 0, 2, 0,
    16, 0, 100, 97, 116, 97, 4, 0, 0, 0, 1, 0, 2, 0,
  ]);

const createGrantedAuthorizationResult = (
  /** 中文：测试权限中心需要返回的全局权限车道。 */
  lane: 'global_mic' | 'provider_speech' | 'screen_capture',
  /** 中文：测试当前调用处于探测还是授权阶段。 */
  phase: 'detect_result' | 'authorize_result'
) => ({
  /** 中文：测试权限请求的稳定关联标识。 */
  requestId: `authorization-test-${lane}`,
  /** 中文：测试权限结果所属的全局权限车道。 */
  lane,
  /** 中文：测试权限结果所属的权限中心阶段。 */
  phase,
  /** 中文：测试权限已经成功获得。 */
  resultCode: 'ok' as const,
  /** 中文：测试权限中心将本次操作标记为成功。 */
  ok: true,
  /** 中文：测试权限快照的固定观测时间。 */
  observedAt: 1_000,
  /** 中文：测试没有额外的恢复动作。 */
  actionPath: [] as string[],
  /** 中文：测试没有额外的恢复动作建议。 */
  recoveryActions: ['none' as const],
  ...(lane === 'global_mic'
    ? {
        /** 中文：测试全局麦克风权限已授权。 */
        globalMic: {
          status: 'granted' as const,
          needsAttention: false,
          recommendedAction: 'none' as const,
        },
      }
    : lane === 'provider_speech'
      ? {
          /** 中文：测试 macOS 语音识别权限已授权。 */
          providerSpeech: {
            speechStatus: 'authorized' as const,
            needsAttention: false,
            recommendedAction: 'none' as const,
          },
        }
      : {
        /** 中文：测试系统音频捕获权限已授权。 */
        screenCapture: {
          status: 'granted' as const,
          needsAttention: false,
          recommendedAction: 'none' as const,
          requiresManualSetup: false,
        },
      }),
});

let invokeMock: ReturnType<typeof vi.fn>;
let onMock: ReturnType<typeof vi.fn>;
let removeListenerMock: ReturnType<typeof vi.fn>;

const batchControllerMocks = vi.hoisted(() => ({
  start: vi.fn().mockResolvedValue(undefined),
  stop: vi.fn().mockResolvedValue(undefined),
  setExecutionRoute: vi.fn(),
  setLanguage: vi.fn(),
  commitNow: vi.fn().mockResolvedValue(undefined),
  clearNow: vi.fn().mockResolvedValue(undefined),
  previewNow: vi.fn().mockResolvedValue(undefined),
  debugRefineNow: vi.fn().mockResolvedValue(undefined),
  optionsRef: { current: null as Record<string, unknown> | null },
}));

const createRoute = (
  /** 中文：测试路由使用的 Provider。 */
  providerId: 'macos' | 'openai' | 'tencent-asr',
  /** 中文：测试路由使用的本地、BYOK 或 Server 来源。 */
  source: 'local' | 'byok' | 'server'
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：本次测试请求冻结的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'macos'
        ? 'macos-native'
        : providerId === 'openai'
          ? 'openai-window'
          : 'tencent-sentence',
    /** 中文：macOS 使用本地会话，其余测试 Provider 使用单次请求。 */
    executionKind: providerId === 'macos' ? 'local_session' : 'unary',
    /** 中文：测试路由冻结对应的音频调度模式。 */
    mode:
      providerId === 'tencent-asr'
        ? 'sentence_window_commit'
        : 'continuous_stream',
    /** 中文：默认 Batch 测试冻结设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：本次测试请求冻结的执行来源。 */
    source,
    /** 中文：本地能力没有模型，云端使用测试模型。 */
    model: providerId === 'macos' ? null : 'test-model',
    /** 中文：本次测试路由的稳定选择身份。 */
    selectionKey: `stt:${providerId}:${source}`,
    /** 中文：测试不模拟自动降级。 */
    fallbackReason: null,
  });

const createFutureLocalRoute = (): SttCapabilityRoute<string> =>
  Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：模拟未来的 Windows 或本地模型 Provider。 */
    providerId: 'future-local',
    /** 中文：模拟未来本地长时识别 Service。 */
    serviceId: 'future-local-session',
    /** 中文：本地 Provider 采用统一 local session 执行形态。 */
    executionKind: 'local_session' as const,
    /** 中文：本地识别使用连续音频调度模式。 */
    mode: 'continuous_stream' as const,
    /** 中文：未来本地会话冻结设备音频来源。 */
    audioSource: 'audio_device' as const,
    /** 中文：本地来源由 Service 能力描述决定。 */
    source: 'local' as const,
    /** 中文：本地识别不需要云端模型标识。 */
    model: null,
    /** 中文：未来本地 Service 的稳定选择身份。 */
    selectionKey: 'stt:future-local:local::future-local-session',
    /** 中文：测试不模拟设置层 fallback。 */
    fallbackReason: null,
  });

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
    on: (...args: unknown[]) => onMock(...args),
    removeListener: (...args: unknown[]) => removeListenerMock(...args),
  },
}));

vi.mock('../../../audio/SystemAudioInput', () => ({
  SystemAudioInput: class TestSystemAudioInput {
    /** 中文：测试替身接收公共音频监听器，但不启动真实系统捕获。 */
    onData(
      /** 中文：测试替身需要记录的统一音频块监听器。 */
      _listener: (chunk: AudioChunk) => void
    ): void {}

    /** 中文：测试替身移除公共音频监听器，保持测试环境无副作用。 */
    offData(
      /** 中文：测试替身需要移除的统一音频块监听器。 */
      _listener: (chunk: AudioChunk) => void
    ): void {}

    /** 中文：测试替身模拟采集启动成功，不访问 Electron 捕获 API。 */
    async start(
      /** 中文：测试替身接收的来源采集配置。 */
      _config: unknown
    ): Promise<void> {}

    /** 中文：测试替身模拟采集停止成功。 */
    async stop(): Promise<void> {}
    /** 中文：模拟带确认的实时采集尾音交付。 */
    async flushPendingAudio(): Promise<void> {}
  },
}));

vi.mock('../../orchestration/batch/controller/batchController', () => ({
  createSttBatchController: vi.fn((options: Record<string, unknown>) => {
    batchControllerMocks.optionsRef.current = options;
    return batchControllerMocks;
  }),
}));

describe('createSttAPI (macos provider)', () => {
  it.each([
    createRoute('macos', 'local'),
    createRoute('tencent-asr', 'byok'),
    createRoute('tencent-asr', 'server'),
    ...(['byok', 'server'] as const).map(source => ({
      ...createRoute('tencent-asr', source),
      /** 中文：腾讯连续识别使用独立 Service 与长会话执行形态。 */
      serviceId: 'tencent-realtime',
      executionKind: 'streaming' as const,
      mode: 'continuous_stream' as const,
    })),
  ].flatMap(route => (['audio_device', 'system_audio'] as const).map(audioSource => ({
    ...route,
    /** 中文：矩阵覆盖设备与系统来源，不从 Provider 推断音频输入。 */
    audioSource,
  }))))(
    '$source/$executionKind/$audioSource 准备失败时释放采集且不启动证据与识别',
    async route => {
      const audioCaptureSession = {
        /** 中文：模拟设备忙碌，失败必须发生在任何 Provider 请求前。 */
        prepare: vi.fn().mockRejectedValue(new DOMException('设备忙碌', 'NotReadableError')),
        /** 中文：公共失败路径必须释放本次准备持有的采集资源。 */
        cancelPreparation: vi.fn().mockResolvedValue(undefined),
        onData: vi.fn(), offData: vi.fn(),
        start: vi.fn(), stop: vi.fn(),
      } as unknown as NonNullable<SttAPIOptions['audioCaptureSession']>;
      const audioEvidenceCapture = {
        /** 中文：没有准备好的音频时不能开始保存证据。 */
        start: vi.fn(), appendChunk: vi.fn(),
        finalizeAndRotate: vi.fn().mockResolvedValue(null),
        stop: vi.fn().mockResolvedValue(null),
      };
      const api = createSttAPI({
        audioCaptureSession, audioEvidenceCapture,
        /** 中文：仅使 Server 通过登录前置检查，不替换识别和计费执行器。 */
        authStore: { getSnapshot: () => ({ status: 'authenticated' }) } as SttAPIOptions['authStore'],
      });
      await expect(api.startListeningWithRoute?.({ route })).rejects.toMatchObject({ code: 'retryable' });
      expect(audioCaptureSession.prepare).toHaveBeenCalledOnce();
      expect(audioCaptureSession.cancelPreparation).toHaveBeenCalledOnce();
      expect(audioCaptureSession.start).not.toHaveBeenCalled();
      expect(audioEvidenceCapture.start).not.toHaveBeenCalled();
      expect(batchControllerMocks.start).not.toHaveBeenCalled();
      expect(invokeMock).not.toHaveBeenCalledWith(STT_IPC_CHANNELS.start, expect.anything());
    }
  );

  it('未注入 Provider Registry 时拒绝创建 STT API', () => {
    expect(() => createSttAPIRuntime({} as never)).toThrow(
      'stt_provider_registry_required'
    );
  });

  it('不从 STT API 暴露 macOS 权限操作', () => {
    const api = createSttAPI();

    expect(api).not.toHaveProperty('getMacosAuthorizationStatus');
    expect(api).not.toHaveProperty('requestMacosAuthorization');
  });

  it('没有活动 Route 时不隐式调用 macOS 辅助 Adapter', async () => {
    const api = createSttAPI();

    await expect(api.listInputDevices?.()).resolves.toEqual([]);
    await api.updateConfig?.({ autoCommitSilenceMs: 1200 });

    expect(invokeMock).not.toHaveBeenCalledWith(STT_IPC_CHANNELS.listDevices);
    expect(invokeMock).not.toHaveBeenCalledWith(
      STT_IPC_CHANNELS.updateConfig,
      { autoCommitSilenceMs: 1200 }
    );
  });

  it('Batch 音频会话消费装配根注入的 Source Registry', async () => {
    const audioSource = {
      /** 中文：测试来源接收公共音频监听器。 */
      onData: vi.fn(),
      /** 中文：测试来源解除公共音频监听器。 */
      offData: vi.fn(),
      /** 中文：测试来源模拟启动成功。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试来源模拟停止成功。 */
      stop: vi.fn().mockResolvedValue(undefined),
    };
    const audioSourceRegistry = {
      /** 中文：测试 Source Registry 返回指定来源端口。 */
      create: vi.fn(() => audioSource),
      /** 中文：测试 Source Registry 声明设备来源不额外需要系统权限。 */
      resolve: vi.fn(() => ({
        kind: 'audio_device' as const,
        requiredPermissions: [],
        create: vi.fn(() => audioSource),
      })),
    } as unknown as SttAudioSourceRegistry;

    createSttAPI({ audioSourceRegistry });
    const batchSession = batchControllerMocks.optionsRef.current?.session as {
      /** 中文：测试读取 Batch Controller 使用的公共音频会话。 */
      start: (config: unknown) => Promise<void>;
      /** 中文：测试停止 Batch Controller 使用的公共音频会话。 */
      stop: () => Promise<void>;
    };

    await batchSession.start({
      /** 中文：测试调用显式携带设备来源，避免从旧 mode 字段推断来源。 */
      audioSource: 'audio_device',
      deviceId: 'mic-1',
    });
    expect(audioSourceRegistry.create).toHaveBeenCalledWith('audio_device');
    await batchSession.stop();
    expect(audioSource.stop).toHaveBeenCalledOnce();
  });

  it('实时启动使用冻结路由的音频来源，不被旧配置覆盖', async () => {
    const audioInput = {
      /** 中文：测试输入端口接收公共运行时注册的音频监听器。 */
      onData: vi.fn(),
      /** 中文：测试输入端口移除公共运行时注册的音频监听器。 */
      offData: vi.fn(),
      /** 中文：测试输入端口模拟设备采集启动。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试输入端口模拟设备采集停止。 */
      stop: vi.fn().mockResolvedValue(undefined),
    };
    const audioSourceRegistry = {
      /** 中文：来源注册表必须按冻结路由创建设备输入，而不是读取旧配置。 */
      create: vi.fn(() => audioInput),
      /** 中文：测试来源声明本次设备采集不额外需要系统权限。 */
      resolve: vi.fn(() => ({
        kind: 'audio_device' as const,
        requiredPermissions: [],
        create: vi.fn(() => audioInput),
      })),
    } as unknown as SttAudioSourceRegistry;
    const api = createSttAPI({ audioSourceRegistry });

    await api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
      config: {
        /** 中文：故意传入与冻结路由冲突的旧系统来源配置。 */
        audioSource: 'system_audio',
      },
    });

    expect(audioSourceRegistry.create).toHaveBeenCalledWith('audio_device');
    await api.stopListening?.();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    invokeMock = vi.fn().mockImplementation(
      (channel: string, input?: { lane?: 'global_mic' | 'screen_capture' }) => {
        if (
          channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect ||
          channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
        ) {
          const lane = input?.lane ?? 'global_mic';
          return Promise.resolve(
            createGrantedAuthorizationResult(
              lane,
              channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect
                ? 'detect_result'
                : 'authorize_result'
            )
          );
        }
        if (channel === STT_IPC_CHANNELS.start) {
          return Promise.resolve(undefined);
        }
        if (channel === STT_IPC_CHANNELS.stop) {
          return Promise.resolve(null);
        }
        return Promise.resolve(undefined);
      }
    );
    onMock = vi.fn();
    removeListenerMock = vi.fn();
  });

  it('按 Provider + Service 将通用凭证校验委托给对应 Adapter', async () => {
    const api = createSttAPI();

    await expect(
      api.validateCredentials?.({
        /** 中文：通用校验请求使用 OpenAI Provider。 */
        providerId: 'openai',
        /** 中文：通用校验请求使用 OpenAI 窗口 Service。 */
        serviceId: 'openai-window',
        /** 中文：测试用户自己的 BYOK 来源。 */
        source: 'byok',
        /** 中文：Provider 专属字段保持不透明并由 Adapter 解释。 */
        credentials: { apiKey: 'openai-key' },
      })
    ).resolves.toEqual({ ok: true });

    await expect(
      api.validateCredentials?.({
        /** 中文：通用校验请求使用 Tencent Provider。 */
        providerId: 'tencent-asr',
        /** 中文：通用校验请求使用 Tencent 一句话 Service。 */
        serviceId: 'tencent-sentence',
        /** 中文：测试用户自己的 BYOK 来源。 */
        source: 'byok',
        /** 中文：空凭证必须由 Tencent Adapter 映射为配置错误。 */
        credentials: { secretId: '', secretKey: '' },
      })
    ).resolves.toMatchObject({
      ok: false,
      error: { code: 'provider_not_configured' },
    });
  });

  it('按 Provider + Service 将流式凭证校验委托给 streaming Adapter', async () => {
    const validateCredentials = vi.fn().mockResolvedValue({ ok: true });
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试流式适配器负责自己的凭证验证协议。 */
      providerId: 'future-provider',
      /** 中文：测试流式适配器只接受公共 Service 校验输入。 */
      validateCredentials,
      /** 中文：本测试只验证设置校验，不建立真实流式会话。 */
      open: vi.fn(),
    };
    const capability = getSttServiceCapability('openai', 'openai-window');
    const providerRegistry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下注册一个流式 BYOK Service。 */
        providerId: 'future-provider',
        services: [
          {
            /** 中文：测试 Service 归属未来 Provider。 */
            providerId: 'future-provider',
            /** 中文：测试 Service 的稳定身份。 */
            serviceId: 'future-streaming',
            /** 中文：测试 Service 使用公共 streaming 执行形态。 */
            executionKind: 'streaming',
            /** 中文：测试 Service 只允许用户自有 BYOK 凭据。 */
            supportedSources: ['byok'],
            /** 中文：BYOK 流式 Service 不产生 Server 计费。 */
            serverBillingKind: null,
            /** 中文：复用现有能力字段，只替换测试 Service 身份和执行形态。 */
            capability: {
              ...capability,
              serviceId: 'future-streaming',
              executionKind: 'streaming',
              supportedSources: ['byok'],
            },
            /** 中文：绑定上面的流式协议适配器。 */
            streamingAdapter,
          },
        ],
      },
    ]);
    const api = createSttAPI({ providerRegistry });

    await expect(
      api.validateCredentials?.({
        /** 中文：校验请求使用测试 Provider。 */
        providerId: 'future-provider',
        /** 中文：校验请求明确指定流式 Service。 */
        serviceId: 'future-streaming',
        /** 中文：校验来源是用户自有凭据。 */
        source: 'byok',
        /** 中文：凭据字段保持不透明，由 Adapter 解释。 */
        credentials: { apiKey: 'future-key' },
      })
    ).resolves.toEqual({ ok: true });
    expect(validateCredentials).toHaveBeenCalledWith({
      /** 中文：适配器收到完整 Provider/Service 身份。 */
      providerId: 'future-provider',
      serviceId: 'future-streaming',
      source: 'byok',
      credentials: { apiKey: 'future-key' },
    });
  });

  it('starts, rotates and stops the shared audio evidence capture independently', async () => {
    const remoteSegment = {
      segmentId: 'remote-1',
      audioParty: 'remote' as const,
      durationSec: 1,
      effectiveSpeechSec: 0.8,
      storageRef: '/recordings/remote-1.wav',
      capturedAt: 120,
      captureConfig: { mode: 'device' },
    };
    const audioEvidenceCapture = {
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(remoteSegment),
      stop: vi.fn().mockResolvedValue(remoteSegment),
    };
    const api = createSttAPI({ audioEvidenceCapture });
    expect(batchControllerMocks.optionsRef.current?.audioEvidenceCapture).toBe(
      audioEvidenceCapture
    );
    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
      config: {
        /** 中文：测试显式冻结外置设备音频来源。 */
        audioSource: 'audio_device',
        deviceId: 'remote-device',
      },
    });
    expect(batchControllerMocks.start).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'global_mic' }
    );
    expect(audioEvidenceCapture.start).toHaveBeenCalledWith({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'device',
      audioParty: 'remote',
      captureConfig: {
        mode: 'device',
        deviceId: 'remote-device',
      },
    });
    await expect(api.finalizeRemoteAudioSegment?.()).resolves.toBe(
      remoteSegment
    );
    expect(batchControllerMocks.stop).not.toHaveBeenCalled();

    await expect(api.stopListening?.()).resolves.toBe(remoteSegment);
    expect(audioEvidenceCapture.stop).toHaveBeenCalledTimes(1);
  });

  it('Batch 自动终态通过协调器停止公共证据且后续 stop 不重复停止', async () => {
    const audioEvidenceCapture = {
      /** 中文：Batch 失败终态需要由公共协调器封存证据。 */
      start: vi.fn(),
      /** 中文：测试不发送音频块，只验证终态收口。 */
      appendChunk: vi.fn(),
      /** 中文：测试不触发发送边界旋转。 */
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      /** 中文：公共证据停止操作必须保持幂等。 */
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({ audioEvidenceCapture });

    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
      config: {
        /** 中文：测试使用设备音频来源启动 Batch。 */
        audioSource: 'audio_device',
        deviceId: 'remote-device',
      },
    });

    const onSessionTerminal = batchControllerMocks.optionsRef.current
      ?.onSessionTerminal as
      | ((reason: 'failed' | 'timeout') => Promise<void>)
      | undefined;
    expect(onSessionTerminal).toBeDefined();
    await onSessionTerminal?.('failed');

    expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();
    await api.stopListening?.();
    expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();
  });

  it('公共音频证据启动失败通过独立事件交付，且不阻断 STT 主链路', async () => {
    const evidenceError = new Error('recording directory unavailable');
    const audioEvidenceCapture = {
      /** 中文：模拟公共证据文件初始化失败。 */
      start: vi.fn(() => {
        throw evidenceError;
      }),
      /** 中文：启动失败后不会追加音频。 */
      appendChunk: vi.fn(),
      /** 中文：测试替身没有可封存片段。 */
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      /** 中文：停止调用仍保持公共清理幂等。 */
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({ audioEvidenceCapture });
    const onAudioEvidenceError = vi.fn();
    const unsubscribe = api.onAudioEvidenceError?.(onAudioEvidenceError);

    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
      config: {
        /** 中文：测试使用设备音频启动 Batch STT。 */
        audioSource: 'audio_device',
        deviceId: 'remote-device',
      },
    });

    expect(batchControllerMocks.start).toHaveBeenCalledOnce();
    expect(onAudioEvidenceError).toHaveBeenCalledWith(
      expect.objectContaining({
        /** 中文：证据错误使用统一可重试错误码。 */
        code: 'retryable',
        /** 中文：错误原因明确指出失败发生在启动阶段。 */
        reason: 'audio_evidence_start_failed',
      }),
      expect.objectContaining({ sessionId: expect.any(String) })
    );
    unsubscribe?.();
  });

  it('公共音频证据旋转和停止失败通过同一事件交付，不伪造空成功', async () => {
    const audioEvidenceCapture = {
      /** 中文：公共证据正常启动。 */
      start: vi.fn(),
      /** 中文：测试不发送音频块。 */
      appendChunk: vi.fn(),
      /** 中文：模拟发送边界保存失败。 */
      finalizeAndRotate: vi
        .fn()
        .mockRejectedValueOnce(new Error('rotate persist failed')),
      /** 中文：模拟停止边界保存失败。 */
      stop: vi.fn().mockRejectedValueOnce(new Error('stop persist failed')),
    };
    const api = createSttAPI({ audioEvidenceCapture });
    const onAudioEvidenceError = vi.fn();
    const unsubscribe = api.onAudioEvidenceError?.(onAudioEvidenceError);

    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
      config: {
        /** 中文：测试使用设备音频启动 Batch STT。 */
        audioSource: 'audio_device',
        deviceId: 'remote-device',
      },
    });

    await expect(api.finalizeRemoteAudioSegment?.()).resolves.toBeNull();
    await expect(api.stopListening?.()).resolves.toBeNull();

    expect(onAudioEvidenceError).toHaveBeenCalledTimes(2);
    expect(onAudioEvidenceError).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        /** 中文：旋转失败必须保留独立的阶段原因。 */
        reason: 'audio_evidence_finalize_failed',
      }),
      expect.anything()
    );
    expect(onAudioEvidenceError).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        /** 中文：停止保存失败必须保留独立的阶段原因。 */
        reason: 'audio_evidence_stop_failed',
      }),
      expect.anything()
    );
    unsubscribe?.();
  });

  it('按 streaming Service 进入公共长会话，不再把云端长连接送进批处理控制器', async () => {
    let providerListener:
      | Parameters<SttProviderSession['onEvent']>[0]
      | undefined;
    const providerSession: SttProviderSession = {
      finalizeCurrentTurn: vi.fn().mockResolvedValue({ text: '确认当前问题', boundary: { sessionId: 'stt-test', segmentId: 1 } }),
      /** 中文：测试 Provider 记录公共运行时发送的 WAV 片段。 */
      sendAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试正常停止返回统一 STT 结果。 */
      stop: vi.fn().mockResolvedValue({
        value: {
          text: '流式最终结果',
          segments: [],
          createdAt: 1_000,
          source: 'device',
        },
      }),
      /** 中文：测试取消真正释放云端会话。 */
      cancel: vi.fn().mockResolvedValue(undefined),
      /** 中文：保存 Provider 增量事件监听器。 */
      onEvent: vi.fn(listener => {
        providerListener = listener;
        return () => {
          providerListener = undefined;
        };
      }),
    };
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只负责打开云端长连接。 */
      providerId: 'future-provider',
      /** 中文：实际 Service 由 Registry 注入公共执行层。 */
      open: vi.fn().mockResolvedValue(providerSession),
    };
    const streamingService: SttServiceDefinition = {
      /** 中文：Service 归属未来 Provider。 */
      providerId: 'future-provider',
      /** 中文：Service 使用稳定长连接标识。 */
      serviceId: 'future-long-stream',
      /** 中文：入口应按 streaming 形态分派。 */
      executionKind: 'streaming',
      /** 中文：测试 Service 使用 BYOK 来源。 */
      supportedSources: ['byok'],
      /** 中文：BYOK 流式请求不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：能力元数据与 Service 执行形态保持一致。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
        supportedSources: ['byok'],
      },
      /** 中文：绑定厂商长连接协议适配器。 */
      streamingAdapter,
    };
    const providerRegistry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [streamingService],
      },
    ]);
    let captureListener: ((chunk: AudioChunk) => void) | undefined;
    const audioCaptureSession = {
      flushPendingAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：记录公共运行时注册的音频监听器。 */
      onData: vi.fn((listener: (chunk: AudioChunk) => void) => {
        captureListener = listener;
      }),
      /** 中文：移除公共运行时的音频监听器。 */
      offData: vi.fn((listener: (chunk: AudioChunk) => void) => {
        if (captureListener === listener) {
          captureListener = undefined;
        }
      }),
      /** 中文：模拟启动底层音频采集。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：模拟停止底层音频采集。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } as any;
    const audioEvidenceCapture = {
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({
      /** 中文：生产入口必须消费注入的 Service Registry。 */
      providerRegistry,
      /** 中文：测试用采集端口替代真实 SystemAudioInput。 */
      audioCaptureSession,
      audioEvidenceCapture,
    });
    const partialListener = vi.fn();
    api.onPartial?.(partialListener);
    const levelListener = vi.fn();
    api.onLevel?.(levelListener);

    await api.startListeningWithRoute?.({
      route: {
        /** 中文：测试路由固定属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：设置层冻结未来 Provider。 */
        providerId: 'future-provider',
        /** 中文：设置层冻结未来长连接 Service。 */
        serviceId: 'future-long-stream',
        /** 中文：设置层冻结 streaming 执行形态。 */
        executionKind: 'streaming',
        /** 中文：设置层冻结连续识别模式。 */
        mode: 'continuous_stream',
        /** 中文：设置层冻结设备音频来源。 */
        audioSource: 'audio_device',
        /** 中文：本次请求使用 BYOK 来源。 */
        source: 'byok',
        /** 中文：冻结 Provider 模型。 */
        model: 'future-model',
        /** 中文：冻结设置选择身份。 */
        selectionKey:
          'stt:future-provider:byok:future-model:future-long-stream',
        /** 中文：测试不模拟自动降级。 */
        fallbackReason: null,
      },
      config: {
        /** 中文：测试显式冻结未来 Provider 使用的设备音频来源。 */
        audioSource: 'audio_device',
        deviceId: 'future-device',
      },
    });
    expect(api.canFinalizeCurrentTurn()).toBe(true);
    await expect(api.finalizeCurrentTurn()).resolves.toEqual({ text: '确认当前问题', boundary: { sessionId: 'stt-test', segmentId: 1 } });
    captureListener?.({
      /** 中文：测试设备音频使用公共 PCM16 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试注入一个最小音频片段。 */
      data: new Int16Array([10000, 10000]),
      /** 中文：测试音频片段的采集时间。 */
      timestamp: 1_001,
      /** 中文：测试音频来自设备。 */
      source: 'device',
    });
    await vi.waitFor(() => {
      expect(providerSession.sendAudio).toHaveBeenCalledOnce();
    });
    expect(levelListener).toHaveBeenCalledWith(expect.objectContaining({ speechActive: true }));
    providerListener?.({ phase: 'partial', text: '流式增量' });

    expect(partialListener).toHaveBeenCalledWith(
      '流式增量',
      expect.objectContaining({ sessionId: expect.any(String) }),
      expect.objectContaining({ providerId: 'future-provider' })
    );
    expect(batchControllerMocks.start).not.toHaveBeenCalled();

    await api.stopListening?.();
    expect(levelListener).toHaveBeenLastCalledWith(expect.objectContaining({ speechActive: false, bufferedSeconds: 0 }));
    expect(providerSession.stop).toHaveBeenCalledOnce();
    expect(audioCaptureSession.stop).toHaveBeenCalledOnce();
  });

  it('本地 streaming 模型进入公共长会话且不要求 Server 来源', async () => {
    let providerListener:
      | Parameters<SttProviderSession['onEvent']>[0]
      | undefined;
    const providerSession: SttProviderSession = {
      /** 中文：测试本地 Whisper 长连接接收公共音频片段。 */
      sendAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试本地模型正常结束并返回统一最终文本。 */
      stop: vi.fn().mockResolvedValue({
        value: {
          text: '本地流式结果',
          segments: [],
          createdAt: 1_200,
          source: 'device',
        },
      }),
      /** 中文：本地模型取消只释放模型会话，不涉及 Server 计费。 */
      cancel: vi.fn().mockResolvedValue(undefined),
      /** 中文：保存本地模型已归一化的会话事件监听器。 */
      onEvent: vi.fn(listener => {
        providerListener = listener;
        return () => {
          providerListener = undefined;
        };
      }),
    };
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：本地模型 Adapter 只负责本地协议和会话。 */
      providerId: 'local-whisper',
      /** 中文：公共 Session 负责打开、发送和关闭生命周期。 */
      open: vi.fn().mockResolvedValue(providerSession),
    };
    const serviceCapability = {
      ...getSttServiceCapability('openai', 'openai-window'),
      /** 中文：本地 Whisper 长连接 Service 使用独立稳定标识。 */
      serviceId: 'local-whisper-stream',
      /** 中文：本地模型按音频块持续交互。 */
      executionKind: 'streaming' as const,
      /** 中文：该 Service 只允许 local 来源。 */
      supportedSources: ['local'] as const,
      /** 中文：本地请求不进入 Server 计费。 */
      serverBillingKind: null,
    };
    const providerRegistry = createSttProviderRegistry([
      {
        /** 中文：测试 Registry 只装配本地 Whisper Provider。 */
        providerId: 'local-whisper',
        services: [
          {
            /** 中文：Service 与 Adapter 属于同一 Provider。 */
            providerId: 'local-whisper',
            /** 中文：本地 Whisper streaming Service 的稳定标识。 */
            serviceId: 'local-whisper-stream',
            /** 中文：请求形态是公共 streaming Session。 */
            executionKind: 'streaming',
            /** 中文：本次请求来源是 local。 */
            supportedSources: ['local'],
            /** 中文：能力声明与 Service 运行时绑定一致。 */
            capability: serviceCapability,
            /** 中文：本地 Service 没有 Server 计费。 */
            serverBillingKind: null,
            /** 中文：绑定本地模型长连接 Adapter。 */
            streamingAdapter,
          },
        ],
      },
    ]);
    let captureListener: ((chunk: AudioChunk) => void) | undefined;
    const audioCaptureSession = {
      /** 中文：公共长会话注册音频块监听器。 */
      onData: vi.fn((listener: (chunk: AudioChunk) => void) => {
        captureListener = listener;
      }),
      /** 中文：公共长会话结束时移除音频块监听器。 */
      offData: vi.fn((listener: (chunk: AudioChunk) => void) => {
        if (captureListener === listener) {
          captureListener = undefined;
        }
      }),
      /** 中文：模拟本地音频采集启动。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：模拟本地音频采集停止。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } as any;
    const audioEvidenceCapture = {
      /** 中文：保持现有录音证据端口，不改变 Provider 选择。 */
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({
      /** 中文：公共 API 使用同一份本地 Service Registry。 */
      providerRegistry,
      /** 中文：测试注入公共音频输入端口。 */
      audioCaptureSession,
      /** 中文：测试录音端口与 STT 执行解耦。 */
      audioEvidenceCapture,
    });
    const partialListener = vi.fn();
    const errorListener = vi.fn();
    api.onPartial?.(partialListener);
    api.onError?.(errorListener);

    await api.startListeningWithRoute?.({
      route: Object.freeze({
        /** 中文：测试路由固定属于 STT 能力域。 */
        domain: 'stt' as const,
        /** 中文：设置层冻结本地 Whisper Provider。 */
        providerId: 'local-whisper',
        /** 中文：设置层冻结本地长连接 Service。 */
        serviceId: 'local-whisper-stream',
        /** 中文：设置层冻结 streaming 执行形态。 */
        executionKind: 'streaming' as const,
        /** 中文：本地模型使用持续音频模式。 */
        mode: 'continuous_stream' as const,
        /** 中文：本地模型冻结设备音频来源。 */
        audioSource: 'audio_device' as const,
        /** 中文：本次请求明确使用 local 来源。 */
        source: 'local' as const,
        /** 中文：测试本地模型标识。 */
        model: 'base',
        /** 中文：测试路由的稳定选择身份。 */
        selectionKey:
          'stt:local-whisper:local:base:local-whisper-stream',
        /** 中文：测试不模拟设置阶段自动降级。 */
        fallbackReason: null,
      }),
    });

    captureListener?.({
      /** 中文：测试音频块使用公共 PCM16 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试向本地模型发送一个音频片段。 */
      data: new Int16Array([1, 2]),
      /** 中文：测试音频块采集时间。 */
      timestamp: 1_201,
      /** 中文：测试音频来自设备输入。 */
      source: 'device',
    });

    await vi.waitFor(() => {
      expect(providerSession.sendAudio).toHaveBeenCalledOnce();
    });
    expect(streamingAdapter.open).toHaveBeenCalledOnce();
    expect(batchControllerMocks.start).not.toHaveBeenCalled();

    providerListener?.({ phase: 'partial', text: '本地模型增量' });
    expect(partialListener).toHaveBeenCalledWith(
      '本地模型增量',
      expect.objectContaining({ sessionId: expect.any(String) }),
      expect.objectContaining({ providerId: 'local-whisper' })
    );

    providerListener?.({
      phase: 'failed',
      text: '',
      errorCode: 'local_model_failed',
    });
    await vi.waitFor(() => {
      expect(providerSession.cancel).toHaveBeenCalledOnce();
      expect(audioCaptureSession.stop).toHaveBeenCalledOnce();
    });
    expect(errorListener).toHaveBeenCalledWith(
      { code: 'retryable', reason: 'local_model_failed' },
      expect.objectContaining({ sessionId: expect.any(String) }),
      expect.objectContaining({ providerId: 'local-whisper' })
    );

    await api.stopListening?.();
    expect(providerSession.stop).not.toHaveBeenCalled();
    expect(audioCaptureSession.stop).toHaveBeenCalledOnce();
  });

  it('本地麦克风准备失败时交付稳定的采集错误', async () => {
    const captureError = new DOMException(
      'The microphone is already in use.',
      'NotReadableError'
    );
    const audioCaptureSession = {
      /** 中文：准备阶段失败发生在 Provider 启动之前。 */
      prepare: vi.fn().mockRejectedValue(captureError),
      /** 中文：准备失败后仍允许公共启动清理调用取消准备。 */
      cancelPreparation: vi.fn().mockResolvedValue(undefined),
      /** 中文：公共运行时启动前注册采集监听器。 */
      onData: vi.fn(),
      /** 中文：公共运行时失败后移除采集监听器。 */
      offData: vi.fn(),
      /** 中文：本测试预期不会进入正式采集态。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：本测试预期不会进入正常停止流程。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } as any;
    const api = createSttAPI({ audioCaptureSession });

    await expect(
      api.startListeningWithRoute?.({
        route: createRoute('macos', 'local'),
      })
    ).rejects.toMatchObject({
      /** 中文：公共入口必须把浏览器原始异常转换成稳定错误。 */
      code: 'retryable',
      reason: 'capture_not_readable',
    });
    expect(audioCaptureSession.start).not.toHaveBeenCalled();
  });

  it.each([
    {
      /** 中文：BYOK 不能驱动操作系统专属的本地会话。 */
      source: 'byok' as const,
      /** 中文：未登录也不应改变非法组合的判断结果。 */
      authStatus: 'anonymous' as const,
    },
    {
      /** 中文：Server 不能伪装成操作系统本地会话。 */
      source: 'server' as const,
      /** 中文：已登录只用于排除 Server 认证错误干扰。 */
      authStatus: 'authenticated' as const,
    },
  ])(
    '拒绝 %s + local_session 组合且不启动 Provider',
    async ({ source, authStatus }) => {
      const api = createSttAPI({
        /** 中文：测试验证来源与执行形态的公共组合约束。 */
        authStore: {
          getSnapshot: () => ({ status: authStatus }),
        } as any,
      });

      await expect(
        api.startListeningWithRoute?.({
          route: createRoute('macos', source),
        })
      ).rejects.toMatchObject({
        /** 中文：非法 Route 属于能力未配置，而不是网络失败。 */
        code: 'provider_not_configured',
        /** 中文：错误原因稳定表达 source 与 local_session 不匹配。 */
        reason: 'stt_execution_source_unsupported',
      });
      expect(batchControllerMocks.start).not.toHaveBeenCalled();
      expect(invokeMock).not.toHaveBeenCalledWith(
        STT_IPC_CHANNELS.start,
        expect.anything()
      );
    }
  );

  it('本地启动按冻结 Route 的声明检查语音权限', async () => {
    const api = createSttAPI();
    const route = Object.freeze({
      /** 中文：测试路由固定属于 macOS 本地 STT 能力。 */
      ...createRoute('macos', 'local'),
      /** 中文：Route 声明 macOS 原生识别需要麦克风和语音权限。 */
      requiredPermissions: ['microphone', 'speech'] as const,
    });

    await api.startListeningWithRoute?.({ route });
    await api.stopListening?.();

    expect(invokeMock).toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'provider_speech' }
    );
  });

  it('macOS 实时启动每项声明权限只经过公共入口检查一次', async () => {
    const api = createSttAPI();
    const route = Object.freeze({
      /** 中文：测试完整 macOS 实时启动链的固定路由。 */
      ...createRoute('macos', 'local'),
      /** 中文：Route 保留旧调用方的权限字段，能力表决定真实权限声明。 */
      requiredPermissions: ['microphone', 'speech'] as const,
    });

    await api.startListeningWithRoute?.({ route });
    await api.stopListening?.();

    const detectedLanes = invokeMock.mock.calls
      .filter(([channel]) => channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect)
      .map(([, input]) => (input as { lane: string }).lane);
    expect(detectedLanes).toEqual(['provider_speech', 'global_mic']);
  });

  it('云端长会话自动失败收口后再次 stop 不误调用批处理控制器', async () => {
    let providerListener:
      | Parameters<SttProviderSession['onEvent']>[0]
      | undefined;
    const providerSession: SttProviderSession = {
      /** 中文：测试会话只用于触发 Provider 失败终态。 */
      sendAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试不会走正常 stop，只验证失败后的幂等清理。 */
      stop: vi.fn().mockResolvedValue({ value: { text: '' } }),
      /** 中文：公共失败收口仍必须真正取消底层会话。 */
      cancel: vi.fn().mockResolvedValue(undefined),
      /** 中文：保存 Provider 失败事件监听器。 */
      onEvent: vi.fn(listener => {
        providerListener = listener;
        return () => {
          providerListener = undefined;
        };
      }),
    };
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器模拟一个可失败的云端长连接。 */
      providerId: 'future-provider',
      /** 中文：公共会话负责接收并传播 Provider 失败。 */
      open: vi.fn().mockResolvedValue(providerSession),
    };
    const providerRegistry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [
          {
            /** 中文：Service 归属测试 Provider。 */
            providerId: 'future-provider',
            /** 中文：Service 使用稳定长连接标识。 */
            serviceId: 'future-long-stream',
            /** 中文：Service 使用云端长连接执行形态。 */
            executionKind: 'streaming',
            /** 中文：测试使用 BYOK，不触发 Server 计费。 */
            supportedSources: ['byok'],
            /** 中文：BYOK Service 不进入公共 Server 计费。 */
            serverBillingKind: null,
            /** 中文：能力元数据同步声明长连接 Service。 */
            capability: {
              ...getSttServiceCapability('openai', 'openai-window'),
              serviceId: 'future-long-stream',
              executionKind: 'streaming',
              supportedSources: ['byok'],
            },
            /** 中文：Service 绑定厂商长连接协议适配器。 */
            streamingAdapter,
          },
        ],
      },
    ]);
    const audioCaptureSession = {
      /** 中文：失败收口前记录公共运行时的采集监听器。 */
      onData: vi.fn(),
      /** 中文：失败收口移除公共运行时的采集监听器。 */
      offData: vi.fn(),
      /** 中文：测试采集启动成功，随后由失败终态释放。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试采集停止成功。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } as any;
    const audioEvidenceCapture = {
      /** 中文：失败前远端回放证据开始记录。 */
      start: vi.fn(),
      /** 中文：该测试没有发送音频片段。 */
      appendChunk: vi.fn(),
      /** 中文：失败后不需要生成新的回放分段。 */
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      /** 中文：自动失败终态必须只停止一次回放记录。 */
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({
      /** 中文：生产入口通过显式 Registry 选择测试 Service。 */
      providerRegistry,
      /** 中文：注入最小采集端口，隔离真实设备。 */
      audioCaptureSession,
      /** 中文：记录自动失败终态的公共回放清理。 */
      audioEvidenceCapture,
    });

    await api.startListeningWithRoute?.({
      route: {
        /** 中文：测试路由属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：冻结测试 Provider，不读取后续设置变化。 */
        providerId: 'future-provider',
        /** 中文：冻结测试长连接 Service。 */
        serviceId: 'future-long-stream',
        /** 中文：冻结云端长连接执行形态。 */
        executionKind: 'streaming',
        /** 中文：冻结连续识别模式。 */
        mode: 'continuous_stream',
        /** 中文：冻结设备音频来源。 */
        audioSource: 'audio_device',
        /** 中文：测试使用 BYOK 直连。 */
        source: 'byok',
        /** 中文：冻结测试模型。 */
        model: 'future-model',
        /** 中文：冻结测试选择身份。 */
        selectionKey:
          'stt:future-provider:byok:future-model:future-long-stream',
        /** 中文：测试不模拟设置阶段自动降级。 */
        fallbackReason: null,
      },
    });

    providerListener?.({
      /** 中文：模拟 Provider 在运行中断开并上报失败。 */
      phase: 'failed',
      /** 中文：Provider 断开时没有新的可交付文本。 */
      text: '',
      /** 中文：保留厂商失败原因供统一错误交付。 */
      errorCode: 'socket_closed',
    });

    await vi.waitFor(() => {
      expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();
      expect(audioCaptureSession.stop).toHaveBeenCalledOnce();
    });

    await expect(api.stopListening?.()).resolves.toBeNull();
    expect(batchControllerMocks.stop).not.toHaveBeenCalled();
    expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();
  });

  it('restores the idle macOS capability after a cloud session stops', async () => {
    const api = createSttAPI();

    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
    });
    await api.stopListening?.();
    await api.listInputDevices?.(createRoute('macos', 'local'));

    expect(invokeMock).toHaveBeenCalledWith(STT_IPC_CHANNELS.listDevices);
  });

  it('invokes start/stop IPC with config', async () => {
    invokeMock.mockImplementation((channel: string, input?: { lane?: 'global_mic' | 'screen_capture' }) => {
      if (
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect ||
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
      ) {
        const lane = input?.lane ?? 'global_mic';
        return Promise.resolve(
          createGrantedAuthorizationResult(
            lane,
            channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect
              ? 'detect_result'
              : 'authorize_result'
          )
        );
      }
      return Promise.resolve(undefined);
    });
    const processedRemoteSegment = {
      segmentId: 'remote-native-1',
      audioParty: 'remote' as const,
      durationSec: 1,
      effectiveSpeechSec: 0.6,
      storageRef: '/recordings/remote-native-1.wav',
      capturedAt: 100,
      captureConfig: { mode: 'device' },
      outputKind: 'compact' as const,
    };
    const audioEvidenceCapture = {
      /** 中文：公共捕获层接收 macOS local 的启动参数。 */
      start: vi.fn(),
      /** 中文：测试无需发送真实音频片段。 */
      appendChunk: vi.fn(),
      /** 中文：发送边界由公共捕获层完成片段轮换。 */
      finalizeAndRotate: vi.fn().mockResolvedValue(processedRemoteSegment),
      /** 中文：停止边界由公共捕获层返回最终证据。 */
      stop: vi.fn().mockResolvedValue(processedRemoteSegment),
    };
    const api = createSttAPI({ audioEvidenceCapture });
    await api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
      config: {
        /** 中文：测试显式冻结外置设备音频来源。 */
        audioSource: 'audio_device',
        deviceId: 'device-1',
      },
    });
    await expect(api.finalizeRemoteAudioSegment?.()).resolves.toBe(
      processedRemoteSegment
    );
    await expect(api.stopListening?.()).resolves.toBe(processedRemoteSegment);
    expect(audioEvidenceCapture.finalizeAndRotate).toHaveBeenCalledOnce();
    expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();

    expect(invokeMock).toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'global_mic' }
    );
    expect(invokeMock).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.start,
      expect.objectContaining({
        config: {
          /** 中文：测试验证来源类型随配置进入统一 macOS 外部音频契约。 */
          audioSource: 'audio_device',
          /** 中文：设备标识仍作为音频来源配置保留。 */
          deviceId: 'device-1',
        },
        context: expect.objectContaining({
          sessionGeneration: expect.any(Number),
          scopeKey: expect.stringMatching(/^stt-scope-/),
          sessionId: expect.any(String),
        }),
      })
    );
    expect(invokeMock).toHaveBeenCalledWith(STT_IPC_CHANNELS.stop);
    expect(invokeMock).not.toHaveBeenCalledWith('stt:finalize-remote-audio');
  });

  it('macOS local session consumes the common audio source and forwards chunks through the session runtime', async () => {
    let captureListener: ((chunk: AudioChunk) => void) | undefined;
    const audioCaptureSession = {
      /** 中文：公共 STT 运行时注册 macOS local 的音频片段监听器。 */
      onData: vi.fn((listener: (chunk: AudioChunk) => void) => {
        captureListener = listener;
      }),
      /** 中文：公共 STT 运行时停止时移除 macOS local 的监听器。 */
      offData: vi.fn((listener: (chunk: AudioChunk) => void) => {
        if (captureListener === listener) {
          captureListener = undefined;
        }
      }),
      /** 中文：系统选择器必须在 Provider 打开前预先取得音频流。 */
      prepare: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试公共音频来源成功启动。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试公共音频来源被真实停止。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } as any;
    const audioEvidenceCapture = {
      /** 中文：本地 Provider 与云端 Provider 共用同一个证据捕获端口。 */
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({ audioCaptureSession, audioEvidenceCapture });

    await api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
      /** 中文：旧配置故意传入系统音频，验证冻结路由优先。 */
      config: { audioSource: 'system_audio' },
    });

    expect(audioCaptureSession.onData).toHaveBeenCalledOnce();
    expect(audioCaptureSession.prepare).toHaveBeenCalledOnce();
    expect(audioCaptureSession.start).toHaveBeenCalledOnce();
    expect(invokeMock).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.start,
      expect.objectContaining({
        /** 中文：macOS Provider 只接收公共来源，不再自行创建采集引擎。 */
        config: expect.objectContaining({ audioSource: 'audio_device' }),
      })
    );

    captureListener?.({
      /** 中文：公共来源向 macOS Provider 发送标准 PCM16 片段。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试片段包含少量有效 PCM 样本。 */
      data: new Int16Array([11, 12]),
      /** 中文：测试片段的采集时间。 */
      timestamp: 1_500,
      /** 中文：本测试使用系统音频来源。 */
      source: 'system',
    });

    await vi.waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith(
        STT_IPC_CHANNELS.sendAudio,
        expect.objectContaining({
          /** 中文：发送片段沿用当前冻结的 STT 会话身份。 */
          sessionId: expect.any(String),
          /** 中文：发送片段使用统一 WAV 容器。 */
          mimeType: 'audio/wav',
          /** 中文：发送片段保留系统音频来源。 */
          source: 'system',
        })
      );
      expect(audioEvidenceCapture.appendChunk).toHaveBeenCalledWith(
        expect.objectContaining({ source: 'system' })
      );
    });

    await api.stopListening?.();
    expect(audioCaptureSession.stop).toHaveBeenCalledOnce();
    expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();
  });

  it('原生失败终态会真正取消底层 Speech，公开 stop 不重复调用 IPC', async () => {
    const api = createSttAPI();
    await api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
    });

    const startCall = invokeMock.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.start
    );
    const errorHandler = onMock.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.error
    )?.[1] as ((event: unknown, envelope: unknown) => void) | undefined;

    errorHandler?.(
      {},
      {
        /** 中文：模拟 macOS 原生 Provider 报告的失败错误。 */
        error: { code: 'retryable', reason: 'speech_runtime_error' },
        /** 中文：错误必须关联当前活动会话，不能被旧会话消费。 */
        context: startCall?.[1]?.context,
      }
    );

    await vi.waitFor(() => {
      expect(
        invokeMock.mock.calls.filter(
          call => call[0] === STT_IPC_CHANNELS.cancel
        )
      ).toHaveLength(1);
    });

    await api.stopListening?.();
    expect(
      invokeMock.mock.calls.filter(call => call[0] === STT_IPC_CHANNELS.stop)
    ).toHaveLength(0);
  });

  it('本地启动尚未完成时停止，会取消执行器持有的启动任务', async () => {
    let resolveStart: (() => void) | undefined;
    invokeMock.mockImplementation((channel: string, input?: { lane?: 'global_mic' | 'screen_capture' }) => {
      if (
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect ||
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
      ) {
        const lane = input?.lane ?? 'global_mic';
        return Promise.resolve(
          createGrantedAuthorizationResult(
            lane,
            channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect
              ? 'detect_result'
              : 'authorize_result'
          )
        );
      }
      if (channel === STT_IPC_CHANNELS.start) {
        return new Promise<void>(resolve => {
          // 中文：模拟 native start IPC 尚未返回时用户已经点击停止。
          resolveStart = resolve;
        });
      }
    if (
      channel === STT_IPC_CHANNELS.stop ||
      channel === STT_IPC_CHANNELS.cancel
    ) {
      return Promise.resolve(
        channel === STT_IPC_CHANNELS.stop ? null : undefined
      );
      }
      return Promise.resolve(undefined);
    });

    const api = createSttAPI();
    const starting = api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
    });
    await vi.waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith(
        STT_IPC_CHANNELS.start,
        expect.any(Object)
      );
    });

    const stopping = api.stopListening?.();
    resolveStart?.();

    await expect(starting).resolves.toEqual({ status: 'cancelled' });
    await expect(stopping).resolves.toBeNull();
    expect(invokeMock).toHaveBeenCalledWith(STT_IPC_CHANNELS.cancel);
  });

  it('音频准备尚未完成时停止，会立即取消公共启动任务并释放准备中的采集', async () => {
    const prepare = vi.fn(
      () =>
        new Promise<void>(() => {
          // 中文：模拟系统音频权限/采集请求仍在等待，不能让测试自然完成。
        })
    );
    const cancelPreparation = vi.fn();
    const audioCaptureSession = {
      /** 中文：测试输入端口记录公共会话注册的音频监听器。 */
      onData: vi.fn(),
      /** 中文：测试输入端口记录公共会话移除的音频监听器。 */
      offData: vi.fn(),
      /** 中文：测试输入端口模拟正式采集启动。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试输入端口模拟正式采集停止。 */
      stop: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试系统音频仍在用户手势触发的准备阶段。 */
      prepare,
      /** 中文：测试停止动作必须释放尚未启动的底层采集请求。 */
      cancelPreparation,
    } as any;
    const api = createSttAPI({ audioCaptureSession });

    const starting = api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
    });
    expect(prepare).toHaveBeenCalledOnce();

    const stopping = api.stopListening?.();

    await expect(stopping).resolves.toBeNull();
    await expect(starting).resolves.toEqual({ status: 'cancelled' });
    expect(cancelPreparation).toHaveBeenCalledOnce();
    expect(invokeMock).not.toHaveBeenCalledWith(
      STT_IPC_CHANNELS.start,
      expect.anything()
    );
  });

  it('preserves the request-frozen provider for bound-audio transcription', async () => {
    const fileTranscriptionRuntime = {
      transcribe: vi.fn().mockResolvedValue({
        requestId: 'file-request-1',
        text: '文件转写',
      }),
      cancel: vi.fn(),
    };
    const api = createSttAPI({ fileTranscriptionRuntime });
    const request = {
      requestId: 'file-request-1',
      storageRef: '/recordings/answer.wav',
      route: createRoute('openai', 'byok'),
    };

    await expect(api.transcribeBoundAudio?.(request)).resolves.toEqual({
      requestId: 'file-request-1',
      text: '文件转写',
    });
    api.cancelBoundAudioTranscription?.('file-request-1');

    expect(fileTranscriptionRuntime.transcribe).toHaveBeenCalledWith(request);
    expect(fileTranscriptionRuntime.cancel).toHaveBeenCalledWith(
      'file-request-1'
    );
  });

  it('实时采集与保存音频请求共存，实时 stop 不会取消保存音频', async () => {
    let resolveFile: ((result: {
      requestId: string;
      text: string;
    }) => void) | undefined;
    /** 中文：保存音频请求的独立最终结果，不应被实时会话清理。 */
    const fileResult = new Promise<{ requestId: string; text: string }>(
      resolve => {
        resolveFile = resolve;
      }
    );
    const fileTranscriptionRuntime = {
      /** 中文：保存音频 Runtime 按自己的请求 ID 保持独立生命周期。 */
      transcribe: vi.fn(() => fileResult),
      /** 中文：只有显式取消保存音频时才允许调用该取消入口。 */
      cancel: vi.fn(),
    };
    const audioEvidenceCapture = {
      /** 中文：实时采集的回放资源与保存音频请求相互独立。 */
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({
      /** 中文：测试真实 Preload API 的实时入口和保存音频入口共用实例。 */
      fileTranscriptionRuntime,
      audioEvidenceCapture,
    });

    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
      /** 中文：实时请求使用设备来源，验证与 recording 来源可以并行。 */
      config: { audioSource: 'audio_device' },
    });
    const pendingFile = api.transcribeBoundAudio?.({
      /** 中文：保存音频使用与实时会话不同的稳定请求身份。 */
      requestId: 'file-request-during-live',
      /** 中文：测试保存音频请求使用冻结的文件路径。 */
      storageRef: '/recordings/file-during-live.wav',
      /** 中文：保存音频请求使用启动时冻结的 Provider 路由。 */
      route: createRoute('openai', 'byok'),
    });

    await vi.waitFor(() => {
      expect(fileTranscriptionRuntime.transcribe).toHaveBeenCalledOnce();
    });
    await api.stopListening?.();

    expect(fileTranscriptionRuntime.cancel).not.toHaveBeenCalled();
    resolveFile?.({
      requestId: 'file-request-during-live',
      text: '实时期间保存音频结果',
    });
    await expect(pendingFile).resolves.toEqual({
      requestId: 'file-request-during-live',
      text: '实时期间保存音频结果',
    });
  });

  it('保存音频取消只作用于目标请求，不能改变实时入口的停止能力', async () => {
    let resolveFile: ((result: {
      requestId: string;
      text: string;
    }) => void) | undefined;
    /** 中文：模拟一个仍在运行的保存音频请求。 */
    const fileResult = new Promise<{ requestId: string; text: string }>(
      resolve => {
        resolveFile = resolve;
      }
    );
    const fileTranscriptionRuntime = {
      /** 中文：保存音频请求只由文件 Runtime 维护。 */
      transcribe: vi.fn(() => fileResult),
      /** 中文：取消保存音频只记录目标请求 ID。 */
      cancel: vi.fn(),
    };
    const audioEvidenceCapture = {
      /** 中文：实时入口拥有独立回放资源。 */
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const api = createSttAPI({
      /** 中文：测试同一 Preload API 内两种入口的双向隔离。 */
      fileTranscriptionRuntime,
      audioEvidenceCapture,
    });

    await api.startListeningWithRoute?.({
      route: createRoute('openai', 'byok'),
      /** 中文：实时会话使用独立的设备音频来源。 */
      config: { audioSource: 'audio_device' },
    });
    const pendingFile = api.transcribeBoundAudio?.({
      /** 中文：文件请求使用不同于实时会话的请求身份。 */
      requestId: 'file-request-cancel-only',
      /** 中文：测试保存音频的稳定存储引用。 */
      storageRef: '/recordings/file-cancel-only.wav',
      /** 中文：文件任务仍使用冻结的 Provider 路由。 */
      route: createRoute('openai', 'byok'),
    });

    await vi.waitFor(() => {
      expect(fileTranscriptionRuntime.transcribe).toHaveBeenCalledOnce();
    });
    api.cancelBoundAudioTranscription?.('file-request-cancel-only');
    expect(fileTranscriptionRuntime.cancel).toHaveBeenCalledWith(
      'file-request-cancel-only'
    );

    resolveFile?.({
      requestId: 'file-request-cancel-only',
      text: '取消边界测试结果',
    });
    await expect(pendingFile).resolves.toEqual({
      requestId: 'file-request-cancel-only',
      text: '取消边界测试结果',
    });
    await api.stopListening?.();
    expect(audioEvidenceCapture.stop).toHaveBeenCalledOnce();
    expect(batchControllerMocks.stop).toHaveBeenCalledOnce();
  });

  it('普通 unary 保存音频只通过公共 STT 执行链调用标准 Provider Adapter', async () => {
    const recordingDirectory = await mkdtemp(
      join(tmpdir(), 'ai-interviewer-stt-')
    );
    try {
      const recordingPath = join(recordingDirectory, 'answer.wav');
      await writeFile(recordingPath, createTestWav());
      const adapter: SttProviderAdapter = {
        /** 中文：模拟未来本地模型的普通 unary 协议适配器。 */
        providerId: 'future-local-unary',
        transcribe: vi.fn().mockResolvedValue({
          /** 中文：公共执行链收到 Provider 归一化后的领域结果。 */
          value: {
            text: '本地模型文件结果',
            segments: [],
            createdAt: 1_000,
            source: 'device',
          },
        }),
      };
      const service: SttServiceDefinition = {
        /** 中文：普通 unary Service 归属未来本地模型 Provider。 */
        providerId: 'future-local-unary',
        /** 中文：普通 unary Service 使用稳定标识。 */
        serviceId: 'future-local-unary-service',
        /** 中文：保存音频仍通过公共 unary 执行形态。 */
        executionKind: 'unary',
        /** 中文：未来本地模型只使用 local 来源。 */
        supportedSources: ['local'],
        /** 中文：本地模型不进入 Server 计费。 */
        serverBillingKind: null,
        /** 中文：能力声明与运行时 Service 的执行形态保持一致。 */
        capability: {
          ...getSttServiceCapability('openai', 'openai-window'),
          serviceId: 'future-local-unary-service',
          supportedSources: ['local'],
          serverBillingKind: null,
        },
        /** 中文：Service 只提供标准 unary Adapter，不提供文件旁路。 */
        adapter,
      };
      const providerRegistry = createSttProviderRegistry([
        {
          /** 中文：测试 Registry 只装配未来本地模型 Provider。 */
          providerId: 'future-local-unary',
          services: [service],
        },
      ]);
      const api = createSttAPI({ providerRegistry });
      const route: SttCapabilityRoute<string> = Object.freeze({
        /** 中文：保存音频请求路由固定属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：路由固定使用未来本地模型 Provider。 */
        providerId: 'future-local-unary',
        /** 中文：路由固定使用未来本地模型的普通 unary Service。 */
        serviceId: 'future-local-unary-service',
        /** 中文：保存音频走公共 unary 执行形态。 */
        executionKind: 'unary',
        /** 中文：本地模型使用连续音频调度模式。 */
        mode: 'continuous_stream',
        /** 中文：保存音频请求冻结 recording 来源。 */
        audioSource: 'recording',
        /** 中文：本地模型不需要 Server 计费来源。 */
        source: 'local',
        /** 中文：本地模型路由不携带云端模型标识。 */
        model: null,
        /** 中文：路由选择身份包含 Provider、来源和 Service。 */
        selectionKey:
          'stt:future-local-unary:local::future-local-unary-service',
        /** 中文：测试不模拟设置阶段自动降级。 */
        fallbackReason: null,
      });

      await expect(
        api.transcribeBoundAudio?.({
          /** 中文：普通 unary 文件任务使用稳定请求 ID。 */
          requestId: 'future-local-file-request',
          /** 中文：公共文件运行时读取已经关闭的 WAV。 */
          storageRef: recordingPath,
          /** 中文：请求只使用启动时冻结的路由。 */
          route,
        })
      ).resolves.toEqual({
        requestId: 'future-local-file-request',
        text: '本地模型文件结果',
      });

      expect(adapter.transcribe).toHaveBeenCalledOnce();
      expect(adapter.transcribe).toHaveBeenCalledWith(
        expect.objectContaining({
          request: expect.objectContaining({
            requestId: 'future-local-file-request',
            route: expect.objectContaining({
              providerId: route.providerId,
              serviceId: route.serviceId,
              executionKind: route.executionKind,
              source: route.source,
              mode: route.mode,
            }),
            audio: expect.objectContaining({
              mimeType: 'audio/wav',
              source: 'device',
            }),
          }),
        })
      );
    } finally {
      await rm(recordingDirectory, { recursive: true, force: true });
    }
  });

  it('已保存音频通过统一输入端口进入公共 streaming Session', async () => {
    const recordingDirectory = await mkdtemp(
      join(tmpdir(), 'ai-interviewer-stt-')
    );
    try {
      const recordingPath = join(recordingDirectory, 'answer.wav');
      await writeFile(recordingPath, createTestWav());

      const providerSession: SttProviderSession = {
        /** 中文：测试 Provider 记录保存音频被统一运行时分出的 WAV 片段。 */
        sendAudio: vi.fn().mockResolvedValue(undefined),
        /** 中文：公共 Session stop 通过 Provider 归一化结果交付最终文本。 */
        stop: vi.fn().mockResolvedValue({
          value: {
            text: '保存音频最终结果',
            segments: [],
            createdAt: 2_000,
            source: 'device',
          },
        }),
        /** 中文：保存音频任务取消必须进入 Provider 的真实会话取消端口。 */
        cancel: vi.fn().mockResolvedValue(undefined),
        /** 中文：本测试不依赖 Provider 增量事件，最终结果由 stop 返回。 */
        onEvent: vi.fn(() => () => undefined),
      };
      const streamingAdapter: SttStreamingProviderAdapter = {
        /** 中文：测试长连接适配器归属未来 Provider。 */
        providerId: 'future-provider',
        /** 中文：公共 Session 只通过 Registry 打开该 Provider 会话。 */
        open: vi.fn().mockResolvedValue(providerSession),
      };
      const service: SttServiceDefinition = {
        /** 中文：保存音频测试 Service 归属未来 Provider。 */
        providerId: 'future-provider',
        /** 中文：保存音频使用长连接 Service，而不是伪造保存音频专属执行形态。 */
        serviceId: 'future-long-stream',
        /** 中文：执行形态由冻结 Route 决定为公共 streaming Session。 */
        executionKind: 'streaming',
        /** 中文：测试使用 BYOK 来源，不进入 Server 计费。 */
        supportedSources: ['byok'],
        /** 中文：BYOK 任务没有公共 Server 计费。 */
        serverBillingKind: null,
        /** 中文：能力目录只描述 Service，不描述输入是实时还是保存音频。 */
        capability: {
          ...getSttServiceCapability('openai', 'openai-window'),
          serviceId: 'future-long-stream',
          executionKind: 'streaming',
          supportedSources: ['byok'],
        },
        /** 中文：Provider 只提供长连接协议适配器。 */
        streamingAdapter,
      };
      const providerRegistry = createSttProviderRegistry([
        {
          /** 中文：测试 Registry 只装配这个未来 Provider。 */
          providerId: 'future-provider',
          services: [service],
        },
      ]);
      const api = createSttAPI({ providerRegistry });
      const route: SttCapabilityRoute<string> = Object.freeze({
        /** 中文：保存音频请求路由固定属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：设置层在任务启动时冻结未来 Provider。 */
        providerId: 'future-provider',
        /** 中文：设置层在任务启动时冻结长连接 Service。 */
        serviceId: 'future-long-stream',
        /** 中文：业务执行意图要求公共 streaming Session。 */
        executionKind: 'streaming',
        /** 中文：保存音频按连续音频模式进入公共输入端口。 */
        mode: 'continuous_stream',
        /** 中文：保存音频请求冻结 recording 来源。 */
        audioSource: 'recording',
        /** 中文：测试使用 BYOK 来源。 */
        source: 'byok',
        /** 中文：测试冻结 Provider 模型。 */
        model: 'future-model',
        /** 中文：测试冻结 Provider、来源、模型和 Service 的选择身份。 */
        selectionKey:
          'stt:future-provider:byok:future-model:future-long-stream',
        /** 中文：测试不模拟设置阶段自动降级。 */
        fallbackReason: null,
      });

      await expect(
        api.transcribeBoundAudio?.({
          /** 中文：文件请求拥有独立且稳定的公共请求 ID。 */
          requestId: 'stored-stream-request',
          /** 中文：请求只携带保存音频路径，正文由输入源读取。 */
          storageRef: recordingPath,
          /** 中文：请求使用启动时冻结的 Provider 路由。 */
          route,
        })
      ).resolves.toEqual({
        requestId: 'stored-stream-request',
        text: '保存音频最终结果',
      });

      expect(streamingAdapter.open).toHaveBeenCalledOnce();
      expect(providerSession.sendAudio).toHaveBeenCalledOnce();
      expect(providerSession.stop).toHaveBeenCalledOnce();
    } finally {
      await rm(recordingDirectory, { recursive: true, force: true });
    }
  });

  it('requests device list over IPC', async () => {
    const api = createSttAPI();
    await api.listInputDevices?.(createRoute('macos', 'local'));

    expect(invokeMock).toHaveBeenCalledWith(STT_IPC_CHANNELS.listDevices);
  });

  it('updates config over IPC', async () => {
    const api = createSttAPI();
    await api.updateConfig?.(
      { autoCommitSilenceMs: 1200 },
      createRoute('macos', 'local')
    );

    expect(invokeMock).toHaveBeenCalledWith(STT_IPC_CHANNELS.updateConfig, {
      autoCommitSilenceMs: 1200,
    });
  });

  it('通过统一事件入口转发带身份的 macOS 文本事件', async () => {
    const api = createSttAPI();
    const listener = vi.fn();

    const unsubscribePartial = api.onPartial?.(listener);
    const unsubscribeFinal = api.onFinal?.(listener);
    await api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
      sessionGeneration: 11,
      scopeKey: 'interview-1',
      sessionId: 'stt-session-11',
    });

    const handler = onMock.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.macosTranscript
    )?.[1];
    const transcript = {
      /** 中文：原生事件所属的跨进程会话身份。 */
      /** 中文：原生 Speech 内部 ID 与公共会话 ID 可以不同。 */
      sessionId: 'native-session-11',
      /** 中文：当前原生 Speech 分段编号。 */
      segmentId: 1,
      /** 中文：当前分段的修订版本。 */
      revision: 1,
      /** 中文：本次事件是临时文本。 */
      kind: 'partial' as const,
      /** 中文：原生识别产生的临时文本。 */
      text: '统一入口文本',
    };
    handler?.(
      {},
      {
        /** 中文：原生事件及公共会话身份的封装。 */
        event: transcript,
        /** 中文：事件必须与活动会话完全匹配。 */
        context: {
          sessionGeneration: 11,
          scopeKey: 'interview-1',
          sessionId: 'stt-session-11',
        },
      }
    );
    handler?.(
      {},
      {
        /** 中文：同一原生分段的最终确认事件。 */
        event: {
          ...transcript,
          revision: 2,
          kind: 'final',
          text: '统一入口最终文本',
        },
        /** 中文：最终事件仍必须关联原公共会话。 */
        context: {
          sessionGeneration: 11,
          scopeKey: 'interview-1',
          sessionId: 'stt-session-11',
        },
      }
    );
    handler?.(
      {},
      {
        /** 中文：重复最终事件不应再次交付给公共执行器。 */
        event: {
          ...transcript,
          revision: 3,
          kind: 'final',
          text: '统一入口最终文本',
        },
        /** 中文：重复事件仍属于同一公共会话。 */
        context: {
          sessionGeneration: 11,
          scopeKey: 'interview-1',
          sessionId: 'stt-session-11',
        },
      }
    );

    unsubscribePartial?.();
    unsubscribeFinal?.();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(
      1,
      '统一入口文本',
      expect.objectContaining({
        sessionGeneration: 11,
        scopeKey: 'interview-1',
        sessionId: 'stt-session-11',
      }),
      expect.objectContaining({
        providerId: 'macos',
        raw: transcript,
      }),
      /** 中文：统一事件桥直接暴露原生分段身份，不依赖 raw 解析。 */
      {
        /** 中文：公共执行器使用公共会话 ID 做并发隔离。 */
        sessionId: 'stt-session-11',
        segmentId: transcript.segmentId,
        revision: transcript.revision,
      },
      /** 中文：macOS Adapter 输出的是需要替换当前临时文本的完整快照。 */
      'replace'
    );
    expect(listener).toHaveBeenNthCalledWith(
      2,
      '统一入口最终文本',
      expect.objectContaining({
        sessionGeneration: 11,
        scopeKey: 'interview-1',
        sessionId: 'stt-session-11',
      }),
      expect.objectContaining({
        providerId: 'macos',
        raw: expect.objectContaining({ kind: 'final' }),
      }),
      {
        /** 中文：最终公共分段身份沿用公共会话 ID。 */
        sessionId: 'stt-session-11',
        segmentId: transcript.segmentId,
        revision: 2,
      }
    );
    await api.stopListening?.();
    expect(removeListenerMock).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.macosTranscript,
      handler
    );
  });

  it('未来本地 Service 通过 Adapter 事件端口进入统一交付，不订阅 macOS IPC 频道', async () => {
    let providerListener:
      | ((event: SttLocalProviderSessionEvent) => void)
      | undefined;
    const startListening = vi.fn().mockResolvedValue(undefined);
    const finalized = { text: '最终尾音', boundary: { sessionId: 'test', segmentId: 1 } };
    const finalizeCurrentSegment = vi.fn().mockResolvedValue(finalized);
    const localSessionAdapter = {
      /** 中文：虚拟本地 Provider 的稳定归属标识。 */
      providerId: 'future-local',
      /** 中文：启动时接收设置层冻结的 Route 和会话身份。 */
      startListening,
      /** 中文：虚拟本地 Provider 接收公共音频来源发送的统一片段。 */
      sendAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：本地 Provider 通过统一事件端口发布识别增量。 */
      onEvent: vi.fn(
        (listener: (event: SttLocalProviderSessionEvent) => void) => {
          providerListener = listener;
          return () => {
            providerListener = undefined;
          };
        }
      ),
      /** 中文：测试本地停止只负责释放会话，不要求返回平台录音结果。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } satisfies SttLocalSessionAdapter;
    const macosCapability = getSttServiceCapability(
      'macos',
      'macos-native'
    );
    const providerRegistry = createSttProviderRegistry([
      {
        /** 中文：测试只注册未来本地 Provider，不注册 macOS。 */
        providerId: 'future-local',
        services: [
          {
            /** 中文：本地 Service 归属虚拟 Provider。 */
            providerId: 'future-local',
            /** 中文：本地 Service 使用独立稳定标识。 */
            serviceId: 'future-local-session',
            /** 中文：本地 Service 采用公共 local session 执行形态。 */
            executionKind: 'local_session',
            /** 中文：该 Service 只允许本地来源。 */
            supportedSources: ['local'],
            /** 中文：该 Service 支持连续识别调度。 */
            serverBillingKind: null,
            /** 中文：复用 macOS 的文本归一化能力作为测试描述。 */
            capability: {
              ...macosCapability,
              serviceId: 'future-local-session',
              /** 中文：该测试只验证实时事件端口，不声明原生文件协议。 */
              storedAudio: {
                executionKind: 'common_audio',
                serverBillingKind: null,
              },
            },
            /** 中文：绑定虚拟本地事件 Adapter。 */
            sessionAdapter: localSessionAdapter,
            sessionExtensions: { finalizeCurrentSegment },
          },
        ],
      },
    ]);
    const api = createSttAPI({ providerRegistry });
    const partialListener = vi.fn();
    api.onPartial?.(partialListener);

    expect(api.canFinalizeCurrentTurn()).toBe(false);
    await api.startListeningWithRoute?.({
      route: createFutureLocalRoute(),
    });

    expect(api.canFinalizeCurrentTurn()).toBe(true);
    const startInput = startListening.mock.calls[0]?.[0];
    await expect(api.finalizeCurrentTurn?.()).resolves.toEqual(finalized);
    expect(finalizeCurrentSegment).toHaveBeenCalledOnce();
    providerListener?.({
      /** 中文：虚拟本地 Provider 发布归一化 partial 事件。 */
      phase: 'partial',
      /** 中文：本次事件携带当前识别文本。 */
      text: '未来本地增量',
      /** 中文：事件必须沿用公共会话身份，供执行器过滤迟到事件。 */
      context: startInput?.context,
      /** 中文：分段身份由本地 Adapter 归一化后交给公共层。 */
      segmentIdentity: {
        sessionId: startInput?.context.sessionId ?? '',
        segmentId: 1,
        revision: 1,
      },
    });

    expect(partialListener).toHaveBeenCalledWith(
      '未来本地增量',
      expect.objectContaining({
        sessionId: startInput?.context.sessionId,
      }),
      expect.objectContaining({ providerId: 'future-local' }),
      /** 中文：未来本地 Provider 也通过同一可选分段字段交付结果。 */
      {
        sessionId: startInput?.context.sessionId ?? '',
        segmentId: 1,
        revision: 1,
      }
    );
    expect(onMock).not.toHaveBeenCalledWith(
      STT_IPC_CHANNELS.macosTranscript,
      expect.any(Function)
    );

    await api.stopListening?.();
  });

  it('没有确认尾音能力的长会话明确拒绝收尾', async () => {
    const api = createSttAPI();
    await expect(api.finalizeCurrentTurn()).rejects.toMatchObject({ reason: 'stt_turn_finalization_unsupported' });
  });

  it('captures the current macOS transcript boundary through IPC', async () => {
    const api = createSttAPI();
    const boundary = {
      /** 中文：原生 Speech 会话的稳定身份。 */
      sessionId: 'stt-session-boundary',
      /** 中文：发送边界时原生已创建的最高分段编号。 */
      segmentId: 4,
    };
    invokeMock.mockImplementation((channel: string, input?: { lane?: 'global_mic' | 'screen_capture' }) => {
      if (
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect ||
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
      ) {
        const lane = input?.lane ?? 'global_mic';
        return Promise.resolve(
          createGrantedAuthorizationResult(
            lane,
            channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect
              ? 'detect_result'
              : 'authorize_result'
          )
        );
      }
      if (channel === STT_IPC_CHANNELS.rotateTranscriptSegmentAtSend) {
        return Promise.resolve(boundary);
      }
      return Promise.resolve(undefined);
    });

    await api.startListeningWithRoute?.({
      route: createRoute('macos', 'local'),
    });

    await expect(api.rotateTranscriptSegmentAtSend?.()).resolves.toEqual(boundary);
    expect(invokeMock).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.rotateTranscriptSegmentAtSend
    );
  });

  it('blocks tencent-asr start when auth session is anonymous', async () => {
    const api = createSttAPI({
      authStore: {
        getSnapshot: () => ({
          status: 'anonymous',
        }),
      } as any,
    });
    await expect(
      api.startListeningWithRoute?.({
        route: createRoute('tencent-asr', 'server'),
      })
    ).rejects.toMatchObject({
      code: 'permission_denied',
      reason: 'auth_required',
    });
  });

  it('原生启动失败时保留原始错误且不查询旧授权旁路', async () => {
    invokeMock = vi.fn().mockImplementation((channel: string, input?: { lane?: 'global_mic' | 'screen_capture' }) => {
      if (
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect ||
        channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
      ) {
        const lane = input?.lane ?? 'global_mic';
        return Promise.resolve(
          createGrantedAuthorizationResult(
            lane,
            channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect
              ? 'detect_result'
              : 'authorize_result'
          )
        );
      }
      if (channel === STT_IPC_CHANNELS.start) {
        return Promise.reject(new Error('opaque-failure'));
      }
      return Promise.resolve(undefined);
    });

    const api = createSttAPI();
    await expect(
      api.startListeningWithRoute?.({
        route: createRoute('macos', 'local'),
      })
    ).rejects.toThrow('opaque-failure');
    expect(invokeMock.mock.calls.map(([channel]) => channel)).not.toContain(
      'stt:auth-status'
    );
  });
});
