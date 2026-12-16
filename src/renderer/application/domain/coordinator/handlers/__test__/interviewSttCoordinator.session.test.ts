// 验证活动 STT 会话使用启动时的 Provider 模式，不被设置变更改写。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { InterviewStrategyManager } from '../../../strategy/interviewStrategyManager';
import type { InterviewPendingQuestionManager } from '../interviewPendingQuestion';

const providerCapabilityMock = vi.hoisted(() => ({
  getSttProviderCapability: vi.fn(() => ({
    displayName: '测试双服务 Provider',
    services: [],
    defaultSessionMode: 'continuous_stream',
  })),
}));

vi.mock('shared/stt/providerCapabilities', () => providerCapabilityMock);

const flowMocks = vi.hoisted(() => ({
  handleSttStart: vi.fn(),
  resolveSttRouteForStart: vi.fn(
    (
      deps: {
        /** 中文：测试替身收到设置层路由解析函数。 */
        getSttRoute: (
          requirement?: unknown
        ) => SttCapabilityRoute | null;
        /** 中文：测试替身收到当前业务的执行意图。 */
        requirement?: unknown;
      },
      requirement?: unknown
    ) => ({
      /** 中文：测试替身保持真实协调器的“先解析、后冻结”调用顺序。 */
      route: deps.getSttRoute(requirement),
      /** 中文：正常测试路由解析没有发生异常。 */
      errorHandled: false,
    })
  ),
  handleSttStop: vi.fn(),
  handleSttCommitWindow: vi.fn(),
  handleSttDebugRefineWindow: vi.fn(),
  handleSttPreviewWindow: vi.fn(),
  handleReset: vi.fn(),
  handleResetStt: vi.fn(),
  handleClearSttTranscript: vi.fn(),
  handleSttError: vi.fn(),
  finalizeLocalAudioSegmentForSend: vi.fn(),
  finalizeReplayAudioSegmentsForSend: vi.fn(),
}));

vi.mock('../../../../flows/stt/sttFlow', () => flowMocks);

import { InterviewSttCoordinator } from '../interviewSttCoordinator';

