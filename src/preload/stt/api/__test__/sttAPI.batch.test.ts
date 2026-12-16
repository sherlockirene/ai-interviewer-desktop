// Unit tests for non-macos STT API behavior.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttSessionEventContext } from 'shared/stt/types';

const {
  commitNowMock,
  clearNowMock,
  previewNowMock,
  debugRefineNowMock,
  createSttBatchControllerMock,
  startMock,
  stopMock,
  setLanguageMock,
  setExecutionRouteMock,
  setExecutionSessionContextMock,
  ensureAudioAccessMock,
} = vi.hoisted(() => ({
  commitNowMock: vi.fn().mockResolvedValue(undefined),
  clearNowMock: vi.fn().mockResolvedValue(undefined),
  previewNowMock: vi.fn().mockResolvedValue(undefined),
  debugRefineNowMock: vi.fn().mockResolvedValue(undefined),
  createSttBatchControllerMock: vi.fn(),
  startMock: vi.fn().mockResolvedValue(undefined),
  stopMock: vi.fn().mockResolvedValue(undefined),
  setLanguageMock: vi.fn(),
  setExecutionRouteMock: vi.fn(),
  setExecutionSessionContextMock: vi.fn(),
  ensureAudioAccessMock: vi.fn().mockResolvedValue(undefined),
}));

const createRoute = (
  /** 中文：测试路由使用的 Provider。 */
  providerId: 'openai' | 'tencent-asr',
  /** 中文：测试路由使用的直连或 Server 来源。 */
  source: 'byok' | 'server',
  /** 中文：设置边界冻结的 Provider 专属配置；公共启动配置不携带它。 */
  providerConfig?: Readonly<Record<string, unknown>>
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：本次测试请求冻结的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'tencent-asr' ? 'tencent-sentence' : 'openai-window',
    /** 中文：当前测试服务采用单次请求执行形态。 */
    executionKind: 'unary',
    /** 中文：Tencent 句窗请求与 OpenAI 连续窗口请求使用各自模式。 */
    mode:
      providerId === 'tencent-asr'
        ? 'sentence_window_commit'
        : 'continuous_stream',
    /** 中文：测试 Batch 路由冻结设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：本次测试请求冻结的执行来源。 */
    source,
    /** 中文：本次测试请求使用的模型。 */
    model: providerId === 'tencent-asr' ? 'SentenceRecognition' : 'whisper-1',
    /** 中文：本次测试路由的稳定选择身份。 */
    selectionKey: `stt:${providerId}:${source}`,
    /** 中文：测试不模拟自动降级。 */
    fallbackReason: null,
    ...(providerConfig
      ? { providerConfig: Object.freeze({ ...providerConfig }) }
      : {}),
  });

vi.mock('../../orchestration/batch/controller/batchController', () => ({
  createSttBatchController: createSttBatchControllerMock.mockImplementation(
    () => ({
      start: startMock,
      stop: stopMock,
      commitNow: commitNowMock,
      clearNow: clearNowMock,
      previewNow: previewNowMock,
      debugRefineNow: debugRefineNowMock,
      cancel: vi.fn(),
      setLanguage: setLanguageMock,
      setExecutionRoute: setExecutionRouteMock,
      setExecutionSessionContext: setExecutionSessionContextMock,
    })
  ),
}));

