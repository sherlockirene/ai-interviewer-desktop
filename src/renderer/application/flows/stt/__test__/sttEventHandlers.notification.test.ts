import { registerQuestionSpeechStop } from 'renderer/application/domain/speech/speechAudioFocus';
// Tests for STT event handler notification emission on failure paths.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  handleSttCommitWindow,
  handleSttStart,
  handleSttStop,
  handleReset,
  handleResetStt,
  handleSttDebugRefineWindow,
  handleSttPreviewWindow,
  handleClearSttTranscript,
} from '../sttEventHandlers';
import type { SttFlowDeps } from '../sttEventHandlers';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { emitSttFlowNotification } from '../sttFlowNotifications';
import { PreloadSttFacade } from 'renderer/facade/preload/sttFacade';

const testSttRoute: SttCapabilityRoute = Object.freeze({
  /** 中文：通知流程测试使用的固定 STT 能力域。 */
  domain: 'stt',
  /** 中文：测试默认使用 Tencent STT。 */
  providerId: 'tencent-asr',
  /** 中文：测试使用 Tencent 一句话服务。 */
  serviceId: 'tencent-sentence',
  /** 中文：Tencent 一句话服务采用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：通知流程测试固定使用设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：测试 Server 路由的计费边界。 */
  source: 'server',
  /** 中文：测试使用句窗提交模式。 */
  mode: 'sentence_window_commit',
  /** 中文：测试使用的 Tencent 识别模型。 */
  model: 'SentenceRecognition',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
  /** 中文：测试不模拟自动降级。 */
  fallbackReason: null,
});

// Mock the notification catalog imports at module level
vi.mock(
  '../../../domain/notification/mappings/shared/notificationMappingCatalog',
  () => ({
    STT_COMMIT_WINDOW_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_commit_window_failed',
      message: '语音提交失败，请重试。',
      ttlMs: 5000,
      dedupeKey: 'product:retryable_network:stt:commit_window_failed',
    },
    STT_STOP_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_stop_failed',
      message: '语音停止失败，请重试。',
      ttlMs: 3000,
      dedupeKey: 'product:retryable_network:stt:stop_failed',
    },
    STT_RESET_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_reset_failed',
      message: '语音重置失败，请重试。',
      ttlMs: 3000,
      dedupeKey: 'product:retryable_network:stt:reset_failed',
    },
    STT_BILLING_INCREMENT_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_billing_increment_failed',
      message: '语音计费记录失败，本次使用可能未被计入。',
      ttlMs: 5000,
      dedupeKey: 'product:retryable_network:stt:billing_increment_failed',
    },
    STT_DEBUG_REFINE_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_debug_refine_failed',
      message: '语音调试优化失败，请重试。',
      ttlMs: 5000,
      dedupeKey: 'product:retryable_network:stt:debug_refine_failed',
    },
    STT_PREVIEW_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_preview_failed',
      message: '语音预览失败，请重试。',
      ttlMs: 3000,
      dedupeKey: 'product:retryable_network:stt:preview_failed',
    },
    STT_CLEAR_WINDOW_FAILED_NOTIFICATION: {
      level: 'warning',
      code: 'retryable',
      reason: 'stt_clear_window_failed',
      message: '语音清除失败，请重试。',
      ttlMs: 3000,
      dedupeKey: 'product:retryable_network:stt:clear_window_failed',
    },
    LOCAL_AUDIO_DEVICE_REQUIRED_NOTIFICATION: {
      level: 'warning',
      code: 'local_audio_device_required',
      reason: 'local_audio_device_required',
      message: '已开启本地音频捕获，请先选择本地麦克风后再启动 STT。',
      ttlMs: null,
      dedupeKey: 'stt:local-audio:device-required',
    },
  })
);

// Mock the error mapper to avoid importing the full dependency chain
vi.mock('../../mapping/InterviewErrorMapper', () => ({
  mapErrorToProductStatus: () => 'retryable_error',
}));

// Mock the billing storage
vi.mock('../../../domain/billing/sttBillingStorage', () => ({
  incrementAttemptOrPending: vi.fn(),
  incrementSuccessOrPending: vi.fn(),
}));

vi.mock('../../../domain/billing/getCurrentSessionId', () => ({
  getCurrentSessionId: () => 'test-session',
}));

