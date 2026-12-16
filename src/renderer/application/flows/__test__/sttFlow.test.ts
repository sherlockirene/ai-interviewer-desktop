// Tests for STT flow orchestration paths.
import { describe, expect, it, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import {
  handleClearSttTranscript,
  handleSttCommitWindow,
  handleSttDebugRefineWindow,
  handleSttPreviewWindow,
  handleReset,
  handleResetStt,
  handleSttError,
  finalizeLocalAudioSegmentForSend,
  finalizeReplayAudioSegmentsForSend,
  handleSttStart,
  handleSttStop,
} from '../stt/sttFlow';
import type { LocalAudioCaptureFlowConfig } from '../stt/sttEventHandlers';

const testSttRoute: SttCapabilityRoute = Object.freeze({
  /** 中文：测试 STT 启动使用的固定能力域。 */
  domain: 'stt',
  /** 中文：默认测试使用 Tencent STT。 */
  providerId: 'tencent-asr',
  /** 中文：测试使用 Tencent 一句话服务。 */
  serviceId: 'tencent-sentence',
  /** 中文：Tencent 一句话服务采用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：实时流程测试固定使用设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：测试 Server 路由经过公共计费链。 */
  source: 'server',
  /** 中文：测试使用句窗提交模式。 */
  mode: 'sentence_window_commit',
  /** 中文：测试使用的 Tencent 识别模型。 */
  model: 'SentenceRecognition',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
  /** 中文：测试没有设置同步降级。 */
  fallbackReason: null,
});

const createDeps = () => {
  const sttFacade = {
    startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
    stopListening: vi.fn().mockResolvedValue(undefined),
    finalizeRemoteAudioSegment: vi.fn().mockResolvedValue(null),
    clearWindowNow: vi.fn().mockResolvedValue(undefined),
    commitWindowNow: vi.fn().mockResolvedValue(undefined),
    debugRefineWindowNow: vi.fn().mockResolvedValue(undefined),
    previewWindowAudio: vi.fn().mockResolvedValue(undefined),
    updateConfig: vi.fn().mockResolvedValue(undefined),
  };
  const sttController = {
    startListening: vi.fn().mockReturnValue(true),
    stopListening: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn(),
    clearTranscript: vi.fn(),
    setWindowBufferedSec: vi.fn().mockReturnValue(true),
    setCommitInFlight: vi.fn().mockReturnValue(true),
    setCommitFailed: vi.fn().mockReturnValue(true),
    getState: vi.fn().mockReturnValue({ status: 'idle' }),
  };
  return {
    sttFacade,
    /** 中文：流程测试把设置层已经冻结的 STT route 注入启动边界。 */
    getSttRoute: vi.fn(() => testSttRoute as SttCapabilityRoute | null),
    sttStreamingMode: 'streaming_only' as const,
    getSttAutoCommitConfig: () => ({ silenceMs: 900, minChars: 6 }),
    sttController,
    startStreamingSession: vi.fn(),
    stopStreamingSession: vi.fn().mockResolvedValue(undefined),
    cancelStreamingSession: vi.fn().mockResolvedValue(undefined),
    notify: vi.fn(),
    logger: {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
    notificationCenter: {
      notify: vi.fn(),
    },
    /** 中文：日志测试使用当前冻结路由对应的 Provider 标识。 */
    getSttProviderId: () => 'tencent-asr',
    getSttSessionMode: () => 'sentence_window_commit',
    localAudioCapture: {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(null),
      isCapturing: vi.fn().mockReturnValue(true),
    },
    getLocalAudioCaptureConfig: (): LocalAudioCaptureFlowConfig => ({
      enabled: false,
      deviceId: null,
      remoteDeviceId: 'remote-device',
    }),
    setProductStatusOverride: vi.fn(),
    setLastAutoTriggeredFinalText: vi.fn(),
    onLocalAudioSegmentFinalized: vi.fn().mockResolvedValue(undefined),
    onRemoteAudioSegmentFinalized: vi.fn().mockResolvedValue(undefined),
  };
};

describe('sttFlow', () => {
  it('starts listening and streaming on start', async () => {
    const deps = createDeps();

    await handleSttStart(deps);

    expect(deps.sttController.startListening).toHaveBeenCalledTimes(1);
    expect(deps.startStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
    expect(deps.notify).toHaveBeenCalledTimes(3);
  });

  it('notifies the user when no executable STT route is available', async () => {
    const deps = createDeps();
    deps.getSttRoute.mockReturnValue(null);

    await handleSttStart(deps);

    expect(deps.notificationCenter.notify).toHaveBeenCalledTimes(1);
    expect(deps.notificationCenter.notify).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'provider_not_configured' })
    );
    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'provider_not_configured'
    );
    expect(deps.sttFacade.startListeningWithRoute).not.toHaveBeenCalled();
  });

  it('starts with a provider-independent live execution preference', async () => {
    const deps = createDeps();

    await handleSttStart(deps);

    expect(deps.getSttRoute).toHaveBeenCalledWith({
      /** 中文：实时业务优先云端长连接、本地会话，最后兼容现有单次窗口。 */
      executionKinds: ['streaming', 'local_session', 'unary'],
    });
  });

  it('does not perform renderer-side authorization before delegating to the public STT API', async () => {
    const detectAuthorization = vi.fn();
    const deps = {
      ...createDeps(),
      detectAuthorization,
    };

    await handleSttStart(deps);

    expect(deps.detectAuthorization).not.toHaveBeenCalled();
    expect(deps.sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
  });

  it('starts local audio capture when enabled with a distinct device', async () => {
    const deps = createDeps();
    deps.getLocalAudioCaptureConfig = () => ({
      enabled: true,
      deviceId: 'local-device',
      remoteDeviceId: 'remote-device',
    });

    await handleSttStart(deps);

    expect(deps.localAudioCapture.start).toHaveBeenCalledWith({
      mode: 'device',
      deviceId: 'local-device',
    });
    expect(deps.sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
  });

  it('does not start local audio capture when it conflicts with remote device', async () => {
    const deps = createDeps();
    deps.getLocalAudioCaptureConfig = () => ({
      enabled: true,
      deviceId: 'remote-device',
      remoteDeviceId: 'remote-device',
    });

    await handleSttStart(deps);

    expect(deps.localAudioCapture.start).not.toHaveBeenCalled();
    expect(deps.sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
  });

  it('默认输入别名冲突时保持对方 STT 并告知己方未录音', async () => {
    const deps = createDeps();
    const notify = vi.fn();
    deps.getLocalAudioCaptureConfig = () => ({ enabled: true, deviceId: 'mic', remoteDeviceId: 'default', checkConflict: async () => 'same' });
    await handleSttStart({ ...deps, notificationCenter: { notify } });
    expect(deps.sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
    expect(deps.localAudioCapture.start).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ code: 'local_audio_device_conflict' }));
  });

  it('设备身份检查等待时，对方识别先开始，己方等待结果', async () => {
    const deps = createDeps();
    let finish!: (value: 'different') => void;
    const identity = new Promise<'different'>(resolve => { finish = resolve; });
    deps.getLocalAudioCaptureConfig = () => ({ enabled: true, deviceId: 'mic', remoteDeviceId: 'default', checkConflict: () => identity });
    const start = handleSttStart(deps);
    expect(deps.sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
    expect(deps.localAudioCapture.start).not.toHaveBeenCalled();
    finish('different');
    await start;
    expect(deps.localAudioCapture.start).toHaveBeenCalledTimes(1);
  });

  it('handles start errors by setting status and stopping streaming', async () => {
    const deps = createDeps();
    deps.sttFacade.startListeningWithRoute.mockRejectedValueOnce({
      code: 'permission_denied',
    });

    await handleSttStart(deps);

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'permission_denied'
    );
    expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.logger.warn).toHaveBeenCalledWith(
      'stt.start.failed',
      expect.objectContaining({
        providerId: 'tencent-asr',
        sttMode: 'sentence_window_commit',
        code: 'permission_denied',
      })
    );
    expect(deps.notificationCenter.notify).toHaveBeenCalledTimes(1);
    expect(deps.stopStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.notify).toHaveBeenCalledTimes(3);
  });

  it('stops streaming even when idle', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'idle' });

    await handleSttStop(deps);

    expect(deps.stopStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.clearWindowNow).not.toHaveBeenCalled();
  });

  it('stops local audio capture on STT stop', async () => {
    const deps = createDeps();

    await handleSttStop(deps);

    expect(deps.localAudioCapture.stop).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
  });

  it('publishes finalized local audio segment on STT stop', async () => {
    const deps = createDeps();
    const segment = {
      segmentId: 'local-audio-1',
      durationSec: 2,
      effectiveSpeechSec: 2,
      storageRef: '/tmp/local-audio.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    };
    deps.localAudioCapture.stop.mockResolvedValueOnce(segment);

    await handleSttStop(deps);

    expect(deps.onLocalAudioSegmentFinalized).toHaveBeenCalledWith(segment);
  });

  it('finalizes local audio for send without stopping remote STT', async () => {
    const deps = createDeps();
    const segment = {
      segmentId: 'local-audio-1',
      durationSec: 2,
      effectiveSpeechSec: 2,
      storageRef: '/recordings/local-audio-1.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    };
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    deps.getLocalAudioCaptureConfig = () => ({
      enabled: true,
      deviceId: 'local-device',
      remoteDeviceId: 'remote-device',
    });
    deps.localAudioCapture.stop.mockResolvedValueOnce(segment);

    const result = await finalizeLocalAudioSegmentForSend(deps);

    expect(result).toEqual(segment);
    expect(deps.localAudioCapture.stop).toHaveBeenCalledTimes(1);
    expect(deps.localAudioCapture.start).toHaveBeenCalledWith({
      mode: 'device',
      deviceId: 'local-device',
    });
    expect(deps.stopStreamingSession).not.toHaveBeenCalled();
    expect(deps.sttFacade.stopListening).not.toHaveBeenCalled();
  });

  it('finalizes local and remote replay audio at send boundary without stopping STT', async () => {
    const deps = createDeps();
    const localSegment = {
      segmentId: 'local-audio-1',
      durationSec: 2,
      effectiveSpeechSec: 2,
      storageRef: '/recordings/local-audio-1.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    };
    const remoteSegment = {
      audioParty: 'remote' as const,
      segmentId: 'remote-audio-1',
      durationSec: 2,
      effectiveSpeechSec: 2,
      storageRef: '/recordings/remote-audio-1.wav',
      capturedAt: 1_001,
      captureConfig: { mode: 'device', deviceId: 'remote-device' },
    };
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    deps.localAudioCapture.stop.mockResolvedValueOnce(localSegment);
    deps.sttFacade.finalizeRemoteAudioSegment.mockResolvedValueOnce(
      remoteSegment
    );

    const result = await finalizeReplayAudioSegmentsForSend(deps);

    expect(result).toEqual({ local: localSegment, remote: remoteSegment });
    expect(deps.sttFacade.finalizeRemoteAudioSegment).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.stopListening).not.toHaveBeenCalled();
    expect(deps.stopStreamingSession).not.toHaveBeenCalled();
  });

  it('publishes both finalized audio tails on STT stop', async () => {
    const deps = createDeps();
    const localSegment = {
      segmentId: 'local-audio-1',
      durationSec: 1,
      effectiveSpeechSec: 1,
      storageRef: '/recordings/local-audio-1.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device' },
    };
    const remoteSegment = {
      audioParty: 'remote' as const,
      segmentId: 'remote-audio-1',
      durationSec: 1,
      effectiveSpeechSec: 1,
      storageRef: '/recordings/remote-audio-1.wav',
      capturedAt: 1_001,
      captureConfig: { mode: 'device' },
    };
    deps.localAudioCapture.stop.mockResolvedValueOnce(localSegment);
    deps.sttFacade.stopListening.mockResolvedValueOnce(remoteSegment);

    await handleSttStop(deps);

    expect(deps.onLocalAudioSegmentFinalized).toHaveBeenCalledWith(
      localSegment
    );
    expect(deps.onRemoteAudioSegmentFinalized).toHaveBeenCalledWith(
      remoteSegment
    );
  });

  it('persists the remote STT stop tail when local tail persistence fails', async () => {
    const deps = createDeps();
    const localSegment = {
      segmentId: 'local-audio-failed',
      durationSec: 1,
      effectiveSpeechSec: 1,
      storageRef: '/recordings/local-audio-failed.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device' },
    };
    const remoteSegment = {
      audioParty: 'remote' as const,
      segmentId: 'remote-audio-kept',
      durationSec: 1,
      effectiveSpeechSec: 1,
      storageRef: '/recordings/remote-audio-kept.wav',
      capturedAt: 1_001,
      captureConfig: { mode: 'device' },
    };
    deps.localAudioCapture.stop.mockResolvedValueOnce(localSegment);
    deps.sttFacade.stopListening.mockResolvedValueOnce(remoteSegment);
    deps.onLocalAudioSegmentFinalized.mockRejectedValueOnce(
      new Error('local persistence failed')
    );

    await handleSttStop(deps);

    expect(deps.onRemoteAudioSegmentFinalized).toHaveBeenCalledWith(
      remoteSegment
    );
  });

  it('does not stop local audio on send when local capture is inactive', async () => {
    const deps = createDeps();
    deps.localAudioCapture.isCapturing = vi.fn().mockReturnValue(false);

    const result = await finalizeLocalAudioSegmentForSend(deps);

    expect(result).toBeNull();
    expect(deps.localAudioCapture.stop).not.toHaveBeenCalled();
    expect(deps.localAudioCapture.start).not.toHaveBeenCalled();
  });

  it('attempts to close every audio stream when one stop path fails', async () => {
    const deps = createDeps();
    deps.stopStreamingSession.mockRejectedValueOnce(new Error('stream failed'));
    deps.sttFacade.stopListening.mockRejectedValueOnce(new Error('stt failed'));
    deps.localAudioCapture.stop.mockRejectedValueOnce(new Error('local failed'));

    await handleSttStop(deps);

    expect(deps.stopStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.localAudioCapture.stop).toHaveBeenCalledTimes(1);
    expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
  });

  it('hard-stops preload capture when idle state still has buffered window', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({
      status: 'idle',
      windowBufferedSec: 12,
    });

    await handleSttStop(deps);

    expect(deps.stopStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.clearWindowNow).not.toHaveBeenCalled();
    expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
  });

  it('handles stop errors by mapping to retryable status', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    deps.sttFacade.stopListening.mockRejectedValueOnce({
      code: 'retryable',
    });

    await handleSttStop(deps);

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.setLastAutoTriggeredFinalText).toHaveBeenCalledWith(null);
    expect(deps.notify).toHaveBeenCalledTimes(2);
  });

  it('does not clear sentence window separately on stop', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });

    await handleSttStop(deps);

    expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.clearWindowNow).not.toHaveBeenCalled();
  });

  it('resets and clears auto-trigger state on reset', async () => {
    const deps = createDeps();

    await handleReset(deps);

    expect(deps.cancelStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.sttController.reset).toHaveBeenCalledTimes(1);
    expect(deps.setLastAutoTriggeredFinalText).toHaveBeenCalledWith(null);
    expect(deps.notify).toHaveBeenCalledTimes(1);
  });

  it('resets even when stop fails', async () => {
    const deps = createDeps();
    deps.sttFacade.stopListening.mockRejectedValueOnce({
      code: 'retryable',
    });

    await handleReset(deps);

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(deps.sttController.reset).toHaveBeenCalledTimes(1);
  });

  it('resets STT with error mapping when stop fails', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    deps.sttFacade.stopListening.mockRejectedValueOnce({
      code: 'retryable',
    });

    await handleResetStt(deps);

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(deps.sttController.reset).toHaveBeenCalledTimes(1);
  });

  it('maps stt errors to product status', async () => {
    const deps = createDeps();

    await handleSttError(deps, { code: 'fatal' });

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith('fatal_error');
    expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.cancelStreamingSession).toHaveBeenCalledTimes(1);
    expect(deps.setLastAutoTriggeredFinalText).toHaveBeenCalledWith(null);
    expect(deps.notify).toHaveBeenCalledTimes(2);
  });

  it('运行时 STT 错误通知使用活动冻结路由而非重新选择来源', async () => {
    const deps = createDeps();

    await handleSttError(deps, {
      code: 'retryable',
      reason: 'tencent_realtime_provider_4002',
    });

    expect(deps.getSttRoute).toHaveBeenCalledTimes(1);
    expect(deps.notificationCenter.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        action: expect.objectContaining({ id: 'contact_support' }),
        capabilityContext: {
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-sentence',
          source: 'server',
          normalizedReason: 'tencent_realtime_provider_4002',
        },
      })
    );
  });

  it('keeps listening on empty_audio errors and only clears commit loading', async () => {
    const deps = createDeps();

    await handleSttError(deps, { code: 'retryable', reason: 'empty_audio' });

    expect(deps.sttController.setCommitInFlight).toHaveBeenCalledWith(false);
    expect(deps.sttController.stopListening).not.toHaveBeenCalled();
    expect(deps.cancelStreamingSession).not.toHaveBeenCalled();
    expect(deps.setProductStatusOverride).not.toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(deps.notify).toHaveBeenCalledTimes(1);
  });

  it('clears transcript without stopping listening', async () => {
    const deps = createDeps();

    await handleClearSttTranscript(deps);

    expect(deps.sttController.clearTranscript).toHaveBeenCalledTimes(1);
    expect(deps.sttController.setWindowBufferedSec).toHaveBeenCalledWith(0);
    expect(deps.setLastAutoTriggeredFinalText).toHaveBeenCalledWith(null);
    expect(deps.notify).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.clearWindowNow).toHaveBeenCalledTimes(1);
  });

  it('clears active STT window without restarting listening session', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });

    await handleClearSttTranscript(deps);

    expect(deps.sttFacade.clearWindowNow).toHaveBeenCalledTimes(1);
    expect(deps.cancelStreamingSession).not.toHaveBeenCalled();
    expect(deps.sttFacade.stopListening).not.toHaveBeenCalled();
    expect(deps.startStreamingSession).not.toHaveBeenCalled();
    expect(deps.sttFacade.startListeningWithRoute).not.toHaveBeenCalled();
  });

  it('clears backend sentence window when idle state still reports buffered audio', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({
      status: 'idle',
      windowBufferedSec: 9,
    });

    await handleClearSttTranscript(deps);

    expect(deps.sttController.clearTranscript).toHaveBeenCalledTimes(1);
    expect(deps.sttController.setWindowBufferedSec).toHaveBeenCalledWith(0);
    expect(deps.sttFacade.clearWindowNow).toHaveBeenCalledTimes(1);
  });

  it('commits sentence window only when listening', async () => {
    const deps = createDeps();

    await handleSttCommitWindow(deps);
    expect(deps.sttFacade.commitWindowNow).not.toHaveBeenCalled();
    expect(deps.sttFacade.clearWindowNow).not.toHaveBeenCalled();

    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    await handleSttCommitWindow(deps);
    expect(deps.sttFacade.commitWindowNow).toHaveBeenCalledTimes(1);
    expect(deps.sttFacade.clearWindowNow).not.toHaveBeenCalled();
  });

  it('skips sentence commit when one commit is already in flight', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({
      status: 'listening',
      commitInFlight: true,
    });

    await handleSttCommitWindow(deps);

    expect(deps.sttFacade.commitWindowNow).not.toHaveBeenCalled();
  });

  it('maps commit window errors to product status', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    deps.sttFacade.commitWindowNow.mockRejectedValueOnce({
      code: 'retryable',
    });

    await handleSttCommitWindow(deps);

    expect(deps.sttController.setCommitFailed).toHaveBeenCalledWith(true);
    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(deps.notify).toHaveBeenCalledTimes(2);
  });

  it('转写未交付结果时保持失败状态，不记成功或清空窗口', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening', windowBufferedSec: 4 });
    deps.sttFacade.commitWindowNow.mockResolvedValueOnce(undefined);
    const markWindowCommitCompleted = vi.fn();
    const onCommitCaptured = vi.fn();
    await handleSttCommitWindow({ ...deps, sttController: { ...deps.sttController, markWindowCommitCompleted }, onCommitCaptured });
    expect(deps.sttController.setCommitFailed).toHaveBeenCalledWith(true);
    expect(markWindowCommitCompleted).not.toHaveBeenCalled();
    expect(onCommitCaptured).not.toHaveBeenCalled();
  });

  it('sets provider_not_configured when commit API is unavailable', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    // Simulate an older facade implementation without commit support.
    (
      deps.sttFacade as { commitWindowNow?: () => Promise<void> }
    ).commitWindowNow = undefined;

    await handleSttCommitWindow(deps);

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'provider_not_configured'
    );
    expect(deps.notify).toHaveBeenCalledTimes(1);
  });

  it('previews sentence window only when listening', async () => {
    const deps = createDeps();

    await handleSttPreviewWindow(deps);
    expect(deps.sttFacade.previewWindowAudio).not.toHaveBeenCalled();

    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    await handleSttPreviewWindow(deps, {
      mode: 'play',
      startSeconds: 3,
    });
    expect(deps.sttFacade.previewWindowAudio).toHaveBeenCalledWith({
      mode: 'play',
      startSeconds: 3,
    });
  });

  it('debug-refines sentence window only when listening', async () => {
    const deps = createDeps();

    await handleSttDebugRefineWindow(deps);
    expect(deps.sttFacade.debugRefineWindowNow).not.toHaveBeenCalled();

    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    await handleSttDebugRefineWindow(deps);
    expect(deps.sttFacade.debugRefineWindowNow).toHaveBeenCalledTimes(1);
  });

  it('maps preview errors to product status', async () => {
    const deps = createDeps();
    deps.sttController.getState.mockReturnValue({ status: 'listening' });
    deps.sttFacade.previewWindowAudio.mockRejectedValueOnce({
      code: 'retryable',
    });

    await handleSttPreviewWindow(deps);

    expect(deps.setProductStatusOverride).toHaveBeenCalledWith(
      'retryable_error'
    );
    expect(deps.notify).toHaveBeenCalledTimes(1);
  });
});