vi.mock('../sttIpcBridge', () => ({
  ensureAudioAccess: ensureAudioAccessMock,
  startMacosListening: vi.fn().mockResolvedValue(undefined),
  /** 中文：批处理测试不启动 macOS，但必须提供完整 Adapter 依赖契约。 */
  sendMacosAudio: vi.fn().mockResolvedValue(undefined),
  subscribeMacosSttSessionEvents: vi.fn(() => () => undefined),
  stopMacosListening: vi.fn().mockResolvedValue(null),
  /** 中文：批处理测试必须提供完整的 macOS 内部取消契约。 */
  cancelMacosListening: vi.fn().mockResolvedValue(undefined),
  /** 中文：批处理测试不执行 macOS 文件识别，但要满足完整 Adapter 契约。 */
  transcribeMacosFile: vi.fn().mockResolvedValue({
    requestId: 'file-request-test',
    text: '',
  }),
  /** 中文：批处理测试不取消 macOS 文件识别，但要满足完整 Adapter 契约。 */
  cancelMacosFileTranscription: vi.fn(),
  rotateMacosTranscriptSegmentAtSend: vi.fn().mockResolvedValue(null),
  updateMacosConfig: vi.fn().mockResolvedValue(undefined),
  listMacosDevices: vi.fn().mockResolvedValue([]),
}));

/** 中文：Batch API 测试替换真实浏览器采集，测试目标只关注路由和控制器委托。 */
const createTestAudioCaptureSession = () =>
  ({
    /** 中文：准备阶段不访问 navigator.mediaDevices。 */
    prepare: vi.fn().mockResolvedValue(undefined),
    /** 中文：取消准备阶段的替身保持幂等。 */
    cancelPreparation: vi.fn().mockResolvedValue(undefined),
    /** 中文：测试不真正启动音频采集。 */
    start: vi.fn().mockResolvedValue(undefined),
    /** 中文：测试不真正关闭音频设备。 */
    stop: vi.fn().mockResolvedValue(undefined),
    /** 中文：满足公共 AudioCaptureSession 输入监听契约。 */
    onData: vi.fn(),
    /** 中文：满足公共 AudioCaptureSession 输入移除监听契约。 */
    offData: vi.fn(),
  }) as any;

const createTestSttApi = async (options: Record<string, unknown> = {}) => {
  const { createSttAPI } = await import('../sttApi');
  const { createAiCapabilityRuntime } = await import(
    'preload/ai/aiCapabilityRuntime'
  );
  return createSttAPI({
    /** 中文：测试显式注入运行时装配根创建的唯一 STT Registry。 */
    providerRegistry: createAiCapabilityRuntime().sttProviderRegistry,
    /** 中文：本测试文件只验证 Batch 编排，不触碰真实系统音频来源。 */
    audioCaptureSession: createTestAudioCaptureSession(),
    ...options,
  } as any);
};

