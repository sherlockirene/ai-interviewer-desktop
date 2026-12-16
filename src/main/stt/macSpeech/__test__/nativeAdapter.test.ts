// macOS Speech 原生适配器的会话代际与幂等行为测试。
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import type { SttAudioInput } from 'shared/stt/types';
import type { SttSessionEventContext } from 'shared/stt/types';
import { MacSpeechNativeAdapter } from '../nativeAdapter';
import type {
  MacSpeechNativeHandlers,
} from '../nativeTypes';

const grantedStatus = {
  microphone: 'authorized' as const,
  speech: 'authorized' as const,
  micGranted: true,
  speechGranted: true,
};
const originalDiagnostic = process.env.MACOS_STT_DIAGNOSTIC;

const sessionContext: SttSessionEventContext = Object.freeze({
  /** 中文：原生事件所属的 Renderer 会话代次。 */
  sessionGeneration: 1,
  /** 中文：原生事件所属的并发隔离作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：原生事件所属的跨进程会话身份。 */
  sessionId: 'stt-session-1',
});

/** 中文：测试原生适配器只接受公共 STT Source 推送的外部音频模式。 */
const externalAudioConfig = Object.freeze({
  /** 中文：固定为公共音频管道输入，禁止 Adapter 创建采集设备。 */
  inputMode: 'external_audio' as const,
});

const createBinding = () => {
  let latestHandlers: MacSpeechNativeHandlers | null = null;
  const binding = {
    getAuthorizationStatus: vi.fn().mockResolvedValue(grantedStatus),
    requestAuthorization: vi.fn().mockResolvedValue(grantedStatus),
    listInputDevices: vi.fn().mockResolvedValue([]),
    start: vi.fn(async (_config, handlers) => {
      latestHandlers = handlers;
    }),
  /** 中文：测试统一音频片段进入原生 Speech 的输入端口。 */
  sendAudio: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn(),
  rotateTranscriptSegmentAtSend: vi.fn().mockReturnValue(null),
  /** 中文：测试 macOS 原生完整文件识别协议。 */
  transcribeFile: vi.fn().mockResolvedValue({
    requestId: 'file-request-1',
    text: '文件结果',
  }),
  /** 中文：测试文件识别按稳定请求 ID取消。 */
  cancelFileTranscription: vi.fn(),
  stop: vi.fn().mockResolvedValue(undefined),
  cancel: vi.fn().mockResolvedValue(undefined),
  shutdown: vi.fn().mockResolvedValue(undefined),
  };
  return {
    binding,
    getLatestHandlers: () => {
      if (!latestHandlers) {
        throw new Error('native handlers were not registered');
      }
      return latestHandlers;
    },
  };
};

const createHandlers = () => ({
  logger: createMockLogger(),
  onPartial: vi.fn(),
  onFinal: vi.fn(),
  onError: vi.fn(),
});

