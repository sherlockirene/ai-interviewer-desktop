// Unit tests for preload-backed facades and error contracts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiQuestionInput, AiTaskStreamEvent } from 'lib/ai/types';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttFileTranscriptionRequest } from 'shared/stt/fileTranscription';
import type {
  SttEventContext,
  SttEventProviderMeta,
  SttProviderId,
} from 'shared/stt/types';

import {
  PreloadAiFacade,
  PreloadAudioCaptureFacade,
  PreloadSttEventSubscriptionFacade,
  PreloadSttFacade,
  createPreloadInterviewFacade,
} from '../preload/PreloadInterviewFacade';
import { createSttSessionRouteContext } from '../preload/sttSessionRouteContext';

type WindowWithApp = Window & {
  App?: {
    stt?: {
      startListening?: (config?: {
        deviceId?: string;
        autoCommitSilenceMs?: number;
      }) => Promise<void>;
      startListeningWithRoute?: (input: {
        route: SttCapabilityRoute;
        config?: unknown;
      }) => Promise<void>;
      stopListening?: () => Promise<unknown>;
      finalizeRemoteAudioSegment?: () => Promise<unknown>;
      transcribeBoundAudio?: (input: {
        requestId: string;
        storageRef: string;
        route: SttCapabilityRoute;
      }) => Promise<{ requestId: string; text: string }>;
      cancelBoundAudioTranscription?: (requestId: string) => void;
      updateConfig?: (config: {
        deviceId?: string;
        autoCommitSilenceMs?: number;
      }) => Promise<void>;
      previewWindowAudio?: (input?: {
        mode?: 'play' | 'pause';
        startSeconds?: number;
      }) => Promise<void>;
      debugRefineWindowNow?: () => Promise<void>;
      setProvider?: (provider: 'macos' | 'openai' | 'tencent-asr') => void;
      onPartial?: (listener: (text: string) => void) => () => void;
      onFinal?: (listener: (text: string) => void) => () => void;
      onError?: (listener: (error: { code: string }) => void) => () => void;
    };
    ai?: {
      executeAiTask?: (input: string | AiQuestionInput) => Promise<{
        rawText: string;
        usage?: {
          unit: 'token';
          quantity: number;
          inputQuantity?: number;
          outputQuantity?: number;
        };
      }>;
      streamAiTask?: (
        input: string | AiQuestionInput,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        cancel: () => void;
        unsubscribe: () => void;
      };
      cancelAiTask?: (
        reason?: 'user_interrupt' | 'timeout' | 'superseded',
        options?: { scopeKey?: string }
      ) => void;
    };
    audioRecording?: {
      start?: (options: {
        captureConfig?: { mode?: 'system' | 'device'; deviceId?: string };
      }) => Promise<{ path: string }>;
      stop?: () => Promise<
        void | { captured?: boolean; durationSec?: number; effectiveSpeechSec?: number }
      >;
    };
  };
};

const createTestRoute = (
  /** 中文：本次测试启动或保存音频任务使用的 Provider。 */
  providerId: SttProviderId,
  /** 中文：本次测试使用的能力来源。 */
  source: SttCapabilityRoute['source'] =
    providerId === 'macos' ? 'local' : 'byok',
  /** 中文：本次测试使用的模型；本地能力没有模型。 */
  model: string | null = providerId === 'macos' ? null : 'test-model'
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由所属的 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：设置边界解析出的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'macos'
        ? 'macos-native'
        : providerId === 'openai'
          ? 'openai-window'
          : 'tencent-sentence',
    /** 中文：本地服务使用会话形态，云端测试服务使用单次形态。 */
    executionKind: providerId === 'macos' ? 'local_session' : 'unary',
    /** 中文：实时 Facade 测试固定使用设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：设置边界解析出的能力来源。 */
    source,
    /** 中文：Tencent 使用句窗模式，其余测试使用连续窗口模式。 */
    mode: providerId === 'tencent-asr' ? 'sentence_window_commit' : 'continuous_stream',
    /** 中文：设置边界解析出的模型。 */
    model,
    /** 中文：用于 Debug 和请求关联的稳定选择身份。 */
    selectionKey: `stt:${providerId}:${source}:${model ?? ''}`,
    /** 中文：测试中不模拟设置阶段自动降级。 */
    fallbackReason: null,
  });