// Mock sttFlowNotifications to avoid deep import chain
vi.mock('../sttFlowNotifications', () => ({
  emitSttFlowNotification: vi.fn(),
}));

// Mock sttFlowErrors
vi.mock('../sttFlowErrors', () => ({
  parseSttFlowError: (error: unknown) => ({
    code: 'retryable',
    reason: 'unknown',
    message: String(error),
  }),
}));

// Mock sttErrorHandler
vi.mock('../sttErrorHandler', () => ({
  SttErrorHandler: vi.fn(),
}));

// Mock sttFlowSteps
vi.mock('../sttFlowSteps', () => ({
  resolveSttListenConfig: (config: unknown) => config,
}));

// Mock sttStateMachine
vi.mock('../sttStateMachine', () => ({
  canCommitWindow: () => ({ allowed: true }),
  canDebugRefineWindow: () => ({ allowed: true }),
  canPreviewWindow: () => ({ allowed: true }),
}));

const createMockDeps = (
  overrides?: Partial<SttFlowDeps>
): SttFlowDeps =>
  ({
    sttFacade: {
      startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
      stopListening: vi.fn().mockResolvedValue(undefined),
      commitWindowNow: vi.fn().mockResolvedValue(undefined),
      updateConfig: vi.fn(),
    },
    sttStreamingMode: 'batch',
    /** 中文：流程只接收调用方已经冻结的路由。 */
    getSttRoute: () => testSttRoute,
    getSttAutoCommitConfig: () => ({
      silenceMs: 1000,
      minChars: 5,
    }),
    sttController: {
      startListening: vi.fn().mockReturnValue(true),
      stopListening: vi.fn(),
      reset: vi.fn(),
      clearTranscript: vi.fn(),
      getState: vi.fn().mockReturnValue({
        status: 'idle',
        windowBufferedSec: 5,
      }),
      setCommitInFlight: vi.fn().mockReturnValue(true),
      setCommitFailed: vi.fn(),
      markWindowCommitCompleted: vi.fn().mockReturnValue(true),
    },
    startStreamingSession: vi.fn(),
    stopStreamingSession: vi.fn().mockResolvedValue(undefined),
    cancelStreamingSession: vi.fn().mockResolvedValue(undefined),
    notify: vi.fn(),
    notificationCenter: {
      notify: vi.fn(),
    },
    setProductStatusOverride: vi.fn(),
    setLastAutoTriggeredFinalText: vi.fn(),
    ...overrides,
  }) as unknown as SttFlowDeps;