describe('MacSpeechNativeAdapter', () => {
  afterEach(() => {
    process.env.MACOS_STT_DIAGNOSTIC = originalDiagnostic;
  });

  it('forwards native partial, final, and structured error events', async () => {
    process.env.MACOS_STT_DIAGNOSTIC = '1';
    const native = createBinding();
    const handlers = createHandlers();
    const adapter = new MacSpeechNativeAdapter(native.binding, handlers);

    await adapter.start(
      { ...externalAudioConfig, language: 'zh-CN' },
      sessionContext
    );
    const callbacks = native.getLatestHandlers();
    const partial = {
      sessionId: 'session-1',
      segmentId: 1,
      revision: 1,
      kind: 'partial' as const,
      text: '部分',
    };
    const final = {
      sessionId: 'session-1',
      segmentId: 1,
      revision: 2,
      kind: 'final' as const,
      text: '完成',
    };
    callbacks.onPartial(partial);
    callbacks.onFinal(final);
    callbacks.onError({
      code: 'retryable',
      reason: 'speech_runtime_error',
      message: 'failed',
    });

    expect(handlers.onPartial).toHaveBeenCalledWith({
      /** 中文：原生 Speech 的分段事件内容。 */
      event: partial,
      /** 中文：公共 STT 会话身份。 */
      context: sessionContext,
    });
    expect(handlers.onFinal).toHaveBeenCalledWith({
      /** 中文：原生 Speech 的分段事件内容。 */
      event: final,
      /** 中文：公共 STT 会话身份。 */
      context: sessionContext,
    });
    expect(handlers.logger.debug).toHaveBeenCalledWith(
      '[stt:macos:diag] native-emitted',
      expect.objectContaining({
        sessionId: 'session-1',
        segmentId: 1,
        revision: 2,
        kind: 'final',
        sourceLength: 2,
      })
    );
    expect(handlers.onError).toHaveBeenCalledWith({
      /** 中文：原生 Speech 归一化后的错误。 */
      error: {
        code: 'retryable',
        reason: 'speech_runtime_error',
        message: 'failed',
      },
      /** 中文：错误所属的公共 STT 会话身份。 */
      context: sessionContext,
    });
  });

  it('把统一音频片段转发给原生 Speech，而不在 Adapter 内重新采集', async () => {
    const native = createBinding();
    const adapter = new MacSpeechNativeAdapter(
      native.binding,
      createHandlers()
    );
    const audio: SttAudioInput = {
      /** 中文：测试 Provider 收到的统一 WAV 音频片段。 */
      audio: Uint8Array.from([1, 2, 3]),
      /** 中文：测试音频的公共 PCM 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：统一 STT Provider 输入使用 WAV 容器。 */
      mimeType: 'audio/wav',
      /** 中文：测试音频来自公共设备来源。 */
      source: 'device',
    };

    await adapter.start(externalAudioConfig, sessionContext);
    await (
      adapter as unknown as {
        /** 中文：待验证的统一音频发送端口。 */
        sendAudio: (input: SttAudioInput) => Promise<void>;
      }
    ).sendAudio(audio);

    expect(native.binding.sendAudio).toHaveBeenCalledWith(audio);
  });

  it('drops callbacks from a stopped generation', async () => {
    const native = createBinding();
    const handlers = createHandlers();
    const adapter = new MacSpeechNativeAdapter(native.binding, handlers);

    await adapter.start(
      { ...externalAudioConfig, autoCommitSilenceMs: 1200 },
      sessionContext
    );
    const staleCallbacks = native.getLatestHandlers();
    await adapter.stop();
    staleCallbacks.onFinal({
      sessionId: 'session-1',
      segmentId: 1,
      revision: 3,
      kind: 'final',
      text: 'late',
    });

    expect(handlers.onFinal).not.toHaveBeenCalled();
  });

  it('返回原生停止阶段补交的最终事件', async () => {
    const native = createBinding();
    const adapter = new MacSpeechNativeAdapter(
      native.binding,
      createHandlers()
    );
    const finalEvent = {
      /** 中文：原生停止阶段补交的最终分段事件。 */
      sessionId: 'session-1',
      segmentId: 1,
      revision: 3,
      kind: 'final' as const,
      text: '文件最终文本',
    };
    vi.mocked(native.binding.stop).mockResolvedValueOnce(finalEvent);

    await adapter.start(externalAudioConfig, sessionContext);

    await expect(adapter.stop()).resolves.toEqual(finalEvent);
  });

  it('keeps start, stop, and shutdown idempotent', async () => {
    const native = createBinding();
    const adapter = new MacSpeechNativeAdapter(
      native.binding,
      createHandlers()
    );

    await adapter.start(externalAudioConfig, sessionContext);
    await adapter.start(externalAudioConfig, sessionContext);
    await adapter.stop();
    await adapter.stop();
    await adapter.shutdown();
    await adapter.shutdown();

    expect(native.binding.start).toHaveBeenCalledTimes(1);
    expect(native.binding.stop).toHaveBeenCalledTimes(1);
    expect(native.binding.shutdown).toHaveBeenCalledTimes(1);
  });

  it('启动尚未完成时停止，也会在原生启动完成后真正停止且不放行事件', async () => {
    const native = createBinding();
    let startHandlers: MacSpeechNativeHandlers | null = null;
    let resolveStart: (() => void) | undefined;
    vi.mocked(native.binding.start).mockImplementationOnce(
      async (_config, handlers) => {
        // 中文：模拟原生 Speech binding 尚未返回的启动窗口。
        startHandlers = handlers;
        await new Promise<void>(resolve => {
          resolveStart = resolve;
        });
        // 中文：启动完成前必须已经注册回调，供竞态测试验证迟到事件。
      }
    );
    const handlers = createHandlers();
    const adapter = new MacSpeechNativeAdapter(native.binding, handlers);

    const starting = adapter.start(externalAudioConfig, sessionContext);
    await vi.waitFor(() => {
      expect(native.binding.start).toHaveBeenCalledOnce();
    });
    const stopping = adapter.stop();
    resolveStart?.();

    await starting;
    await stopping;

    expect(native.binding.cancel).toHaveBeenCalledOnce();
    expect(adapter.isRunning()).toBe(false);
    const lateHandlers = startHandlers as unknown as MacSpeechNativeHandlers;
    lateHandlers.onFinal({
      sessionId: 'late',
      segmentId: 1,
      revision: 1,
      kind: 'final',
      text: '迟到文本',
    });
    expect(handlers.onFinal).not.toHaveBeenCalled();
  });

  it('启动尚未完成时并发停止只调用一次原生 cancel', async () => {
    const native = createBinding();
    let resolveStart: (() => void) | undefined;
    vi.mocked(native.binding.start).mockImplementationOnce(
      async (_config, _handlers) => {
        // 中文：模拟底层启动尚未返回时，用户连续触发两次停止。
        await new Promise<void>(resolve => {
          resolveStart = resolve;
        });
      }
    );
    const adapter = new MacSpeechNativeAdapter(
      native.binding,
      createHandlers()
    );

    // 中文：启动 Promise 与两个并发停止 Promise 共同构成一次竞态场景。
    const starting = adapter.start(externalAudioConfig, sessionContext);
    await vi.waitFor(() => {
      expect(native.binding.start).toHaveBeenCalledOnce();
    });
    const firstStopping = adapter.stop();
    const secondStopping = adapter.stop();

    expect(native.binding.cancel).toHaveBeenCalledOnce();
    resolveStart?.();
    await Promise.all([starting, firstStopping, secondStopping]);
  });

  it('reads the native transcript boundary without stopping recognition', async () => {
    const native = createBinding();
    const boundary = {
      /** 中文：原生 Speech 会话的稳定身份。 */
      sessionId: 'stt-session-1',
      /** 中文：当前原生已创建的最高识别分段编号。 */
      segmentId: 3,
    };
    vi.mocked(native.binding.rotateTranscriptSegmentAtSend!).mockReturnValue(boundary);
    const adapter = new MacSpeechNativeAdapter(
      native.binding,
      createHandlers()
    );
    await adapter.start(externalAudioConfig, sessionContext);

    expect(adapter.rotateTranscriptSegmentAtSend()).toEqual(boundary);
    expect(native.binding.rotateTranscriptSegmentAtSend).toHaveBeenCalledTimes(1);
    expect(native.binding.stop).not.toHaveBeenCalled();
  });

  it('forwards only mutable silence configuration while running', async () => {
    const native = createBinding();
    const adapter = new MacSpeechNativeAdapter(
      native.binding,
      createHandlers()
    );

    await adapter.start(externalAudioConfig, sessionContext);
    adapter.updateConfig({ autoCommitSilenceMs: 900 });

    expect(native.binding.updateConfig).toHaveBeenCalledWith({
      autoCommitSilenceMs: 900,
    });
  });
});