const createHarness = () => {
  let selectedRoute: SttCapabilityRoute | null = Object.freeze({
    /** 中文：测试中的当前设置路由属于 STT 能力域。 */
    domain: 'stt',
    /** 中文：测试开始时设置页选择的 Provider。 */
    providerId: 'macos',
    /** 中文：测试开始时使用 macOS 原生 STT 服务。 */
    serviceId: 'macos-native',
    /** 中文：macOS 服务采用本地会话执行形态。 */
    executionKind: 'local_session',
    /** 中文：当前实时会话固定使用设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：macOS 原生识别不经过云端计费。 */
    source: 'local',
    /** 中文：测试会话使用连续音频调度模式。 */
    mode: 'continuous_stream',
    /** 中文：本地能力没有远端模型。 */
    model: null,
    /** 中文：测试路由的稳定选择身份。 */
    selectionKey: 'stt:macos:local:',
    /** 中文：测试路由没有发生设置同步降级。 */
    fallbackReason: null,
  });
  let status: 'idle' | 'listening' = 'idle';
  let finalText: string | null = null;
  let resolveStart: (() => void) | undefined;
  let startedRoute: SttCapabilityRoute | undefined;
  let audioEvidenceErrorListener:
    | ((error: { code: string; reason?: string }, context?: unknown) => void)
    | undefined;
  let localAudioEvidenceErrorListener:
    | ((error: { code: string; reason?: string }) => void)
    | undefined;
  const appendFromStt = vi.fn();
  const pendingQuestionManager = {
    appendFromStt,
    getPendingQuestion: vi.fn(() => undefined),
    dismissPendingQuestion: vi.fn(() => true),
  } as unknown as InterviewPendingQuestionManager;
  const setFinalText = vi.fn((text: string) => {
    finalText = text;
    return true;
  });
  const setFormattedFinalText = vi.fn(() => true);
  const strategyManager = {
    getSttStreamingMode: vi.fn(() => 'batch_only' as const),
    getSttAutoCommitConfig: vi.fn(() => ({
      silenceMs: 900,
      minChars: 6,
      sentenceWindowSec: 60,
    })),
    getQuestionFormatStrategy: vi.fn(() => 'basic' as const),
  } as unknown as InterviewStrategyManager;
  const sttController = {
    startListening: vi.fn(() => true),
    stopListening: vi.fn(),
    getState: vi.fn(() => ({ status, finalText })),
    setPartialText: vi.fn(() => true),
    setFinalText,
    setFormattedFinalText,
    toggleQuestionDisplayMode: vi.fn(() => true),
    reset: vi.fn(),
    clearTranscript: vi.fn(),
  };
  const sttFacade = {
    startListeningWithRoute: vi.fn(),
    stopListening: vi.fn(async () => undefined),
    updateConfig: vi.fn(async () => undefined),
    /** 中文：模拟发送时原子轮换原生识别分段，返回已退休分段水位。 */
    rotateTranscriptSegmentAtSend: vi.fn().mockResolvedValue(null),
    finalizeCurrentTurn: vi.fn(),
    onAudioEvidenceError: vi.fn(listener => {
      audioEvidenceErrorListener = listener;
      return vi.fn();
    }),
  };
  const setProductStatusOverride = vi.fn();
  const notify = vi.fn();
  const notificationCenter = { notify: vi.fn() };
  const localAudioCapture = {
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(null),
    onAudioEvidenceError: vi.fn(listener => {
      localAudioEvidenceErrorListener = listener;
      return vi.fn();
    }),
  };
  const getSttRoute = vi.fn(() => selectedRoute);

  flowMocks.handleSttStart.mockImplementation(async deps => {
    startedRoute = deps.getSttRoute();
    await new Promise<void>(resolve => {
      resolveStart = resolve;
    });
    status = 'listening';
  });
  flowMocks.handleSttStop.mockImplementation(async () => {
    status = 'idle';
  });

  const coordinator = new InterviewSttCoordinator({
    sttFacade,
    sttController,
    strategyManager,
    streamingSession: {
      start: vi.fn(),
      stop: vi.fn(async () => undefined),
      cancel: vi.fn(async () => undefined),
    },
    pendingQuestionManager,
    fallback: {},
    notification: {
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify,
      notificationCenter,
    },
    setProductStatusOverride,
    setLastAutoTriggeredFinalText: vi.fn(),
    /** 中文：模拟设置层在每次新会话开始时提供当前 route。 */
    getSttRoute,
    /** 中文：模拟己方音频公共证据出口。 */
    localAudioCapture,
  } as unknown as ConstructorParameters<typeof InterviewSttCoordinator>[0]);

  return {
    coordinator,
    pendingQuestionManager,
    appendFromStt,
    setFinalText,
    setFormattedFinalText,
    strategyManager,
    setRoute: (nextRoute: SttCapabilityRoute | null) => {
      selectedRoute = nextRoute;
    },
    resolveStart: () => resolveStart?.(),
    getStartedRoute: () => startedRoute,
    clearTranscript: sttController.clearTranscript,
    sttFacade,
    notify,
    notificationCenter,
    triggerAudioEvidenceError: () =>
      audioEvidenceErrorListener?.({
        code: 'retryable',
        reason: 'audio_evidence_append_failed',
      }),
    triggerLocalAudioEvidenceError: () =>
      localAudioEvidenceErrorListener?.({
        code: 'retryable',
        reason: 'audio_evidence_stop_failed',
      }),
    setProductStatusOverride,
    getSttRoute,
  };
};

