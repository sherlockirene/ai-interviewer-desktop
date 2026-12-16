// Unit tests for facade adapters forwarding behavior.
import { describe, expect, it, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttFileTranscriptionRequest } from 'shared/stt/fileTranscription';

import {
  AiServiceFacadeAdapter,
  type AiServiceFacade,
  SttServiceFacadeAdapter,
} from '../domain/InterviewFacade';

describe('InterviewFacade adapters', () => {
  it('把实时问题收尾交给公共 STT 端口，缺少能力时明确失败', async () => {
    const finalized = { text: '最终尾音', boundary: { sessionId: 'test', segmentId: 1 } };
    const finalizeCurrentTurn = vi.fn().mockResolvedValue(finalized);
    const port = { startListeningWithRoute: vi.fn(), stopListening: vi.fn(), updateConfig: vi.fn(), finalizeCurrentTurn };
    const facade = new SttServiceFacadeAdapter(port);
    await expect(facade.finalizeCurrentTurn()).resolves.toEqual(finalized);
    expect(finalizeCurrentTurn).toHaveBeenCalledOnce();
    const unsupported = new SttServiceFacadeAdapter({ startListeningWithRoute: vi.fn(), stopListening: vi.fn(), updateConfig: vi.fn() });
    await expect(unsupported.finalizeCurrentTurn()).rejects.toMatchObject({ reason: 'stt_turn_finalization_unsupported' });
  });
  const testRoute: SttCapabilityRoute = Object.freeze({
    /** 中文：测试路由属于 STT 能力域。 */
    domain: 'stt',
    /** 中文：适配器测试使用本机 Provider。 */
    providerId: 'macos',
    /** 中文：适配器测试使用 macOS 原生 STT 服务。 */
    serviceId: 'macos-native',
    /** 中文：macOS 服务采用本地会话执行形态。 */
    executionKind: 'local_session',
    /** 中文：实时 Facade 测试固定使用设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：本机识别不经过云端计费。 */
    source: 'local',
    /** 中文：适配器测试使用连续音频调度模式。 */
    mode: 'continuous_stream',
    /** 中文：本机识别没有远端模型。 */
    model: null,
    /** 中文：测试路由的稳定选择身份。 */
    selectionKey: 'stt:macos:local:',
    /** 中文：测试不模拟设置同步降级。 */
    fallbackReason: null,
  });

  it('does not accept legacy generateAnswer field on AiServiceFacade', () => {
    const port: AiServiceFacade = {
      // @ts-expect-error legacy field should not be part of AiServiceFacade
      generateAnswer: vi.fn(),
    };
    expect(port).toBeDefined();
  });

  it('forwards STT start/stop calls', async () => {
    const remoteSegment = {
      audioParty: 'remote' as const,
      segmentId: 'remote-1',
      durationSec: 1,
      effectiveSpeechSec: 0.8,
      storageRef: '/recordings/remote-1.wav',
      capturedAt: 100,
      captureConfig: { mode: 'device' },
    };
    const port = {
      startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
      stopListening: vi.fn().mockResolvedValue(remoteSegment),
      finalizeRemoteAudioSegment: vi.fn().mockResolvedValue(remoteSegment),
      debugRefineWindowNow: vi.fn().mockResolvedValue(undefined),
      updateConfig: vi.fn().mockResolvedValue(undefined),
    };
    const facade = new SttServiceFacadeAdapter(port);

    await facade.startListeningWithRoute(testRoute);
    await expect(facade.stopListening()).resolves.toBe(remoteSegment);
    await expect(facade.finalizeRemoteAudioSegment()).resolves.toBe(
      remoteSegment
    );
    await facade.debugRefineWindowNow();
    await facade.updateConfig({ autoCommitSilenceMs: 1200 });

    expect(port.startListeningWithRoute).toHaveBeenCalledWith(
      testRoute,
      undefined
    );
    expect(port.stopListening).toHaveBeenCalledTimes(1);
    expect(port.finalizeRemoteAudioSegment).toHaveBeenCalledTimes(1);
    expect(port.debugRefineWindowNow).toHaveBeenCalledTimes(1);
    expect(port.updateConfig).toHaveBeenCalledWith({
      autoCommitSilenceMs: 1200,
    });
  });

  it('forwards transcript boundary capture without changing the STT session', async () => {
    const boundary = {
      /** 中文：原生 Speech 会话的稳定身份。 */
      sessionId: 'stt-session-1',
      /** 中文：发送边界时原生已创建的最高分段编号。 */
      segmentId: 2,
    };
    const port = {
      startListeningWithRoute: vi.fn(),
      stopListening: vi.fn(),
      updateConfig: vi.fn(),
      rotateTranscriptSegmentAtSend: vi.fn().mockResolvedValue(boundary),
    };
    const facade = new SttServiceFacadeAdapter(port);

    await expect(facade.rotateTranscriptSegmentAtSend()).resolves.toBe(boundary);
    expect(port.rotateTranscriptSegmentAtSend).toHaveBeenCalledTimes(1);
    expect(port.stopListening).not.toHaveBeenCalled();
  });

  it('forwards a cancellable bound-audio transcription session', async () => {
    const result = Promise.resolve({
      requestId: 'file-request-1',
      text: '候选人回答',
    });
    const cancel = vi.fn();
    const port = {
      startListeningWithRoute: vi.fn(),
      stopListening: vi.fn(),
      updateConfig: vi.fn(),
      transcribeBoundAudio: vi.fn(() => ({ result, cancel })),
    };
    const facade = new SttServiceFacadeAdapter(port);
    const request: SttFileTranscriptionRequest = {
      requestId: 'file-request-1',
      storageRef: '/tmp/answer.wav',
      route: {
        domain: 'stt' as const,
        providerId: 'macos' as const,
        /** 中文：文件请求使用 macOS 原生 STT 服务。 */
        serviceId: 'macos-native',
        /** 中文：macOS 保存音频采用本地会话执行形态。 */
        executionKind: 'local_session',
        /** 中文：文件请求的音频来源固定为保存录音。 */
        audioSource: 'recording',
        source: 'local' as const,
        /** 中文：文件请求沿用连续音频调度模式。 */
        mode: 'continuous_stream',
        model: null,
        selectionKey: 'stt:macos:local:',
        fallbackReason: null,
      },
    };

    const session = facade.transcribeBoundAudio(request);
    session.cancel();

    expect(port.transcribeBoundAudio).toHaveBeenCalledWith(request);
    expect(cancel).toHaveBeenCalledTimes(1);
    await expect(session.result).resolves.toEqual({
      requestId: 'file-request-1',
      text: '候选人回答',
    });
  });

  it('forwards AI task-stream and cancel calls', async () => {
    const streamSession = {
      cancelMode: 'hard' as const,
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    const onStreamEvent = vi.fn();
    const port = {
      executeAiTask: vi.fn().mockResolvedValue({ rawText: '{"ok":true}' }),
      streamAiTask: vi.fn().mockReturnValue(streamSession),
      cancelAiTask: vi.fn(),
    };
    const facade = new AiServiceFacadeAdapter(port);

    await facade.executeAiTask('Explain rate limiting.');
    const session = facade.streamAiTask(
      'Explain rate limiting.',
      onStreamEvent
    );
    facade.cancelAiTask();
    session.cancel();
    session.unsubscribe();

    expect(port.executeAiTask).toHaveBeenCalledWith(
      'Explain rate limiting.'
    );
    expect(port.streamAiTask).toHaveBeenCalledWith(
      'Explain rate limiting.',
      onStreamEvent
    );
    expect(session.cancelMode).toBe('hard');
    expect(port.cancelAiTask).toHaveBeenCalledTimes(1);
    expect(streamSession.cancel).toHaveBeenCalledTimes(1);
    expect(streamSession.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('throws provider_not_configured when stream method is missing', () => {
    const port = {
      cancelAiTask: vi.fn(),
    };
    const facade = new AiServiceFacadeAdapter(port);
    const onEvent = vi.fn();

    expect(() =>
      facade.streamAiTask('fallback prompt', onEvent)
    ).toThrowError();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('throws provider_not_configured when stream generation method is missing', () => {
    const port = {
      cancelAiTask: vi.fn(),
    };
    const facade = new AiServiceFacadeAdapter(port);
    const onEvent = vi.fn();

    expect(() =>
      facade.streamAiTask('error prompt', onEvent)
    ).toThrowError();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('rejects provider_not_configured when executeAiTask is missing', async () => {
    const port = {};
    const facade = new AiServiceFacadeAdapter(port);

    await expect(
      facade.executeAiTask('missing-result')
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });
});