describe('sttEventHandlers notification emission', () => {
  it('开始任何 STT 采集前同步停止题目朗读', async () => {
    const stop = vi.fn();
    const unregister = registerQuestionSpeechStop(stop);
    const deps = createMockDeps();
    try {
      await handleSttStart(deps);
      expect(stop).toHaveBeenCalledOnce();
      expect(stop.mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(deps.sttFacade.startListeningWithRoute).mock.invocationCallOrder[0]
      );
    } finally { unregister(); }
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('marks starting before waiting for STT startup IO', async () => {
    let resolveStart: (() => void) | undefined;
    const startListening = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveStart = resolve;
        })
    );
    const setOperation = vi.fn().mockReturnValue(true);
    const notify = vi.fn();
    const deps = createMockDeps({
      sttFacade: {
        startListeningWithRoute: startListening,
        stopListening: vi.fn().mockResolvedValue(undefined),
        commitWindowNow: vi.fn().mockResolvedValue(undefined),
        updateConfig: vi.fn(),
      },
      sttController: {
        ...createMockDeps().sttController,
        setOperation,
      },
      notify,
    });

    const startPromise = handleSttStart(deps);

    expect(setOperation).toHaveBeenCalledWith('starting');
    expect(startListening).toHaveBeenCalledTimes(1);
    expect(notify.mock.invocationCallOrder[0]).toBeLessThan(
      startListening.mock.invocationCallOrder[0] ?? Number.MAX_SAFE_INTEGER
    );

    resolveStart?.();
    await startPromise;

    expect(setOperation).toHaveBeenLastCalledWith('idle');
  });

  it('将 Service 路由歧义映射为配置错误，并且不启动 STT', async () => {
    const routeError = Object.assign(
      new Error('STT provider has ambiguous execution shape'),
      {
        /** 中文：模拟选择层暴露的稳定 Service 歧义错误码。 */
        code: 'ambiguous_service',
        /** 中文：模拟发生歧义的 Provider。 */
        providerId: 'test-dual-shape',
      }
    );
    const startListening = vi.fn().mockResolvedValue(undefined);
    const deps = createMockDeps({
      getSttRoute: () => {
        throw routeError;
      },
      sttFacade: {
        startListeningWithRoute: startListening,
        stopListening: vi.fn().mockResolvedValue(undefined),
        commitWindowNow: vi.fn().mockResolvedValue(undefined),
        updateConfig: vi.fn(),
      },
    });

    await expect(handleSttStart(deps)).resolves.toBeUndefined();

    expect(emitSttFlowNotification).toHaveBeenCalledWith(
      deps.notificationCenter,
      routeError,
      deps.logger
    );
    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'provider_not_configured'
    );
    expect(deps.notify).toHaveBeenCalled();
    expect(startListening).not.toHaveBeenCalled();
  });

  it('Provider 启动失败时只交付原始错误，不重新选择或持久化其他 Provider', async () => {
    const startError = Object.assign(new Error('speech permission denied'), {
      code: 'permission_denied',
      reason: 'speech_permission_denied',
    });
    const startListening = vi.fn().mockRejectedValue(startError);
    const getSttRoute = vi.fn(() => testSttRoute);
    const deps = createMockDeps({
      sttFacade: {
        startListeningWithRoute: startListening,
        stopListening: vi.fn().mockResolvedValue(undefined),
        commitWindowNow: vi.fn().mockResolvedValue(undefined),
        updateConfig: vi.fn(),
      },
      getSttRoute,
      getSttProviderId: () => 'macos',
    });

    await handleSttStart(deps);

    expect(startListening).toHaveBeenCalledTimes(1);
    expect(startListening).toHaveBeenCalledWith(
      testSttRoute,
      expect.anything()
    );
    // 中文：失败处理只能消费启动前解析的一份路由，不能再次选路或持久化新 Provider。
    expect(getSttRoute).toHaveBeenCalledTimes(1);
    expect(emitSttFlowNotification).toHaveBeenCalledWith(
      deps.notificationCenter,
      startError,
      deps.logger
    );
  });

  it('启动清理产生 AbortError 时不覆盖 Provider 原始错误', async () => {
    const abortError = Object.assign(new Error('STT start cancelled'), {
      /** 中文：模拟真实 Provider 错误触发清理后，待启动 Promise 收到的取消异常。 */
      name: 'AbortError',
    });
    const startListening = vi.fn().mockRejectedValue(abortError);
    const stopStreamingSession = vi.fn().mockResolvedValue(undefined);
    const deps = createMockDeps({
      sttFacade: {
        startListeningWithRoute: startListening,
        stopListening: vi.fn().mockResolvedValue(undefined),
        commitWindowNow: vi.fn().mockResolvedValue(undefined),
        updateConfig: vi.fn(),
      },
      stopStreamingSession,
    });

    await handleSttStart(deps);

    expect(startListening).toHaveBeenCalledTimes(1);
    expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
    expect(stopStreamingSession).toHaveBeenCalledTimes(1);
    /** 中文：AbortError 只表示清理完成，不应生成新的未知错误通知或产品错误态。 */
    expect(emitSttFlowNotification).not.toHaveBeenCalled();
    expect(deps.setProductStatusOverride).not.toHaveBeenCalledWith(
      'retryable_error'
    );
  });

  it('桥接后的取消结果只结束启动，不生成通知或状态栏错误', async () => {
    const originalWindow = globalThis.window;
    vi.stubGlobal('window', { App: { stt: {
      startListeningWithRoute: async () => JSON.parse('{"status":"cancelled"}'),
    } } });
    try {
      const deps = createMockDeps({ sttFacade: new PreloadSttFacade() });
      await handleSttStart(deps);
      expect(deps.sttController.stopListening).toHaveBeenCalledOnce();
      expect(emitSttFlowNotification).not.toHaveBeenCalled();
      expect(deps.setProductStatusOverride).not.toHaveBeenCalledWith('permission_denied');
      expect(deps.setProductStatusOverride).not.toHaveBeenCalledWith('retryable_error');
      expect(deps.setProductStatusOverride).not.toHaveBeenCalledWith('fatal_error');
    } finally {
      vi.stubGlobal('window', originalWindow);
    }
  });

  it('reports an error and does not start STT when local capture has no selected device', async () => {
    const notify = vi.fn();
    const startListening = vi.fn().mockResolvedValue(undefined);
    const setOperation = vi.fn().mockReturnValue(true);
    const deps = createMockDeps({
      sttFacade: {
        startListeningWithRoute: startListening,
        stopListening: vi.fn().mockResolvedValue(undefined),
        commitWindowNow: vi.fn().mockResolvedValue(undefined),
        updateConfig: vi.fn(),
      },
      sttController: {
        ...createMockDeps().sttController,
        setOperation,
        startListening: vi.fn().mockReturnValue(true),
      },
      notificationCenter: { notify },
      localAudioCapture: {
        start: vi.fn().mockResolvedValue(undefined),
        stop: vi.fn().mockResolvedValue(null),
      },
      getLocalAudioCaptureConfig: () => ({
        enabled: true,
        deviceId: null,
        remoteDeviceId: 'remote-device',
      }),
    });

    await handleSttStart(deps);

    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'local_audio_device_required',
        message: expect.stringContaining('本地麦克风'),
      })
    );
    expect(startListening).not.toHaveBeenCalled();
    expect(deps.startStreamingSession).not.toHaveBeenCalled();
    expect(setOperation).toHaveBeenLastCalledWith('idle');
  });

  it('marks stopping before waiting for audio shutdown IO', async () => {
    let resolveStop: (() => void) | undefined;
    const stopListening = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveStop = resolve;
        })
    );
    const setOperation = vi.fn().mockReturnValue(true);
    const notify = vi.fn();
    const deps = createMockDeps({
      sttFacade: {
        startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
        stopListening,
        commitWindowNow: vi.fn().mockResolvedValue(undefined),
        updateConfig: vi.fn(),
      },
      sttController: {
        ...createMockDeps().sttController,
        setOperation,
      },
      notify,
    });

    const stopPromise = handleSttStop(deps);

    expect(setOperation).toHaveBeenCalledWith('stopping');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(stopListening).toHaveBeenCalledTimes(1);

    resolveStop?.();
    await stopPromise;

    expect(setOperation).toHaveBeenLastCalledWith('idle');
  });

  describe('handleSttCommitWindow', () => {
    it('emits STT_COMMIT_WINDOW_FAILED_NOTIFICATION when commitWindowNow fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        sttController: {
          startListening: vi.fn().mockReturnValue(true),
          stopListening: vi.fn(),
          reset: vi.fn(),
          clearTranscript: vi.fn(),
          getState: vi.fn().mockReturnValue({
            status: 'streaming',
            windowBufferedSec: 5,
          }),
          setCommitInFlight: vi.fn().mockReturnValue(true),
          setCommitFailed: vi.fn(),
          markWindowCommitCompleted: vi.fn(),
        },
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi.fn().mockResolvedValue(undefined),
          commitWindowNow: vi
            .fn()
            .mockRejectedValue(new Error('commit failed')),
          updateConfig: vi.fn(),
        },
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleSttCommitWindow(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_commit_window_failed',
        })
      );
    });
  });

  describe('handleSttStop', () => {
    it('emits STT_STOP_FAILED_NOTIFICATION when stop fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        stopStreamingSession: vi
          .fn()
          .mockRejectedValue(new Error('stop failed')),
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi
            .fn()
            .mockRejectedValue(new Error('stop failed')),
          commitWindowNow: vi.fn().mockResolvedValue(undefined),
          updateConfig: vi.fn(),
        },
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleSttStop(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_stop_failed',
        })
      );
    });
  });

  describe('handleReset', () => {
    it('emits STT_RESET_FAILED_NOTIFICATION when cancel fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        cancelStreamingSession: vi
          .fn()
          .mockRejectedValue(new Error('cancel failed')),
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi.fn().mockResolvedValue(undefined),
          commitWindowNow: vi.fn().mockResolvedValue(undefined),
          updateConfig: vi.fn(),
        },
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleReset(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_reset_failed',
        })
      );
    });
  });

  describe('handleResetStt', () => {
    it('emits STT_RESET_FAILED_NOTIFICATION when stop fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        cancelStreamingSession: vi.fn().mockResolvedValue(undefined),
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi
            .fn()
            .mockRejectedValue(new Error('stop failed')),
          commitWindowNow: vi.fn().mockResolvedValue(undefined),
          updateConfig: vi.fn(),
        },
        sttController: {
          startListening: vi.fn().mockReturnValue(true),
          stopListening: vi.fn(),
          reset: vi.fn(),
          clearTranscript: vi.fn(),
          getState: vi.fn().mockReturnValue({ status: 'recording' }),
          setCommitInFlight: vi.fn().mockReturnValue(true),
          setCommitFailed: vi.fn(),
          markWindowCommitCompleted: vi.fn(),
        },
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleResetStt(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_reset_failed',
        })
      );
    });
  });

  describe('handleSttDebugRefineWindow', () => {
    it('emits STT_DEBUG_REFINE_FAILED_NOTIFICATION when debugRefineWindowNow fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi.fn().mockResolvedValue(undefined),
          commitWindowNow: vi.fn().mockResolvedValue(undefined),
          updateConfig: vi.fn(),
          debugRefineWindowNow: vi
            .fn()
            .mockRejectedValue(new Error('debug failed')),
        },
        sttController: {
          startListening: vi.fn().mockReturnValue(true),
          stopListening: vi.fn(),
          reset: vi.fn(),
          clearTranscript: vi.fn(),
          getState: vi.fn().mockReturnValue({ status: 'streaming' }),
          setCommitInFlight: vi.fn().mockReturnValue(true),
          setCommitFailed: vi.fn(),
          markWindowCommitCompleted: vi.fn(),
        },
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleSttDebugRefineWindow(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_debug_refine_failed',
        })
      );
    });
  });

  describe('handleSttPreviewWindow', () => {
    it('emits STT_PREVIEW_FAILED_NOTIFICATION when previewWindowAudio fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi.fn().mockResolvedValue(undefined),
          commitWindowNow: vi.fn().mockResolvedValue(undefined),
          updateConfig: vi.fn(),
          previewWindowAudio: vi
            .fn()
            .mockRejectedValue(new Error('preview failed')),
        },
        sttController: {
          startListening: vi.fn().mockReturnValue(true),
          stopListening: vi.fn(),
          reset: vi.fn(),
          clearTranscript: vi.fn(),
          getState: vi.fn().mockReturnValue({ status: 'streaming' }),
          setCommitInFlight: vi.fn().mockReturnValue(true),
          setCommitFailed: vi.fn(),
          markWindowCommitCompleted: vi.fn(),
        },
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleSttPreviewWindow(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_preview_failed',
        })
      );
    });
  });

  describe('handleClearSttTranscript', () => {
    it('在浏览器没有 Node process 全局时仍可清空转写', async () => {
      const nodeProcess = globalThis.process;
      vi.stubGlobal('process', undefined);
      try {
        await expect(
          handleClearSttTranscript(createMockDeps())
        ).resolves.toBeUndefined();
      } finally {
        vi.stubGlobal('process', nodeProcess);
      }
    });

    it('emits STT_CLEAR_WINDOW_FAILED_NOTIFICATION when clearWindowNow fails', async () => {
      const mockNotify = vi.fn();
      const deps = createMockDeps({
        sttFacade: {
          startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
          stopListening: vi.fn().mockResolvedValue(undefined),
          commitWindowNow: vi.fn().mockResolvedValue(undefined),
          updateConfig: vi.fn(),
          clearWindowNow: vi
            .fn()
            .mockRejectedValue(new Error('clear failed')),
        },
        sttController: {
          startListening: vi.fn().mockReturnValue(true),
          stopListening: vi.fn(),
          reset: vi.fn(),
          clearTranscript: vi.fn(),
          getState: vi.fn().mockReturnValue({ status: 'idle' }),
          setCommitInFlight: vi.fn().mockReturnValue(true),
          setCommitFailed: vi.fn(),
          markWindowCommitCompleted: vi.fn(),
          setWindowBufferedSec: vi.fn(),
        },
        getSttProviderId: () => 'provider-with-sentence-mode',
        getSttSessionMode: () => 'sentence_window_commit',
        notificationCenter: {
          notify: mockNotify,
        },
      });

      await handleClearSttTranscript(deps);

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_clear_window_failed',
        })
      );
    });
  });
});