describe('PreloadInterviewFacade', () => {
  const originalWindow = globalThis.window;
  const testRoute: SttCapabilityRoute = Object.freeze({
    /** 中文：测试流式会话属于 STT 能力域。 */
    domain: 'stt',
    /** 中文：测试使用云端 STT Provider。 */
    providerId: 'tencent-asr',
    /** 中文：测试使用 Tencent 一句话服务。 */
    serviceId: 'tencent-sentence',
    /** 中文：Tencent 一句话服务采用单次执行形态。 */
    executionKind: 'unary',
    /** 中文：测试路由使用设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：测试流式会话使用 Server 来源。 */
    source: 'server',
    /** 中文：测试流式会话使用句窗提交模式。 */
    mode: 'sentence_window_commit',
    /** 中文：测试流式会话使用的模型。 */
    model: 'SentenceRecognition',
    /** 中文：用于测试和诊断关联的稳定选择身份。 */
    selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
    /** 中文：测试不模拟设置阶段自动降级。 */
    fallbackReason: null,
  });
  const setWindow = (value: WindowWithApp) => {
    vi.stubGlobal('window', value as unknown as Window);
  };

  beforeEach(() => {
    setWindow({} as WindowWithApp);
  });

  afterEach(() => {
    vi.stubGlobal('window', originalWindow);
  });

  it('throws provider_not_configured when STT bridge missing', async () => {
    const facade = new PreloadSttFacade(() => 'system');

    await expect(
      facade.startListeningWithRoute(createTestRoute('macos'))
    ).rejects.toEqual({
      code: 'provider_not_configured',
    });
  });

  it('restores cancellation after the bridge and releases the route for another start', async () => {
    const startListeningWithRoute = vi.fn()
      .mockResolvedValueOnce(JSON.parse('{"status":"cancelled"}'))
      .mockResolvedValueOnce(undefined);
    setWindow({ App: { stt: { startListeningWithRoute } } } as unknown as WindowWithApp);
    const context = createSttSessionRouteContext();
    const facade = new PreloadSttFacade(() => 'system', context);
    await expect(facade.startListeningWithRoute(createTestRoute('macos')))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(context.current()).toBeNull();
    await expect(facade.startListeningWithRoute(createTestRoute('macos')))
      .resolves.toBeUndefined();
    expect(startListeningWithRoute).toHaveBeenCalledTimes(2);
  });

  it('does not reinterpret a real startup failure as cancellation', async () => {
    const failure = { code: 'retryable', reason: 'local_stt_runtime_failed' };
    const startListeningWithRoute = vi.fn().mockRejectedValue(failure);
    setWindow({ App: { stt: { startListeningWithRoute } } } as unknown as WindowWithApp);
    const facade = new PreloadSttFacade();
    await expect(facade.startListeningWithRoute(createTestRoute('macos')))
      .rejects.toBe(failure);
  });

  it('forwards selected device id to STT bridge', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    const route = createTestRoute('macos');
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade(() => 'device-1');

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: {
        /** 中文：外置设备被归一化为中性设备来源。 */
        audioSource: 'audio_device',
        deviceId: 'device-1',
      },
    });
  });

  it('在 Provider 无关的边界冻结系统音频来源', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    const route = Object.freeze({
      ...createTestRoute('macos'),
      /** 中文：设置页已将本次实时会话来源冻结为系统音频。 */
      audioSource: 'system_audio' as const,
    });
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade(() => 'system');

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: {
        /** 中文：来源由设备选择解析，不由 Provider ID 推断。 */
        audioSource: 'system_audio',
      },
    });
  });

  it('冻结路由来源后不允许旧配置覆盖音频来源', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);
    const route: SttCapabilityRoute = Object.freeze({
      ...createTestRoute('macos'),
      /** 中文：设置边界已将本次会话来源冻结为设备音频。 */
      audioSource: 'audio_device',
    });
    const facade = new PreloadSttFacade(() => 'system');

    await facade.startListeningWithRoute(route, {
      /** 中文：故意保留旧调用方的系统音频配置，验证不能覆盖路由。 */
      audioSource: 'system_audio',
    });

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: {
        /** 中文：下游只能收到设置路由冻结的设备来源。 */
        audioSource: 'audio_device',
      },
    });
  });

  it('does not use the legacy STT start bridge without an atomic route bridge', async () => {
    const startListening = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        stt: { startListening },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadSttFacade();

    await expect(
      facade.startListeningWithRoute(createTestRoute('macos'))
    ).rejects.toEqual({
      code: 'provider_not_configured',
    });
    expect(startListening).not.toHaveBeenCalled();
  });

  it('atomically transfers the frozen STT route to the preload bridge', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    const setProvider = vi.fn();
    setWindow({
      App: {
        stt: { startListeningWithRoute, setProvider },
      },
    } as unknown as WindowWithApp);
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：本次测试使用的云端 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：测试使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该实时会话的音频来源在路由中冻结为设备输入。 */
      audioSource: 'audio_device',
      /** 中文：本次测试使用 Server 来源。 */
      source: 'server',
      /** 中文：测试使用句窗提交模式。 */
      mode: 'sentence_window_commit',
      /** 中文：本次测试使用的模型标识。 */
      model: 'SentenceRecognition',
      /** 中文：本次测试路由的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：本次测试没有设置降级原因。 */
      fallbackReason: null,
    });
    const facade = new PreloadSttFacade(() => null);

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: {
        /** 中文：没有具体设备时沿用路由冻结的系统音频来源。 */
        audioSource: 'audio_device',
      },
    });
    expect(setProvider).not.toHaveBeenCalled();
  });

  it('does not replace an active route while a second start is still pending', async () => {
    let resolveStart: (() => void) | undefined;
    const startListeningWithRoute = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveStart = resolve;
        })
    );
    setWindow({
      App: {
        stt: {
          startListeningWithRoute,
          stopListening: vi.fn().mockResolvedValue(null),
        },
      },
    } as unknown as WindowWithApp);
    const firstRoute: SttCapabilityRoute = Object.freeze({
      /** 中文：第一场启动请求使用的固定 STT 路由。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      /** 中文：第一场使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该实时会话的音频来源在路由中冻结为设备输入。 */
      audioSource: 'audio_device',
      source: 'server',
      /** 中文：第一场使用句窗提交模式。 */
      mode: 'sentence_window_commit',
      model: 'sentence-model-a',
      selectionKey: 'stt:tencent-asr:server:sentence-model-a',
      fallbackReason: null,
    });
    const secondRoute: SttCapabilityRoute = Object.freeze({
      /** 中文：第二次启动尝试使用的另一份路由。 */
      domain: 'stt',
      providerId: 'openai',
      /** 中文：第二场使用 OpenAI 当前窗口服务。 */
      serviceId: 'openai-window',
      /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该实时会话的音频来源在路由中冻结为设备输入。 */
      audioSource: 'audio_device',
      source: 'byok',
      /** 中文：第二场使用连续音频调度模式。 */
      mode: 'continuous_stream',
      model: 'whisper-model-b',
      selectionKey: 'stt:openai:byok:whisper-model-b',
      fallbackReason: null,
    });
    const sessionRouteContext = createSttSessionRouteContext();
    const facade = new PreloadSttFacade(undefined, sessionRouteContext);

    const firstStart = facade.startListeningWithRoute(firstRoute);
    await expect(facade.startListeningWithRoute(secondRoute)).rejects.toEqual({
      code: 'conflict',
      reason: 'stt_start_already_active',
    });
    expect(sessionRouteContext.current()?.route).toEqual(firstRoute);
    expect(startListeningWithRoute).toHaveBeenCalledTimes(1);

    resolveStart?.();
    await firstStart;
    await facade.stopListening();
  });

  it('merges selected device and route source for explicit route startup', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：显式启动使用的云端 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：显式启动使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该实时会话的音频来源在路由中冻结为设备输入。 */
      audioSource: 'audio_device',
      /** 中文：路由来源由设置层固定为 Server。 */
      source: 'server',
      /** 中文：显式启动使用句窗提交模式。 */
      mode: 'sentence_window_commit',
      /** 中文：路由使用的识别模型。 */
      model: 'SentenceRecognition',
      /** 中文：路由的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：本次启动没有发生自动降级。 */
      fallbackReason: null,
    });
    const facade = new PreloadSttFacade(() => 'device-1');

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: {
        /** 中文：设备选择与 Provider 路由分离。 */
        audioSource: 'audio_device',
        deviceId: 'device-1',
      },
    });
  });

  it('forwards remote replay segment lifecycle results from STT bridge', async () => {
    const remoteSegment = {
      audioParty: 'remote' as const,
      segmentId: 'remote-1',
      durationSec: 1,
      effectiveSpeechSec: 0.8,
      storageRef: '/recordings/remote-1.wav',
      capturedAt: 100,
      captureConfig: { mode: 'device' },
    };
    const stopListening = vi.fn().mockResolvedValue(remoteSegment);
    const finalizeRemoteAudioSegment = vi
      .fn()
      .mockResolvedValue(remoteSegment);
    setWindow({
      App: {
        stt: { stopListening, finalizeRemoteAudioSegment },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadSttFacade();

    await expect(facade.stopListening()).resolves.toBe(remoteSegment);
    await expect(facade.finalizeRemoteAudioSegment()).resolves.toBe(
      remoteSegment
    );

    expect(stopListening).toHaveBeenCalledTimes(1);
    expect(finalizeRemoteAudioSegment).toHaveBeenCalledTimes(1);
  });

  it('returns a cancellable bound-audio transcription session', async () => {
    const transcribeBoundAudio = vi.fn().mockResolvedValue({
      requestId: 'file-request-1',
      text: '候选人回答',
    });
    const cancelBoundAudioTranscription = vi.fn();
    const setProvider = vi.fn();
    setWindow({
      App: {
        stt: {
          transcribeBoundAudio,
          cancelBoundAudioTranscription,
          setProvider,
        },
      },
    } as unknown as WindowWithApp);
    const route = createTestRoute('openai');
    const facade = new PreloadSttFacade();
    const request = {
      requestId: 'file-request-1',
      storageRef: '/tmp/answer.wav',
      route,
    };

    const session = facade.transcribeBoundAudio(request);
    session.cancel();

    expect(cancelBoundAudioTranscription).toHaveBeenCalledWith(
      'file-request-1'
    );
    expect(setProvider).not.toHaveBeenCalled();
    expect(transcribeBoundAudio).toHaveBeenCalledWith(request);
    await expect(session.result).resolves.toEqual({
      requestId: 'file-request-1',
      text: '候选人回答',
    });
  });

  it('transfers the frozen STT route with bound-audio transcription', async () => {
    const transcribeBoundAudio = vi.fn().mockResolvedValue({
      requestId: 'file-request-route-1',
      text: '文件转写',
    });
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：本次保存音频任务使用的云端 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：保存音频任务使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 保存音频采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该保存音频会话的音频来源在路由中冻结为录音。 */
      audioSource: 'recording',
      /** 中文：保存音频任务必须沿用设置层解析出的 Server 来源。 */
      source: 'server',
      /** 中文：保存音频任务使用句窗提交模式。 */
      mode: 'sentence_window_commit',
      /** 中文：保存音频任务使用的模型标识。 */
      model: 'SentenceRecognition',
      /** 中文：保存音频任务的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：保存音频任务没有发生设置降级。 */
      fallbackReason: null,
    });
    setWindow({
      App: {
        stt: {
          transcribeBoundAudio,
          cancelBoundAudioTranscription: vi.fn(),
        },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadSttFacade();
    const input = {
      requestId: 'file-request-route-1',
      storageRef: '/tmp/answer.wav',
      route,
    };

    const session = facade.transcribeBoundAudio(input);

    expect(transcribeBoundAudio).toHaveBeenCalledWith(input);
    await expect(session.result).resolves.toEqual({
      requestId: 'file-request-route-1',
      text: '文件转写',
    });
  });

  it('uses the explicit file route supplied by the caller', async () => {
    const transcribeBoundAudio = vi.fn().mockResolvedValue({
      requestId: 'file-request-explicit-route-1',
      text: '沿用冻结路由',
    });
    const explicitRoute = createTestRoute(
      'tencent-asr',
      'server',
      'SentenceRecognition'
    );
    setWindow({
      App: {
        stt: {
          transcribeBoundAudio,
          cancelBoundAudioTranscription: vi.fn(),
        },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadSttFacade();

    const session = facade.transcribeBoundAudio({
      requestId: 'file-request-explicit-route-1',
      storageRef: '/tmp/answer.wav',
      route: explicitRoute,
    });

    expect(transcribeBoundAudio).toHaveBeenCalledWith({
      requestId: 'file-request-explicit-route-1',
      storageRef: '/tmp/answer.wav',
      route: explicitRoute,
    });
    await expect(session.result).resolves.toEqual({
      requestId: 'file-request-explicit-route-1',
      text: '沿用冻结路由',
    });
  });

  it('rejects bound-audio transcription without an explicit route', async () => {
    const transcribeBoundAudio = vi.fn().mockResolvedValue({
      requestId: 'file-request-no-route-1',
      text: '不应发送',
    });
    setWindow({
      App: {
        stt: {
          transcribeBoundAudio,
          cancelBoundAudioTranscription: vi.fn(),
        },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadSttFacade();

    const session = facade.transcribeBoundAudio({
      requestId: 'file-request-no-route-1',
      storageRef: '/tmp/answer.wav',
      // 中文：缺少完整路由时必须在 Facade 边界拒绝请求。
      route: undefined,
    } as unknown as SttFileTranscriptionRequest);

    expect(transcribeBoundAudio).not.toHaveBeenCalled();
    await expect(session.result).rejects.toEqual({
      code: 'provider_not_configured',
    });
  });

  it('records local audio and returns a replay-bindable segment on stop', async () => {
    const start = vi.fn().mockResolvedValue({
      path: '/tmp/local-audio.wav',
    });
    const stop = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        audioRecording: { start, stop },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadAudioCaptureFacade(() => 1_000);

    await facade.start({ mode: 'device', deviceId: 'local-device' });
    const segment = await facade.stop();

    expect(start).toHaveBeenCalledWith({
      captureConfig: {
        mode: 'device',
        deviceId: 'local-device',
      },
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(segment).toEqual(
      expect.objectContaining({
        durationSec: 0,
        effectiveSpeechSec: 0,
        storageRef: '/tmp/local-audio.wav',
        capturedAt: 1_000,
      })
    );
  });

  it('does not return a replay audio segment when local recording captures no input', async () => {
    const start = vi.fn().mockResolvedValue({
      path: '/tmp/local-audio.wav',
    });
    const stop = vi.fn().mockResolvedValue({ captured: false });
    setWindow({
      App: {
        audioRecording: { start, stop },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadAudioCaptureFacade(() => 1_000);

    await facade.start({ mode: 'device', deviceId: 'local-device' });
    const segment = await facade.stop();

    expect(segment).toBeNull();
  });

  it('uses local recording speech stats when building replay audio segment', async () => {
    const start = vi.fn().mockResolvedValue({
      path: '/tmp/local-audio.wav',
    });
    const stop = vi.fn().mockResolvedValue({
      captured: true,
      durationSec: 10,
      effectiveSpeechSec: 4,
      removedSilenceMs: 6_000,
      speechSegmentsCount: 2,
      vadEngine: 'energy',
      compactEnabled: true,
    });
    setWindow({
      App: {
        audioRecording: { start, stop },
      },
    } as unknown as WindowWithApp);
    const facade = new PreloadAudioCaptureFacade(() => 1_000);

    await facade.start({ mode: 'device', deviceId: 'local-device' });
    const segment = await facade.stop();

    expect(segment).toEqual(
      expect.objectContaining({
        durationSec: 10,
        effectiveSpeechSec: 4,
        removedSilenceMs: 6_000,
        speechSegmentsCount: 2,
        vadEngine: 'energy',
        compactEnabled: true,
        storageRef: '/tmp/local-audio.wav',
      })
    );
  });

  it('没有设备选择时仍冻结系统音频来源', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    const route = Object.freeze({
      ...createTestRoute('macos'),
      /** 中文：设置页已将本次实时会话来源冻结为系统音频。 */
      audioSource: 'system_audio' as const,
    });
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade(() => null);

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: { audioSource: 'system_audio' },
    });
  });

  it('uses the frozen STT route source when building cloud provider config', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：设置层选定的云端 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：设置层选定 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该实时会话的音频来源在路由中冻结为系统音频。 */
      audioSource: 'system_audio',
      /** 中文：设置层本次选择 Server 来源。 */
      source: 'server',
      /** 中文：设置层本次选择句窗提交模式。 */
      mode: 'sentence_window_commit',
      /** 中文：测试模型用于组成稳定选择身份。 */
      model: 'SentenceRecognition',
      /** 中文：测试路由的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：本次设置没有发生降级。 */
      fallbackReason: null,
    });
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade(() => null);

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: { audioSource: 'system_audio' },
    });
  });

  it('系统音频来源不依赖 macOS Provider 特判', async () => {
    const startListeningWithRoute = vi.fn().mockResolvedValue(undefined);
    const route = Object.freeze({
      ...createTestRoute('macos'),
      /** 中文：设置页已将本次实时会话来源冻结为系统音频。 */
      audioSource: 'system_audio' as const,
    });
    setWindow({
      App: {
        stt: { startListeningWithRoute },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade(() => 'system');

    await facade.startListeningWithRoute(route);

    expect(startListeningWithRoute).toHaveBeenCalledWith({
      route,
      config: { audioSource: 'system_audio' },
    });
  });

  it('forwards updateConfig to the STT bridge', async () => {
    const updateConfig = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        stt: { updateConfig },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade();

    await facade.updateConfig({ autoCommitSilenceMs: 1200 });

    expect(updateConfig).toHaveBeenCalledWith({
      autoCommitSilenceMs: 1200,
    });
  });

  it('forwards previewWindowAudio to the STT bridge', async () => {
    const previewWindowAudio = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        stt: { previewWindowAudio },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade();
    await facade.previewWindowAudio({
      mode: 'play',
      startSeconds: 5,
    });

    expect(previewWindowAudio).toHaveBeenCalledWith({
      mode: 'play',
      startSeconds: 5,
    });
  });

  it('forwards debugRefineWindowNow to the STT bridge', async () => {
    const debugRefineWindowNow = vi.fn().mockResolvedValue(undefined);
    setWindow({
      App: {
        stt: { debugRefineWindowNow },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadSttFacade();
    await facade.debugRefineWindowNow();

    expect(debugRefineWindowNow).toHaveBeenCalledTimes(1);
  });

  it('throws provider_not_configured when AI bridge missing', async () => {
    const facade = new PreloadAiFacade();

    await expect(facade.executeAiTask('hello')).rejects.toEqual({
      code: 'provider_not_configured',
    });
  });

  it('restores the selection phase encoded by the preload bridge', async () => {
    const executeAiTask = vi.fn().mockRejectedValue({
      code: 'ai_selection:provider_not_configured',
      reason: 'available_providers_empty',
    });
    setWindow({
      App: {
        ai: { executeAiTask },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();

    await expect(facade.executeAiTask('hello')).rejects.toEqual({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
      phase: 'selection',
    });
  });

  it('forwards structured AI input through the generic task bridge', async () => {
    const executeAiTask = vi.fn().mockResolvedValue({
      rawText: '{"summary":"Structured summary","keyPoints":["Structured key point"],"explanation":"Structured explanation"}',
      usage: {
        unit: 'token',
        quantity: 12,
        inputQuantity: 8,
        outputQuantity: 4,
      },
    });
    setWindow({
      App: {
        ai: {
          executeAiTask,
        },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();
    const input: AiQuestionInput = {
      question: 'Question?',
      context: 'Memory context.',
    };
    const result = await facade.executeAiTask(input);

    expect(executeAiTask).toHaveBeenCalledWith(input);
    expect(result).toEqual({
      rawText: '{"summary":"Structured summary","keyPoints":["Structured key point"],"explanation":"Structured explanation"}',
      usage: {
        unit: 'token',
        quantity: 12,
        inputQuantity: 8,
        outputQuantity: 4,
      },
    });
  });

  it('forwards AI streaming when preload stream bridge is available', () => {
    const streamSession = {
      cancelMode: 'hard' as const,
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    const streamAiTask = vi.fn().mockReturnValue(streamSession);
    setWindow({
      App: {
        ai: {
          streamAiTask,
        },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();
    const onEvent = vi.fn();
    const session = facade.streamAiTask(
      'stream question',
      onEvent
    );
    session.cancel();
    session.unsubscribe();

    expect(streamAiTask).toHaveBeenCalledWith(
      'stream question',
      expect.any(Function)
    );
    expect(session.cancelMode).toBe('hard');
    expect(streamSession.cancel).toHaveBeenCalledTimes(1);
    expect(streamSession.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('在流式桥接边界解码无 Provider 错误，避免任务层降级为通用失败', () => {
    const streamSession = {
      cancelMode: 'hard' as const,
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    const streamAiTask = vi.fn(
      (
        /** 中文：模拟 Preload 流式桥接收到的任务输入。 */
        _input: string,
        /** 中文：模拟 Preload 流式桥接传回的事件监听器。 */
        bridgeOnEvent: (event: AiTaskStreamEvent) => void
      ) => {
        bridgeOnEvent({
          type: 'error',
          error: {
            /** 中文：Electron 桥接为保留选择阶段而编码的错误码。 */
            code: 'ai_selection:provider_not_configured',
            reason: 'available_providers_empty',
            retryable: false,
          },
        });
        return streamSession;
      }
    );
    setWindow({
      App: {
        ai: {
          streamAiTask,
        },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();
    const onEvent = vi.fn();
    facade.streamAiTask('stream question', onEvent);

    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'provider_not_configured',
        reason: 'available_providers_empty',
        retryable: false,
        phase: 'selection',
      },
    });
  });

  it('throws provider_not_configured when stream bridge is missing', () => {
    const executeAiTask = vi.fn().mockResolvedValue({
      rawText: '{"summary":"One-shot summary"}',
      usage: {
        unit: 'token',
        quantity: 7,
      },
    });
    setWindow({
      App: {
        ai: {
          executeAiTask,
        },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();
    const onEvent = vi.fn();
    expect(() =>
      facade.streamAiTask('fallback stream', onEvent)
    ).toThrowError();
    try {
      facade.streamAiTask('fallback stream', onEvent);
    } catch (error) {
      expect(error).toMatchObject({
        code: 'provider_not_configured',
      });
    }
    expect(executeAiTask).not.toHaveBeenCalled();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('forwards scoped AI cancellation to the preload bridge', () => {
    const cancelAiTask = vi.fn();
    setWindow({
      App: {
        ai: {
          cancelAiTask,
        },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();
    facade.cancelAiTask('user_interrupt', {
      scopeKey: 'interview-answer:card:card-1',
    });

    expect(cancelAiTask).toHaveBeenCalledWith('user_interrupt', {
      scopeKey: 'interview-answer:card:card-1',
    });
  });

  it('throws provider_not_configured when result stream bridge is missing', () => {
    const executeAiTask = vi.fn().mockResolvedValue({
      rawText: '{"summary":"One-shot summary"}',
      usage: {
        unit: 'token',
        quantity: 7,
      },
    });
    setWindow({
      App: {
        ai: {
          executeAiTask,
        },
      },
    } as unknown as WindowWithApp);

    const facade = new PreloadAiFacade();
    const onEvent = vi.fn();
    expect(() =>
      facade.streamAiTask('fallback result', onEvent)
    ).toThrowError();
    try {
      facade.streamAiTask('fallback result', onEvent);
    } catch (error) {
      expect(error).toMatchObject({
        code: 'provider_not_configured',
      });
    }
    expect(executeAiTask).not.toHaveBeenCalled();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('subscribes STT event stream to the preload bridge', () => {
    const onPartial = vi.fn().mockReturnValue(() => undefined);
    const onFinal = vi.fn().mockReturnValue(() => undefined);
    const onError = vi.fn().mockReturnValue(() => undefined);
    setWindow({
      App: {
        stt: {
          onPartial,
          onFinal,
          onError,
        },
      },
    } as unknown as WindowWithApp);

    const { sttEvents } = createPreloadInterviewFacade();
    const partialListener = vi.fn();
    const finalListener = vi.fn();
    const errorListener = vi.fn();

    sttEvents.onEvent(event => {
      if (event.kind === 'partial') {
        partialListener(event.text ?? '');
      } else if (event.kind === 'final') {
        finalListener(event.text ?? '');
      } else if (event.kind === 'error') {
        errorListener(event.error);
      }
    });

    expect(onPartial).toHaveBeenCalledOnce();
    expect(onFinal).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledOnce();
  });

  it('switches STT normalization semantics when the next session starts', () => {
    let finalListener:
      | ((
          text: string,
          context?: SttEventContext,
          providerMeta?: SttEventProviderMeta
        ) => void)
      | undefined;
    const onPartial = vi.fn().mockReturnValue(() => undefined);
    const onFinal = vi
      .fn()
      .mockImplementation(
        (
          listener: (
            text: string,
            context?: SttEventContext,
            providerMeta?: SttEventProviderMeta
          ) => void
        ) => {
          finalListener = listener;
          return () => undefined;
        }
      );
    const onError = vi.fn().mockReturnValue(() => undefined);
    setWindow({
      App: {
        stt: {
          onPartial,
          onFinal,
          onError,
        },
      },
    } as unknown as WindowWithApp);

    const sessionRouteContext = createSttSessionRouteContext();
    const firstSession = sessionRouteContext.begin({
      domain: 'stt',
      providerId: 'tencent-asr',
      /** 中文：首个事件会话使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：该事件会话的音频来源在路由中冻结为设备输入。 */
      audioSource: 'audio_device',
      source: 'server',
      /** 中文：首个事件会话使用句窗提交模式。 */
      mode: 'sentence_window_commit',
      model: 'sentence-model',
      selectionKey: 'stt:tencent-asr',
      fallbackReason: null,
    });
    const { sttEvents } = createPreloadInterviewFacade({
      sessionRouteContext,
    });
    const finalTexts: string[] = [];
    sttEvents.onEvent(event => {
      if (event.kind === 'final') {
        finalTexts.push(event.text ?? '');
      }
    });

    finalListener?.('你好', {
      sessionGeneration: firstSession.generation,
      scopeKey: firstSession.scopeKey,
      sessionId: firstSession.sessionId,
    });
    finalListener?.('你好世界', {
      sessionGeneration: firstSession.generation,
      scopeKey: firstSession.scopeKey,
      sessionId: firstSession.sessionId,
    });

    sessionRouteContext.end(firstSession.generation);
    sessionRouteContext.begin({
      domain: 'stt',
      providerId: 'macos',
      /** 中文：第二个事件会话使用 macOS 原生服务。 */
      serviceId: 'macos-native',
      /** 中文：macOS 服务采用本地会话执行形态。 */
      executionKind: 'local_session',
      /** 中文：该事件会话的音频来源在路由中冻结为设备输入。 */
      audioSource: 'audio_device',
      source: 'local',
      /** 中文：第二个事件会话使用连续音频调度模式。 */
      mode: 'continuous_stream',
      model: null,
      selectionKey: 'stt:macos',
      fallbackReason: null,
    });
    const secondSession = sessionRouteContext.current();
    if (!secondSession) throw new Error('测试会话上下文未建立');
    finalListener?.(
      'mac one',
      {
        sessionGeneration: secondSession.generation,
        scopeKey: secondSession.scopeKey,
        sessionId: secondSession.sessionId,
      },
      {
        providerId: 'macos',
        raw: {
        sessionId: 's1',
        segmentId: 1,
        revision: 1,
        kind: 'final',
        text: 'mac one',
      },
      }
    );
    finalListener?.(
      'mac one two',
      {
        sessionGeneration: secondSession.generation,
        scopeKey: secondSession.scopeKey,
        sessionId: secondSession.sessionId,
      },
      {
        providerId: 'macos',
        raw: {
        sessionId: 's1',
        segmentId: 2,
        revision: 1,
        kind: 'final',
        text: 'mac one two',
      },
      }
    );

    expect(finalTexts).toEqual([
      '你好',
      '你好世界',
      'mac one',
      'mac one two',
    ]);
  });

  it('returns no-op unsubscribers when STT bridge missing', () => {
    const { sttEvents } = createPreloadInterviewFacade();

    expect(() => sttEvents.onEvent(() => undefined)()).not.toThrow();
  });

  it('bridges streaming events into the streaming facade', () => {
    const onPartial = vi.fn().mockReturnValue(() => undefined);
    const onFinal = vi.fn().mockReturnValue(() => undefined);
    const onError = vi.fn().mockReturnValue(() => undefined);
    setWindow({
      App: {
        stt: {
          onPartial,
          onFinal,
          onError,
        },
      },
    } as unknown as WindowWithApp);

    const { sttEventSubscriptionFacade: facade } =
      createPreloadInterviewFacade();
    const onEvent = vi.fn();

    facade.subscribe(onEvent, testRoute);

    expect(onPartial).toHaveBeenCalledOnce();
    expect(onFinal).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledOnce();
  });

  it('unsubscribes streaming listeners on stop/cancel', async () => {
    const stopPartial = vi.fn();
    const stopFinal = vi.fn();
    const stopError = vi.fn();
    const onPartial = vi.fn().mockReturnValue(stopPartial);
    const onFinal = vi.fn().mockReturnValue(stopFinal);
    const onError = vi.fn().mockReturnValue(stopError);
    setWindow({
      App: {
        stt: {
          onPartial,
          onFinal,
          onError,
        },
      },
    } as unknown as WindowWithApp);

    const { sttEventSubscriptionFacade: facade } =
      createPreloadInterviewFacade();
    const session = facade.subscribe(() => undefined, testRoute);

    await session.stop();
    await session.cancel();

    expect(stopPartial).toHaveBeenCalledOnce();
    expect(stopFinal).toHaveBeenCalledOnce();
    expect(stopError).toHaveBeenCalledOnce();
  });

  it('normalizes streaming errors from the bridge', () => {
    let errorListener:
      | ((error: unknown, context?: SttEventContext) => void)
      | undefined;
    const onPartial = vi.fn().mockReturnValue(() => undefined);
    const onFinal = vi.fn().mockReturnValue(() => undefined);
    const onError = vi
      .fn()
      .mockImplementation(
        (listener: (error: unknown, context?: SttEventContext) => void) => {
        errorListener = listener;
        return () => undefined;
        }
      );
    setWindow({
      App: {
        stt: {
          onPartial,
          onFinal,
          onError,
        },
      },
    } as unknown as WindowWithApp);

    const sessionRouteContext = createSttSessionRouteContext();
    const { sttEventSubscriptionFacade: facade } =
      createPreloadInterviewFacade({
      sessionRouteContext,
      });
    const onEvent = vi.fn();
    facade.subscribe(onEvent, testRoute);

    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');

    errorListener?.(
      { code: 'retryable' },
      {
        sessionGeneration: session.generation,
        scopeKey: session.scopeKey,
        sessionId: session.sessionId,
      }
    );

    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'provider_error',
        message: 'retryable',
        retryable: true,
        appCode: 'retryable',
      },
    });
  });

  it('emits provider error when streaming bridge is missing', () => {
    const facade = new PreloadSttEventSubscriptionFacade();
    const onEvent = vi.fn();

    facade.subscribe(onEvent, testRoute);

    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'provider_error',
        message: 'Streaming bridge unavailable.',
        retryable: false,
      },
    });
  });
});