describe('createSttAPI (batch provider)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes the frozen route atomically into the batch controller', async () => {
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：本次测试使用 Tencent Provider。 */
      providerId: 'tencent-asr',
      /** 中文：本次测试使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：本次测试冻结句窗提交模式。 */
      mode: 'sentence_window_commit',
      /** 中文：本次测试保存音频路由冻结 recording 来源。 */
      audioSource: 'recording',
      /** 中文：本次测试使用 Server 计费来源。 */
      source: 'server',
      /** 中文：本次测试使用的识别模型。 */
      model: 'SentenceRecognition',
      /** 中文：本次测试路由的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：本次测试没有自动降级。 */
      fallbackReason: null,
      /** 中文：Server 路由不携带 BYOK Provider 专属配置。 */
      providerConfig: undefined,
    });
    const api = await createTestSttApi({
      authStore: {
        getSnapshot: () => ({ status: 'authenticated' }),
      } as any,
    });

    await api.startListeningWithRoute?.({ route });

    expect(setExecutionRouteMock).toHaveBeenCalledWith(route);
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it('把启动手势中已开始的音频准备交给公共权限收口', async () => {
    const audioCaptureSession = createTestAudioCaptureSession();
    const api = await createTestSttApi({ audioCaptureSession });
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：本次测试使用可复用公共 Batch 的 OpenAI Service。 */
      providerId: 'openai',
      /** 中文：本次测试使用 OpenAI 的单次窗口 Service。 */
      serviceId: 'openai-window',
      /** 中文：单次窗口由公共 Batch 控制器执行。 */
      executionKind: 'unary',
      /** 中文：该 Service 使用连续窗口模式。 */
      mode: 'continuous_stream',
      /** 中文：刻意选择系统音频，验证屏幕权限分支。 */
      audioSource: 'system_audio',
      /** 中文：BYOK 路由不需要 Server 登录和计费预留。 */
      source: 'byok',
      /** 中文：测试使用固定的 Provider 模型。 */
      model: 'whisper-1',
      /** 中文：本次测试请求的稳定选择身份。 */
      selectionKey: 'stt:openai:byok:system_audio',
      /** 中文：测试不模拟设置层自动降级。 */
      fallbackReason: null,
    });

    await api.startListeningWithRoute?.({ route });

    expect(ensureAudioAccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        /** 中文：系统音频 Source 仍声明屏幕权限。 */
        sourcePermissions: ['screen'],
      }),
      undefined,
      {
        /** 中文：权限收口复用同一次真实采集准备，不再另开探针流。 */
        preparedCapture: expect.any(Promise),
      }
    );
  });

  it('passes the complete frozen session identity into the batch controller', async () => {
    const api = await createTestSttApi({
      authStore: {
        getSnapshot: () => ({ status: 'authenticated' }),
      } as any,
    });
    const route = createRoute('tencent-asr', 'server');
    const sessionContext: SttSessionEventContext = {
      /** 中文：测试请求所属的 Renderer 会话代次。 */
      sessionGeneration: 12,
      /** 中文：测试请求所属的业务并发隔离作用域。 */
      scopeKey: 'stt-scope-session-12',
      /** 中文：测试请求跨进程关联使用的会话唯一标识。 */
      sessionId: 'stt-session-12',
    };

    await api.startListeningWithRoute?.({
      route,
      sessionGeneration: sessionContext.sessionGeneration,
      scopeKey: sessionContext.scopeKey,
      sessionId: sessionContext.sessionId,
    });

    expect(setExecutionSessionContextMock).toHaveBeenCalledWith(
      sessionContext
    );
  });

  it('allows unauthenticated Tencent BYOK startup without entering Server auth', async () => {
    const route = createRoute('tencent-asr', 'byok', {
      /** 中文：设置边界冻结的 Tencent SecretId。 */
      secretId: 'sid-a',
      /** 中文：设置边界冻结的 Tencent SecretKey。 */
      secretKey: 'sk-a',
    });
    const api = await createTestSttApi({
      authStore: {
        getSnapshot: () => ({ status: 'anonymous' }),
      } as any,
    });

    await api.startListeningWithRoute?.({
      route,
      config: {
        language: 'zh-CN',
      },
    });

    expect(setExecutionRouteMock).toHaveBeenCalledWith(route);
    expect(route.providerConfig).toEqual({
      secretId: 'sid-a',
      secretKey: 'sk-a',
    });
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalledWith({
      /** 中文：公共 STT 入口只接收设置边界冻结的设备来源。 */
      audioSource: 'audio_device',
      language: 'zh-CN',
    });
  });

  it('显式路由启动失败后清理失败快照，下一次启动不复用旧路由', async () => {
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：本次测试使用 Tencent Provider。 */
      providerId: 'tencent-asr',
      /** 中文：本次测试使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：失败清理测试的实时来源固定为设备音频。 */
      audioSource: 'audio_device',
      /** 中文：本次测试冻结句窗提交模式。 */
      mode: 'sentence_window_commit',
      /** 中文：本次测试使用 Server 计费来源。 */
      source: 'server',
      /** 中文：本次测试使用的识别模型。 */
      model: 'SentenceRecognition',
      /** 中文：本次测试路由的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：测试不模拟自动降级。 */
      fallbackReason: null,
    });
    const api = await createTestSttApi({
      authStore: {
        getSnapshot: () => ({ status: 'authenticated' }),
      } as any,
    });
    const startupError = new Error('startup failed');
    startMock.mockRejectedValueOnce(startupError);

    await expect(api.startListeningWithRoute?.({ route })).rejects.toBe(
      startupError
    );
    await api.startListeningWithRoute?.({ route });

    expect(setExecutionRouteMock).toHaveBeenLastCalledWith(route);
  });

  it('rejects commitWindowNow when provider is not tencent-asr', async () => {
    const api = await createTestSttApi();

    await expect(api.commitWindowNow?.()).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('delegates commitWindowNow when provider is tencent-asr', async () => {
    const api = await createTestSttApi();
    const route = createRoute('tencent-asr', 'byok');

    await api.startListeningWithRoute?.({ route });
    await api.commitWindowNow?.();

    expect(commitNowMock).toHaveBeenCalledTimes(1);
  });

  it('rejects clearWindowNow when provider is not tencent-asr', async () => {
    const api = await createTestSttApi();

    await expect(api.clearWindowNow?.()).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('delegates clearWindowNow when provider is tencent-asr', async () => {
    const api = await createTestSttApi();
    const route = createRoute('tencent-asr', 'byok');

    await api.startListeningWithRoute?.({ route });
    await api.clearWindowNow?.();

    expect(clearNowMock).toHaveBeenCalledTimes(1);
  });

  it('rejects previewWindowAudio when provider is not tencent-asr', async () => {
    const api = await createTestSttApi();

    await expect(api.previewWindowAudio?.()).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('delegates previewWindowAudio when provider is tencent-asr', async () => {
    const api = await createTestSttApi();
    const route = createRoute('tencent-asr', 'byok');

    await api.startListeningWithRoute?.({ route });
    await api.previewWindowAudio?.({
      mode: 'play',
      startSeconds: 4,
    });

    expect(previewNowMock).toHaveBeenCalledWith({
      mode: 'play',
      startSeconds: 4,
    });
  });

  it('keeps Tencent BYOK credentials in the frozen route instead of generic start config', async () => {
    const api = await createTestSttApi({
      authStore: {
        getSnapshot: () => ({ status: 'authenticated' }),
      } as any,
    });
    const route = createRoute('tencent-asr', 'byok', {
      /** 中文：当前请求使用的 Tencent SecretId。 */
      secretId: 'sid-a',
      /** 中文：当前请求使用的 Tencent SecretKey。 */
      secretKey: 'sk-a',
    });

    await api.startListeningWithRoute?.({
      route,
      config: {
        language: 'zh-CN',
      },
    });

    expect(setExecutionRouteMock).toHaveBeenCalledWith(route);
    expect(startMock).toHaveBeenCalledWith({
      /** 中文：测试验证批处理只接收公共入口冻结的中性来源。 */
      audioSource: 'audio_device',
      language: 'zh-CN',
    });
  });

  it('delegates debugRefineWindowNow when provider is tencent-asr', async () => {
    const api = await createTestSttApi();
    const route = createRoute('tencent-asr', 'byok');

    await api.startListeningWithRoute?.({ route });
    await api.debugRefineWindowNow?.();

    expect(debugRefineNowMock).toHaveBeenCalledTimes(1);
  });

  it('uses 60 seconds reserve amount by default for tencent server mode', async () => {
    const api = await createTestSttApi({
      authStore: {
        getSnapshot: () => ({ status: 'authenticated' }),
      } as any,
    });
    const route = createRoute('tencent-asr', 'server');

    await api.startListeningWithRoute?.({ route });

    expect(createSttBatchControllerMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reserveAmount: 60,
      })
    );
  });

  it('does not pass platform OpenAI env key into batch controller', async () => {
    const previousOpenAiKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-platform-openai';
    try {
      await createTestSttApi();

      const controllerConfig = createSttBatchControllerMock.mock.calls[0]?.[0];
      /** 中文：公共控制器不得再接收平台 OpenAI 密钥或默认模型。 */
      expect(controllerConfig).not.toHaveProperty('apiKey');
      expect(controllerConfig).not.toHaveProperty('apiBaseUrl');
      expect(controllerConfig).not.toHaveProperty('model');
    } finally {
      process.env.OPENAI_API_KEY = previousOpenAiKey;
    }
  });
});