describe('InterviewSttCoordinator 活动会话模式', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('停止后重开的 STT 会话获得新身份', async () => {
    const harness = createHarness();
    const firstStart = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await firstStart;
    const firstIdentity = harness.coordinator.getCurrentSttSessionIdentity();
    await harness.coordinator.handleSttStop();
    const secondStart = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await secondStart;
    expect(firstIdentity).toBeTruthy();
    expect(harness.coordinator.getCurrentSttSessionIdentity()).not.toBe(firstIdentity);
  });

  it('实时收尾按水位隔离迟到旧分段并保留新分段', async () => {
    const harness = createHarness();
    const starting = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await starting;
    let finish: ((value: { text: string; boundary: { sessionId: string; segmentId: number } }) => void) | undefined;
    harness.sttFacade.finalizeCurrentTurn.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const finalizing = harness.coordinator.finalizeCurrentTurn();
    harness.coordinator.handleSttFinal('旧题迟到', { segmentIdentity: { sessionId: 'local-1', segmentId: 1, revision: 1 } });
    harness.coordinator.handleSttFinal('新题', { segmentIdentity: { sessionId: 'local-1', segmentId: 2, revision: 1 } });
    finish?.({ text: '旧题完整文本', boundary: { sessionId: 'local-1', segmentId: 1 } });
    await expect(finalizing).resolves.toBe('旧题完整文本');
    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledTimes(1);
    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledWith('新题', expect.objectContaining({ segmentId: 2 }));
  });
  it('实时收尾失败时保留等待期间收到的转写', async () => {
    const harness = createHarness();
    const starting = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await starting;
    let reject: ((error: Error) => void) | undefined;
    harness.sttFacade.finalizeCurrentTurn.mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
    const finalizing = harness.coordinator.finalizeCurrentTurn();
    harness.coordinator.handleSttFinal('等待中的结果', { segmentIdentity: { sessionId: 'local-1', segmentId: 1, revision: 1 } });
    reject?.(new Error('offline'));
    await expect(finalizing).rejects.toThrow('offline');
    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledWith('等待中的结果', expect.objectContaining({ segmentId: 1 }));
    expect(harness.clearTranscript).not.toHaveBeenCalled();
  });

  it('证据失败只提示保存风险，不停止 STT 主链路', () => {
    const harness = createHarness();

    harness.triggerAudioEvidenceError();

    expect(harness.notificationCenter.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'audio_evidence_failed',
      })
    );
    expect(harness.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(harness.notify).toHaveBeenCalled();
    expect(harness.sttFacade.stopListening).not.toHaveBeenCalled();
  });

  it('己方音频证据失败也只提示保存风险，不停止 STT 主链路', async () => {
    const harness = createHarness();
    const startPromise = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await startPromise;

    harness.triggerLocalAudioEvidenceError();

    expect(harness.notificationCenter.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'audio_evidence_failed',
      })
    );
    expect(harness.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(harness.sttFacade.stopListening).not.toHaveBeenCalled();
  });

  it('没有可用路由时保持原有配置状态和通知语义', async () => {
    const harness = createHarness();
    harness.setRoute(null);

    await harness.coordinator.handleSttStart();

    expect(harness.setProductStatusOverride).toHaveBeenCalledWith(
      'provider_not_configured'
    );
    expect(harness.notify).toHaveBeenCalled();
    expect(flowMocks.handleSttStart).not.toHaveBeenCalled();
  });

  it('启动后设置切换 Provider，仍按启动时模式处理 final', async () => {
    const harness = createHarness();

    const startPromise = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await startPromise;
    // 中文：模拟设置页在活动 STT 会话期间切换到句窗按次 Provider。
    harness.setRoute(
      Object.freeze({
        /** 中文：替换设置仍属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：模拟用户把下一次会话切换到 Tencent。 */
        providerId: 'tencent-asr',
        /** 中文：替换路由使用 Tencent 一句话服务。 */
        serviceId: 'tencent-sentence',
        /** 中文：Tencent 一句话服务采用单次执行形态。 */
        executionKind: 'unary',
        /** 中文：替换设置仍使用同一设备音频来源。 */
        audioSource: 'audio_device',
        /** 中文：替换路由使用 Server 来源。 */
        source: 'server',
        /** 中文：替换路由使用句窗提交模式。 */
        mode: 'sentence_window_commit',
        /** 中文：替换路由的识别模型。 */
        model: 'SentenceRecognition',
        /** 中文：替换路由的稳定选择身份。 */
        selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
        /** 中文：替换设置没有自动降级。 */
        fallbackReason: null,
      })
    );

    expect(harness.coordinator.getCurrentSttSessionMode()).toBe(
      'continuous_stream'
    );
    harness.coordinator.handleSttFinal('活动会话文本');

    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledWith(
      '活动会话文本',
      undefined
    );
    expect(harness.setFinalText).toHaveBeenCalledWith('活动会话文本');
    expect(harness.setFormattedFinalText).toHaveBeenCalled();
    expect(harness.getSttRoute).toHaveBeenCalledWith({
      /** 中文：面试实时语音优先长连接或本地会话，兼容现有单次窗口。 */
      executionKinds: ['streaming', 'local_session', 'unary'],
    });
  });

  it('活动会话模式直接使用冻结 Route，不读取 Provider 默认模式', async () => {
    const harness = createHarness();
    const route = Object.freeze({
      /** 中文：测试 Provider 的两个 Service 共享同一个 Provider 身份。 */
      domain: 'stt' as const,
      providerId: 'macos',
      /** 中文：模拟同一 Provider 下由选择层解析出的另一项 Service 模式。 */
      serviceId: 'dual-sentence',
      executionKind: 'unary' as const,
      /** 中文：测试切换到一句话服务时仍使用设备音频来源。 */
      audioSource: 'audio_device' as const,
      mode: 'sentence_window_commit' as const,
      source: 'local' as const,
      model: null,
      selectionKey: 'stt:macos:local::dual-sentence',
      fallbackReason: null,
    }) as SttCapabilityRoute;
    harness.setRoute(route);

    const startPromise = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await startPromise;

    expect(harness.coordinator.getCurrentSttSessionMode()).toBe(
      'sentence_window_commit'
    );
  });

  it('启动等待期间设置切换，Facade 仍收到启动瞬间冻结的 route', async () => {
    const harness = createHarness();
    const initialRoute = harness.getStartedRoute;
    const replacementRoute: SttCapabilityRoute = Object.freeze({
      /** 中文：替换设置仍属于 STT 能力域。 */
      domain: 'stt',
        /** 中文：模拟用户把下一次会话切换到 Tencent。 */
        providerId: 'tencent-asr',
        /** 中文：替换路由使用 Tencent 一句话服务。 */
        serviceId: 'tencent-sentence',
        /** 中文：Tencent 一句话服务采用单次执行形态。 */
        executionKind: 'unary',
        /** 中文：等待启动时替换路由仍冻结设备音频来源。 */
        audioSource: 'audio_device',
        /** 中文：替换路由使用 Server 来源。 */
        source: 'server',
        /** 中文：替换路由使用句窗提交模式。 */
        mode: 'sentence_window_commit',
      /** 中文：替换路由的识别模型。 */
      model: 'SentenceRecognition',
      /** 中文：替换路由的稳定选择身份。 */
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
      /** 中文：替换设置没有自动降级。 */
      fallbackReason: null,
    });

    const startPromise = harness.coordinator.handleSttStart();
    harness.setRoute(replacementRoute);
    harness.resolveStart();
    await startPromise;

    expect(initialRoute()).toMatchObject({
      providerId: 'macos',
      source: 'local',
    });
  });

  it('发送边界后丢弃旧分段迟到 final，并接收边界后的新分段', async () => {
    const harness = createHarness();
    const startPromise = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await startPromise;

    const firstSegment = {
      /** 中文：第一题分段身份；发送后该分段的迟到事件必须失效。 */
      sessionId: 'macos-session-1',
      segmentId: 1,
      revision: 1,
    };
    const secondSegment = {
      /** 中文：发送边界后创建的第二题分段身份。 */
      sessionId: 'macos-session-1',
      segmentId: 2,
      revision: 1,
    };

    harness.coordinator.handleSttPartial('第一题临时文本', {
      replace: true,
      segmentIdentity: firstSegment,
    });
    harness.sttFacade.rotateTranscriptSegmentAtSend.mockResolvedValueOnce({
      /** 中文：发送时原生已经退休的第一题识别分段。 */
      sessionId: firstSegment.sessionId,
      segmentId: firstSegment.segmentId,
    });
    await harness.coordinator.preparePendingQuestionForSend();

    expect(
      harness.sttFacade.rotateTranscriptSegmentAtSend
    ).toHaveBeenCalledTimes(1);
    expect(harness.clearTranscript).toHaveBeenCalledTimes(1);
    harness.coordinator.handleSttFinal('第一题迟到最终文本', {
      segmentIdentity: { ...firstSegment, revision: 2 },
    });
    expect(harness.pendingQuestionManager.appendFromStt).not.toHaveBeenCalled();

    harness.coordinator.handleSttPartial('第二题临时文本', {
      replace: true,
      segmentIdentity: secondSegment,
    });
    harness.coordinator.handleSttFinal('第二题最终文本', {
      segmentIdentity: secondSegment,
    });

    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledWith(
      '第二题最终文本',
      secondSegment
    );
  });

  it('原生分段尚未回调时，发送边界仍退休当前分段并保留后续新分段', async () => {
    const harness = createHarness();
    const startPromise = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await startPromise;

    let resolveBoundary: ((boundary: {
      /** 中文：原生 Speech 会话的稳定身份。 */
      sessionId: string;
      /** 中文：发送边界时原生已创建的最高分段编号。 */
      segmentId: number;
    }) => void) | undefined;
    harness.sttFacade.rotateTranscriptSegmentAtSend.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveBoundary = resolve;
        })
    );

    const preparePromise = harness.coordinator.preparePendingQuestionForSend();

    // 中文：segment-1 已在原生层创建，但发送前没有任何事件到达 Renderer。
    harness.coordinator.handleSttFinal('第一题迟到最终文本', {
      segmentIdentity: {
        sessionId: 'macos-session-1',
        segmentId: 1,
        revision: 1,
      },
    });
    harness.coordinator.handleSttFinal('第二题最终文本', {
      segmentIdentity: {
        sessionId: 'macos-session-1',
        segmentId: 2,
        revision: 1,
      },
    });

    resolveBoundary?.({ sessionId: 'macos-session-1', segmentId: 1 });
    await preparePromise;

    expect(
      harness.sttFacade.rotateTranscriptSegmentAtSend
    ).toHaveBeenCalledTimes(1);
    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledTimes(1);
    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledWith(
      '第二题最终文本',
      {
        sessionId: 'macos-session-1',
        segmentId: 2,
        revision: 1,
      }
    );
  });

  it('发送边界轮换失败时提示错误，并继续隔离已观察分段的迟到结果', async () => {
    const harness = createHarness();
    const startPromise = harness.coordinator.handleSttStart();
    harness.resolveStart();
    await startPromise;

    harness.coordinator.handleSttFinal('第一题最终文本', {
      segmentIdentity: {
        sessionId: 'macos-session-1',
        segmentId: 1,
        revision: 1,
      },
    });
    harness.appendFromStt.mockClear();
    harness.sttFacade.rotateTranscriptSegmentAtSend.mockRejectedValueOnce(
      new Error('native boundary failed')
    );

    await harness.coordinator.preparePendingQuestionForSend();

    expect(harness.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(harness.notify).toHaveBeenCalled();
    harness.coordinator.handleSttFinal('第一题迟到最终文本', {
      segmentIdentity: {
        sessionId: 'macos-session-1',
        segmentId: 1,
        revision: 2,
      },
    });
    harness.coordinator.handleSttFinal('第二题最终文本', {
      segmentIdentity: {
        sessionId: 'macos-session-1',
        segmentId: 2,
        revision: 1,
      },
    });

    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledTimes(
      1
    );
    expect(harness.pendingQuestionManager.appendFromStt).toHaveBeenCalledWith(
      '第二题最终文本',
      {
        sessionId: 'macos-session-1',
        segmentId: 2,
        revision: 1,
      }
    );
  });
});
