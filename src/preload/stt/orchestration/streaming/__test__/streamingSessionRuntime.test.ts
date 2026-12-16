import { describe, expect, it, vi } from 'vitest';
import type { AudioChunk } from 'shared/audio/types';
import type { SttSessionContext } from 'preload/ai/request/stt/sttExecutionTypes';
import type {
  SttProviderSession,
  SttStreamingProviderAdapter,
} from 'preload/ai/request/stt/sttProviderAdapter';
import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import {
  createSttProviderRegistry,
  type SttServiceDefinition,
} from 'preload/ai/request/stt/sttProviderRegistry';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import { createSttStreamingSessionRuntime } from '../streamingSessionRuntime';

const route = {
  /** 中文：测试长连接使用统一 STT 能力域。 */
  domain: 'stt' as const,
  /** 中文：测试 Provider 的稳定标识。 */
  providerId: 'future-provider',
  /** 中文：测试长连接 Service 的稳定标识。 */
  serviceId: 'future-long-stream',
  /** 中文：测试请求使用云端长连接执行形态。 */
  executionKind: 'streaming' as const,
  /** 中文：测试请求使用连续识别模式。 */
  mode: 'continuous_stream' as const,
  /** 中文：测试请求使用设备音频作为冻结的输入来源。 */
  audioSource: 'audio_device' as const,
  /** 中文：测试请求使用 BYOK 来源，不触发 Server 计费。 */
  source: 'byok' as const,
  /** 中文：测试 Provider 使用的模型标识。 */
  model: 'future-model',
  /** 中文：测试请求的稳定选择身份。 */
  selectionKey: 'stt:future-provider:byok:future-model:future-long-stream',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
};

const createProviderSession = () => {
  let listener:
    | Parameters<SttProviderSession['onEvent']>[0]
    | undefined;
  const session: SttProviderSession = {
    /** 中文：记录公共运行时发送的每个 WAV 音频片段。 */
    sendAudio: vi.fn().mockResolvedValue(undefined),
    /** 中文：正常停止返回统一的 STT 最终结果。 */
    stop: vi.fn().mockResolvedValue({
      value: {
        text: '最终识别结果',
        segments: [],
        createdAt: 1_000,
        source: 'device',
      },
    }),
    /** 中文：取消真正释放底层 Provider 长连接。 */
    cancel: vi.fn().mockResolvedValue(undefined),
    /** 中文：保存 Provider 事件监听器，模拟真实增量回调。 */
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

const createStreamingService = (
  /** 中文：测试 Provider 长连接适配器。 */
  streamingAdapter: SttStreamingProviderAdapter
): SttServiceDefinition => ({
  /** 中文：Service 归属测试 Provider。 */
  providerId: 'future-provider',
  /** 中文：Service 使用长连接稳定标识。 */
  serviceId: 'future-long-stream',
  /** 中文：Service 通过 streaming 适配器执行。 */
  executionKind: 'streaming',
  /** 中文：Service 只允许 BYOK 来源。 */
  supportedSources: ['byok'],
  /** 中文：BYOK 长连接不进入 Server 计费链。 */
  serverBillingKind: null,
  /** 中文：能力元数据和 Service 执行形态保持一致。 */
  capability: {
    ...getSttServiceCapability('openai', 'openai-window'),
    serviceId: 'future-long-stream',
    executionKind: 'streaming',
    supportedSources: ['byok'],
  },
  /** 中文：Service 绑定厂商协议适配器。 */
  streamingAdapter,
});

const createAudioCapture = () => {
  let listener: ((chunk: AudioChunk) => void) | undefined;
  return {
    /** 中文：记录公共运行时注册的音频监听器。 */
    onData: vi.fn((currentListener: (chunk: AudioChunk) => void) => {
      listener = currentListener;
    }),
    /** 中文：移除公共运行时注册的音频监听器。 */
    offData: vi.fn((currentListener: (chunk: AudioChunk) => void) => {
      if (listener === currentListener) {
        listener = undefined;
      }
    }),
    /** 中文：模拟开始采集设备音频。 */
    start: vi.fn().mockResolvedValue(undefined),
    /** 中文：模拟停止设备音频采集。 */
    stop: vi.fn().mockResolvedValue(undefined),
    /** 中文：向当前运行时注入一个音频片段。 */
    emit: (chunk: AudioChunk) => listener?.(chunk),
  };
};

/** 中文：测试公共运行时发送的 WAV 是否包含非零 PCM16 有效采样。 */
const wavHasVoice = (audio: Uint8Array): boolean => {
  const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  for (let offset = 44; offset + 1 < view.byteLength; offset += 2) {
    if (view.getInt16(offset, true) !== 0) {
      return true;
    }
  }
  return false;
};

describe('STT streaming session runtime', () => {
  it('长连接按适配器声明的能力，在音频边界确认最终轮次', async () => {
    const provider = createProviderSession();
    provider.session.finalizeCurrentTurn = vi.fn().mockResolvedValue({ text: '第一题', boundary: { sessionId: 'stt1', segmentId: 1 } });
    const registry = createSttProviderRegistry([{ providerId: 'future-provider', services: [createStreamingService({ providerId: 'future-provider', open: vi.fn().mockResolvedValue(provider.session) })] }]);
    const capture = Object.assign(createAudioCapture(), { flushPendingAudio: vi.fn().mockResolvedValue(undefined) });
    const runtime = createSttStreamingSessionRuntime({
      audioInput: capture, audioConfig: { mode: 'device' },
      request: { requestId: 'r1', scopeKey: 's1', sessionId: 'stt1', mode: 'continuous_stream', route },
      sessionContext: { route, generation: 1, scopeKey: 's1', sessionId: 'stt1' }, dependencies: { registry }, onEvent: vi.fn(),
    });
    await runtime.start();
    expect(runtime.canFinalizeCurrentTurn()).toBe(true);
    expect(await runtime.finalizeCurrentTurn()).toEqual({ text: '第一题', boundary: { sessionId: 'stt1', segmentId: 1 } });
    expect(capture.flushPendingAudio).toHaveBeenCalledOnce();
    expect(provider.session.finalizeCurrentTurn).toHaveBeenCalledOnce();
    await runtime.cancel();
  });
  it('收尾边界先排空旧音频，等待期间新音频继续采集并在边界后发送', async () => {
    const provider = createProviderSession();
    const order: string[] = [];
    let finishBoundary: (() => void) | undefined;
    (provider.session.sendAudio as ReturnType<typeof vi.fn>).mockImplementation(async () => { order.push('audio'); });
    const registry = createSttProviderRegistry([{ providerId: 'future-provider', services: [createStreamingService({ providerId: 'future-provider', open: vi.fn().mockResolvedValue(provider.session) })] }]);
    const capture = Object.assign(createAudioCapture(), { flushPendingAudio: vi.fn().mockResolvedValue(undefined) });
    const runtime = createSttStreamingSessionRuntime({
      audioInput: capture, audioConfig: { mode: 'device' },
      request: { requestId: 'r1', scopeKey: 's1', sessionId: 'stt1', mode: 'continuous_stream', route },
      sessionContext: { route, generation: 1, scopeKey: 's1', sessionId: 'stt1' }, dependencies: { registry }, onEvent: vi.fn(),
    });
    const chunk = { format: { sampleRate: 16000, channels: 1, bitDepth: 16 as const }, data: new Int16Array([1, 2]), timestamp: 1, source: 'device' as const };
    await runtime.start();
    capture.emit(chunk);
    const boundary = runtime.runAtAudioBoundary(async () => {
      order.push('boundary');
      await new Promise<void>(resolve => { finishBoundary = resolve; });
      return 'final';
    });
    await vi.waitFor(() => expect(order).toEqual(['audio', 'boundary']));
    capture.emit({ ...chunk, timestamp: 2 });
    expect(order).toEqual(['audio', 'boundary']);
    finishBoundary?.();
    await expect(boundary).resolves.toBe('final');
    await vi.waitFor(() => expect(order).toEqual(['audio', 'boundary', 'audio']));
    expect(capture.flushPendingAudio).toHaveBeenCalledOnce();
    expect(capture.stop).not.toHaveBeenCalled();
    await runtime.cancel();
  });

  it('不支持尾音确认的输入源不能执行长会话收尾', async () => {
    const provider = createProviderSession();
    const registry = createSttProviderRegistry([{ providerId: 'future-provider', services: [createStreamingService({ providerId: 'future-provider', open: vi.fn().mockResolvedValue(provider.session) })] }]);
    const capture = createAudioCapture();
    const runtime = createSttStreamingSessionRuntime({
      audioInput: capture, audioConfig: { mode: 'device' },
      request: { requestId: 'r1', scopeKey: 's1', sessionId: 'stt1', mode: 'continuous_stream', route },
      sessionContext: { route, generation: 1, scopeKey: 's1', sessionId: 'stt1' }, dependencies: { registry }, onEvent: vi.fn(),
    });
    const finalize = vi.fn().mockResolvedValue('final');
    await runtime.start();
    await expect(runtime.runAtAudioBoundary(finalize)).rejects.toThrow('stt_audio_flush_unsupported');
    expect(finalize).not.toHaveBeenCalled();
    await runtime.cancel();
  });

  it('边界操作失败后不会卡住后续音频发送', async () => {
    const provider = createProviderSession();
    const registry = createSttProviderRegistry([{ providerId: 'future-provider', services: [createStreamingService({ providerId: 'future-provider', open: vi.fn().mockResolvedValue(provider.session) })] }]);
    const capture = Object.assign(createAudioCapture(), { flushPendingAudio: vi.fn().mockResolvedValue(undefined) });
    const runtime = createSttStreamingSessionRuntime({
      audioInput: capture, audioConfig: { mode: 'device' },
      request: { requestId: 'r1', scopeKey: 's1', sessionId: 'stt1', mode: 'continuous_stream', route },
      sessionContext: { route, generation: 1, scopeKey: 's1', sessionId: 'stt1' }, dependencies: { registry }, onEvent: vi.fn(),
    });
    await runtime.start();
    await expect(runtime.runAtAudioBoundary(async () => { throw new Error('open_failed'); })).rejects.toThrow('open_failed');
    capture.emit({ format: { sampleRate: 16000, channels: 1, bitDepth: 16 }, data: new Int16Array([1, 2]), timestamp: 2, source: 'device' });
    await vi.waitFor(() => expect(provider.session.sendAudio).toHaveBeenCalledOnce());
    await runtime.cancel();
  });
  it('公共证据追加失败单独交付错误，不中断 Provider 音频发送', async () => {
    const provider = createProviderSession();
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只负责打开长连接。 */
      providerId: 'future-provider',
      /** 中文：公共运行时负责连接生命周期。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试注册一个支持长连接的 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const evidenceError = new Error('evidence append failed');
    const onAudioEvidenceError = vi.fn();
    const sessionContext: SttSessionContext = {
      /** 中文：错误事件使用当前冻结会话身份。 */
      route,
      /** 中文：测试业务作用域。 */
      scopeKey: 'interview-1',
      /** 中文：测试会话代次。 */
      generation: 3,
      /** 中文：测试会话唯一标识。 */
      sessionId: 'stt-session-3',
    };
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：运行时使用统一音频输入端口。 */
      audioInput: capture,
      /** 中文：测试设备音频配置。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求携带冻结的 Provider Route。 */
      request: {
        requestId: 'stt-request-3',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-3',
        mode: 'continuous_stream',
        route,
      },
      /** 中文：测试 Registry 负责提供长连接 Adapter。 */
      dependencies: { registry },
      /** 中文：测试不关心文本事件。 */
      sessionContext,
      onEvent: vi.fn(),
      /** 中文：模拟公共证据端口追加失败。 */
      onAudioChunk: () => {
        throw evidenceError;
      },
      /** 中文：证据失败必须交付给上层独立处理。 */
      onAudioEvidenceError,
    });

    await runtime.start();
    capture.emit({
      /** 中文：测试音频使用统一 PCM16 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试发送一个最小音频块。 */
      data: new Int16Array([1, 2, 3]),
      /** 中文：测试音频时间戳。 */
      timestamp: 1_001,
      /** 中文：测试设备来源。 */
      source: 'device',
    });

    expect(onAudioEvidenceError).toHaveBeenCalledWith('append', evidenceError);
    await vi.waitFor(() => {
      expect(provider.session.sendAudio).toHaveBeenCalledOnce();
    });
    await runtime.cancel();
  });

  it('把音频采集、Provider 增量和公共会话终态串到同一条执行链', async () => {
    const provider = createProviderSession();
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只负责打开厂商长连接。 */
      providerId: 'future-provider',
      /** 中文：公共运行时通过 Registry 选择该 Service。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const sessionContext: SttSessionContext = {
      /** 中文：事件上下文沿用启动时冻结的路由。 */
      route,
      /** 中文：测试当前业务会话的并发隔离作用域。 */
      scopeKey: 'interview-1',
      /** 中文：测试当前 STT 会话代次。 */
      generation: 3,
      /** 中文：测试当前 STT 会话唯一标识。 */
      sessionId: 'stt-session-3',
    };
    const events: unknown[] = [];
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：公共运行时只依赖音频采集最小端口。 */
      audioInput: capture,
      /** 中文：设备音频的采集参数由调用方在启动边界冻结。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求只携带已经冻结的 Provider Service 路由。 */
      request: {
        requestId: 'stt-request-3',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-3',
        mode: 'continuous_stream',
        route,
      },
      /** 中文：运行时消费 Registry，不读取设置 Store。 */
      dependencies: { registry },
      /** 中文：事件交付给业务统一 STT 事件边界。 */
      sessionContext,
      onEvent: event => events.push(event),
    });

    await runtime.start();
    expect(streamingAdapter.open).toHaveBeenCalledOnce();
    expect(capture.start).toHaveBeenCalledWith({
      mode: 'device',
      /** 中文：公共运行时把冻结 Route 的来源继续传给采集端口。 */
      audioSource: 'audio_device',
    });

    capture.emit({
      /** 中文：测试音频片段使用公共 PCM16 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试只发送一个最小音频片段。 */
      data: new Int16Array([1, 2, 3]),
      /** 中文：测试片段的采集时间。 */
      timestamp: 1_001,
      /** 中文：测试片段来自设备麦克风。 */
      source: 'device',
    });
    await vi.waitFor(() => {
      expect(provider.session.sendAudio).toHaveBeenCalledWith(
        expect.objectContaining({
          mimeType: 'audio/wav',
          source: 'device',
          /** 中文：Provider 输入保留冻结的中性来源。 */
          audioSource: 'audio_device',
        })
      );
    });

    const segmentIdentity: SttTranscriptSegmentIdentity = Object.freeze({
      /** 中文：云端事件属于当前会话的第一个识别分段。 */
      sessionId: sessionContext.sessionId,
      /** 中文：测试 Provider 当前交付第一个分段。 */
      segmentId: 1,
      /** 中文：测试 Provider 当前交付该分段的第一次修订。 */
      revision: 1,
    });
    provider.emit({
      phase: 'partial',
      text: '实时识别',
      /** 中文：云端分段身份必须进入统一 STT 业务事件。 */
      segmentIdentity,
    });
    expect(events).toEqual([
      expect.objectContaining({
        phase: 'partial',
        text: '实时识别',
        context: sessionContext,
        /** 中文：运行时不能丢失公共分段身份。 */
        segmentIdentity,
      }),
    ]);

    const result = await runtime.stop();
    expect(capture.offData).toHaveBeenCalledOnce();
    expect(capture.stop).toHaveBeenCalledOnce();
    expect(provider.session.stop).toHaveBeenCalledOnce();
    expect(result?.value?.text).toBe('最终识别结果');
    expect(events).toContainEqual(
      expect.objectContaining({
        phase: 'final',
        text: '最终识别结果',
        context: sessionContext,
      })
    );
  });

  it('在证据和 Provider 之前把多声道采集统一为 16k 单声道', async () => {
    const provider = createProviderSession();
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只接收公共音频归一化后的输入。 */
      providerId: 'future-provider',
      /** 中文：公共运行时通过 Registry 打开冻结的长连接 Service。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 注册一个公共 streaming Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const evidenceChunks: AudioChunk[] = [];
    const sessionContext: SttSessionContext = {
      /** 中文：归一化测试沿用冻结会话身份。 */
      route,
      /** 中文：测试业务作用域用于并发隔离。 */
      scopeKey: 'interview-normalize',
      /** 中文：测试当前长连接会话代次。 */
      generation: 7,
      /** 中文：测试当前长连接会话唯一标识。 */
      sessionId: 'stt-session-normalize',
    };
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：输入端口模拟真实多声道音频来源。 */
      audioInput: capture,
      /** 中文：采集端声明 32k 双声道，模拟系统音频常见格式。 */
      audioConfig: { mode: 'device', sampleRate: 32_000, channels: 2 },
      /** 中文：请求只携带设置边界冻结的 Route。 */
      request: {
        requestId: 'stt-request-normalize',
        scopeKey: sessionContext.scopeKey,
        sessionId: sessionContext.sessionId,
        mode: 'continuous_stream',
        route,
      },
      /** 中文：公共运行时只消费 Registry，不读取设置状态。 */
      dependencies: { registry },
      /** 中文：归一化后的同一片段同时进入证据和 Provider。 */
      onAudioChunk: chunk => evidenceChunks.push(chunk),
      sessionContext,
      onEvent: vi.fn(),
    });

    await runtime.start();
    const openedRequest = (
      streamingAdapter.open as ReturnType<typeof vi.fn>
    ).mock.calls[0]?.[0];
    expect(openedRequest?.request.audio.format).toEqual({
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
    });

    capture.emit({
      /** 中文：输入片段是交错双声道 PCM16。 */
      format: { sampleRate: 32_000, channels: 2, bitDepth: 16 },
      /** 中文：两声道平均后应得到 [0, 1000, 2000, 3000]。 */
      data: new Int16Array([
        1_000,
        -1_000,
        2_000,
        0,
        3_000,
        1_000,
        4_000,
        2_000,
      ]),
      /** 中文：测试片段时间戳。 */
      timestamp: 1_007,
      /** 中文：测试设备音频来源。 */
      source: 'device',
    });

    await vi.waitFor(() => {
      expect(evidenceChunks).toHaveLength(1);
      expect(provider.session.sendAudio).toHaveBeenCalledOnce();
    });
    expect(evidenceChunks[0]).toMatchObject({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'device',
    });
    expect([...evidenceChunks[0].data]).toEqual([0, 2_000]);
    expect(provider.session.sendAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      })
    );

    await runtime.cancel();
  });

  it('正常停止前排空已经排队的音频片段，避免保存音频只发送首片段', async () => {
    const provider = createProviderSession();
    let firstSendStarted = false;
    let resolveFirstSend: () => void = () => undefined;
    const firstSendGate = new Promise<void>(resolve => {
      resolveFirstSend = resolve;
    });
    provider.session.sendAudio = vi
      .fn()
      .mockImplementationOnce(async () => {
        firstSendStarted = true;
        await firstSendGate;
      })
      .mockResolvedValue(undefined);
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只负责接收公共音频发送队列。 */
      providerId: 'future-provider',
      /** 中文：公共运行时负责打开冻结的长连接 Service。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试保存音频使用的公共 streaming Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const sessionContext: SttSessionContext = {
      /** 中文：排队测试沿用同一个冻结 STT 会话身份。 */
      route,
      /** 中文：测试文件任务的并发隔离作用域。 */
      scopeKey: 'saved-audio-scope',
      /** 中文：测试文件任务的会话代次。 */
      generation: 8,
      /** 中文：测试文件任务的稳定会话 ID。 */
      sessionId: 'saved-audio-session',
    };
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：输入端口连续同步发出两个保存音频片段。 */
      audioInput: capture,
      /** 中文：测试输入使用设备模式和统一采样格式。 */
      audioConfig: { mode: 'device', sampleRate: 16_000, channels: 1 },
      /** 中文：请求只携带已冻结的 Provider 路由。 */
      request: {
        requestId: 'saved-audio-request',
        scopeKey: sessionContext.scopeKey,
        sessionId: sessionContext.sessionId,
        mode: 'continuous_stream',
        route,
      },
      /** 中文：公共运行时通过 Registry 解析 Provider。 */
      dependencies: { registry },
      /** 中文：保存音频任务使用公共会话上下文。 */
      sessionContext,
      onEvent: vi.fn(),
    });

    await runtime.start();
    const chunk: AudioChunk = {
      /** 中文：两个片段均使用 Provider 公共输入格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：第一个片段包含有效 PCM 样本。 */
      data: new Int16Array([1, 2, 3]),
      /** 中文：测试第一个片段时间戳。 */
      timestamp: 2_001,
      /** 中文：测试片段来自设备音频。 */
      source: 'device',
    };
    capture.emit(chunk);
    await vi.waitFor(() => {
      expect(firstSendStarted).toBe(true);
    });
    capture.emit({ ...chunk, timestamp: 2_002 });

    const stopPromise = runtime.stop();
    resolveFirstSend();
    await stopPromise;

    expect(provider.session.sendAudio).toHaveBeenCalledTimes(2);
  });

  it('公共运行时发送静音和有声片段，只有 Provider 返回的有声事件进入业务', async () => {
    const provider = createProviderSession();
    const sentKinds: string[] = [];
    provider.session.sendAudio = vi.fn().mockImplementation(async audio => {
      const bytes = new Uint8Array(audio.audio);
      const kind = wavHasVoice(bytes) ? 'speech' : 'silence';
      sentKinds.push(kind);
      if (kind === 'speech') {
        provider.emit({
          phase: 'partial',
          text: '有声片段',
          /** 中文：模拟服务端只对有声输入返回当前分段 partial。 */
          segmentIdentity: {
            sessionId: 'stt-session-audio-kind',
            segmentId: 1,
            revision: 1,
          },
        });
      }
    });
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试 Provider 只通过公共会话接收已经编码的音频。 */
      providerId: 'future-provider',
      /** 中文：公共运行时通过 Registry 打开冻结 Service。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下注册一个连续识别 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const sessionContext: SttSessionContext = {
      /** 中文：静音和有声片段属于同一公共 STT 会话。 */
      route,
      /** 中文：当前测试业务会话的并发隔离作用域。 */
      scopeKey: 'interview-1',
      /** 中文：本次测试的公共会话代次。 */
      generation: 5,
      /** 中文：公共事件回传使用的稳定会话身份。 */
      sessionId: 'stt-session-audio-kind',
    };
    const events: Array<{ phase: string; text: string }> = [];
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：测试音频采集端口。 */
      audioInput: capture,
      /** 中文：测试使用设备麦克风。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求携带设置层已冻结的长连接 Route。 */
      request: {
        requestId: 'stt-request-audio-kind',
        scopeKey: 'interview-1',
        sessionId: sessionContext.sessionId,
        mode: 'continuous_stream',
        route,
      },
      /** 中文：运行时只消费公共 Registry，不读取设置状态。 */
      dependencies: { registry },
      /** 中文：记录最终交付给业务的统一 STT 事件。 */
      sessionContext,
      onEvent: event => events.push({ phase: event.phase, text: event.text }),
    });

    await runtime.start();
    capture.emit({
      /** 中文：静音输入不应由客户端伪造识别事件。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      data: new Int16Array([0, 0, 0]),
      timestamp: 1_001,
      source: 'device',
    });
    capture.emit({
      /** 中文：有声输入由 Provider 服务端模拟返回 partial。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      data: new Int16Array([0, 2_000, 2_000]),
      timestamp: 1_002,
      source: 'device',
    });

    await vi.waitFor(() => {
      expect(sentKinds).toEqual(['silence', 'speech']);
      expect(events).toContainEqual({ phase: 'partial', text: '有声片段' });
    });
    expect(events).not.toContainEqual({ phase: 'partial', text: '' });
    await runtime.stop();
  });

  it('同一长会话的多个识别分段都能交付 final，不被上一段去重状态吞掉', async () => {
    const provider = createProviderSession();
    provider.session.stop = vi.fn().mockResolvedValue({
      value: {
        /** 中文：停止结果属于第二个识别分段。 */
        text: '第二句',
        segments: [],
        createdAt: 1_001,
        source: 'device',
      },
    });
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只负责打开同一个长连接 Provider 会话。 */
      providerId: 'future-provider',
      /** 中文：公共运行时通过 Registry 打开冻结的 Service。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下注册可连续返回多个分段的 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const sessionContext: SttSessionContext = {
      /** 中文：两个识别分段属于同一个业务 STT 会话。 */
      route,
      /** 中文：当前面试会话作为并发隔离作用域。 */
      scopeKey: 'interview-1',
      /** 中文：本次测试使用固定会话代次。 */
      generation: 4,
      /** 中文：本次长连接会话的稳定身份。 */
      sessionId: 'stt-session-multi-segment',
    };
    const events: Array<{
      /** 中文：公共链路交付的事件阶段。 */
      phase: string;
      /** 中文：公共链路交付的文本。 */
      text: string;
      /** 中文：事件所属的稳定分段编号。 */
      segmentId?: number;
    }> = [];
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：测试公共音频采集端口。 */
      audioInput: capture,
      /** 中文：测试使用设备音频。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求只携带启动时冻结的公共 Route。 */
      request: {
        requestId: 'stt-request-multi-segment',
        scopeKey: 'interview-1',
        sessionId: sessionContext.sessionId,
        mode: 'continuous_stream',
        route,
      },
      /** 中文：公共运行时只消费 Registry 和生命周期依赖。 */
      dependencies: { registry },
      /** 中文：记录跨 Provider、执行层到业务桥的最终事件。 */
      sessionContext,
      onEvent: event =>
        events.push({
          phase: event.phase,
          text: event.text,
          ...(event.segmentIdentity
            ? { segmentId: event.segmentIdentity.segmentId }
            : {}),
        }),
    });

    await runtime.start();
    provider.emit({
      phase: 'final',
      text: '第一句',
      /** 中文：第一句的 final 已经提前由 Provider 事件交付。 */
      segmentIdentity: {
        sessionId: sessionContext.sessionId,
        segmentId: 1,
        revision: 2,
      },
    });
    provider.emit({
      phase: 'partial',
      text: '第二句',
      /** 中文：第二句开始后必须拥有独立的分段身份。 */
      segmentIdentity: {
        sessionId: sessionContext.sessionId,
        segmentId: 2,
        revision: 1,
      },
    });

    await runtime.stop();

    expect(events.filter(event => event.phase === 'final')).toEqual([
      { phase: 'final', text: '第一句', segmentId: 1 },
      { phase: 'final', text: '第二句', segmentId: 2 },
    ]);
  });

  it('Provider 发送失败时交付失败终态并真正释放采集会话', async () => {
    const provider = createProviderSession();
    provider.session.sendAudio = vi
      .fn()
      .mockRejectedValue(new Error('socket closed'));
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器只负责打开云端长连接。 */
      providerId: 'future-provider',
      /** 中文：公共运行时通过 Registry 选择该 Service。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const service: SttServiceDefinition = {
      /** 中文：Service 归属测试 Provider。 */
      providerId: 'future-provider',
      /** 中文：Service 使用稳定长连接标识。 */
      serviceId: 'future-long-stream',
      /** 中文：Service 通过 streaming 适配器执行。 */
      executionKind: 'streaming',
      /** 中文：Service 只允许 BYOK 来源。 */
      supportedSources: ['byok'],
      /** 中文：BYOK 长连接不进入 Server 计费链。 */
      serverBillingKind: null,
      /** 中文：能力元数据和 Service 执行形态保持一致。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
        supportedSources: ['byok'],
      },
      /** 中文：Service 绑定厂商长连接协议适配器。 */
      streamingAdapter,
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 下只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [service],
      },
    ]);
    const capture = createAudioCapture();
    const sessionContext: SttSessionContext = {
      /** 中文：失败事件沿用启动时冻结的路由。 */
      route,
      /** 中文：失败事件必须保持原业务会话作用域。 */
      scopeKey: 'interview-1',
      /** 中文：失败事件必须保持原 STT 会话代次。 */
      generation: 3,
      /** 中文：失败事件必须保持原 STT 会话唯一标识。 */
      sessionId: 'stt-session-3',
    };
    const events: unknown[] = [];
    const onTerminal = vi.fn();
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：运行时绑定测试采集端口。 */
      audioInput: capture,
      /** 中文：测试设备采集配置。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求只携带冻结的 Provider Service 路由。 */
      request: {
        requestId: 'stt-request-3',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-3',
        mode: 'continuous_stream',
        route,
      },
      /** 中文：运行时不读取设置，只使用公共 Registry。 */
      dependencies: { registry },
      /** 中文：记录统一 STT 错误交付。 */
      sessionContext,
      onEvent: event => events.push(event),
      /** 中文：记录失败后上层状态清理通知。 */
      onTerminal,
    });

    await runtime.start();
    capture.emit({
      /** 中文：测试设备音频使用公共 PCM16 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试注入一个触发发送失败的片段。 */
      data: new Int16Array([1, 2]),
      /** 中文：测试片段的采集时间。 */
      timestamp: 1_001,
      /** 中文：测试片段来自设备。 */
      source: 'device',
    });

    await vi.waitFor(() => {
      expect(
        events.some(
          event =>
            typeof event === 'object' &&
            event !== null &&
            (event as { phase?: unknown }).phase === 'failed'
        )
      ).toBe(true);
      expect(provider.session.cancel).toHaveBeenCalledOnce();
      expect(capture.stop).toHaveBeenCalledOnce();
      expect(onTerminal).toHaveBeenCalledWith('failed');
    });
    expect(runtime.isActive()).toBe(false);
  });

  it('公共会话打开失败时也交付失败终态，避免业务只看到启动 Promise 拒绝', async () => {
    const startupError = new Error('socket open failed');
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器模拟 Provider 长连接尚未建立就失败。 */
      providerId: 'future-provider',
      /** 中文：公共会话必须把打开失败转换成统一 STT 错误事件。 */
      open: vi.fn().mockRejectedValue(startupError),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const events: unknown[] = [];
    const onTerminal = vi.fn();
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：启动失败时采集端口不应被错误地保持打开。 */
      audioInput: capture,
      /** 中文：测试设备采集配置。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求携带已冻结的 Provider Service 和会话身份。 */
      request: {
        requestId: 'stt-request-open-failed',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-open-failed',
        mode: 'continuous_stream',
        route,
      },
      /** 中文：运行时只消费 Registry，不读取设置状态。 */
      dependencies: { registry },
      /** 中文：失败事件必须沿用启动时冻结的会话上下文。 */
      sessionContext: {
        route,
        scopeKey: 'interview-1',
        generation: 4,
        sessionId: 'stt-session-open-failed',
      },
      /** 中文：记录公共会话启动失败的业务交付。 */
      onEvent: event => events.push(event),
      /** 中文：记录失败后页面状态应退出生成态。 */
      onTerminal,
    });

    await expect(runtime.start()).rejects.toBe(startupError);
    await vi.waitFor(() => {
      expect(events).toEqual([
        expect.objectContaining({
          phase: 'failed',
          text: '',
          error: {
            code: 'retryable',
            reason: 'stt_session_failed',
          },
        }),
      ]);
      expect(onTerminal).toHaveBeenCalledWith('failed');
    });
    expect(capture.start).not.toHaveBeenCalled();
    expect(runtime.isActive()).toBe(false);
  });

  it('音频采集启动失败时交付稳定的公共采集错误', async () => {
    const provider = createProviderSession();
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器模拟本地或云端 Provider 已经成功打开。 */
      providerId: 'future-provider',
      /** 中文：采集失败发生在 Provider 打开之后，必须归类为采集错误。 */
      open: vi.fn().mockResolvedValue(provider.session),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Registry 提供一个可执行的长连接 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    /** 中文：模拟外置麦克风被其他程序占用的浏览器异常。 */
    const captureError = new DOMException(
      'The microphone is already in use.',
      'NotReadableError'
    );
    capture.start.mockRejectedValue(captureError);
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：公共运行时只依赖音频采集最小端口。 */
      audioInput: capture,
      /** 中文：测试使用外置麦克风设备。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求携带启动时冻结的 Provider Route。 */
      request: {
        requestId: 'stt-request-capture-failed',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-capture-failed',
        mode: 'continuous_stream',
        route,
      },
      /** 中文：运行时只消费公共 Registry，不读取设置状态。 */
      dependencies: { registry },
      /** 中文：错误事件上下文沿用当前冻结的 STT 会话。 */
      sessionContext: {
        route,
        scopeKey: 'interview-1',
        generation: 7,
        sessionId: 'stt-session-capture-failed',
      },
      /** 中文：本测试验证启动 Promise 的稳定错误结构。 */
      onEvent: vi.fn(),
    });

    await expect(runtime.start()).rejects.toMatchObject({
      code: 'retryable',
      reason: 'capture_not_readable',
    });
    expect(provider.session.cancel).toHaveBeenCalledOnce();
    expect(capture.stop).toHaveBeenCalledOnce();
    expect(runtime.isActive()).toBe(false);
  });

  it('公共会话超时时交付 timeout 终态，而不是让业务永久停留在启动中', async () => {
    let resolveOpen: ((session: SttProviderSession) => void) | undefined;
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试适配器模拟 Provider 打开请求一直没有返回。 */
      providerId: 'future-provider',
      /** 中文：超时由公共会话生命周期负责，不由 Provider 自行计时。 */
      open: vi.fn(
        () =>
          new Promise<SttProviderSession>(resolve => {
            resolveOpen = resolve;
          })
      ),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const events: unknown[] = [];
    const onTerminal = vi.fn();
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：公共超时发生前不应启动音频采集。 */
      audioInput: capture,
      /** 中文：测试设备采集配置。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求设置短超时，验证公共 timeout 终态。 */
      request: {
        requestId: 'stt-request-timeout',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-timeout',
        mode: 'continuous_stream',
        route,
        timeoutMs: 10,
      },
      /** 中文：运行时只消费 Registry，不读取设置状态。 */
      dependencies: { registry },
      /** 中文：超时事件必须回到原会话而不是其他任务。 */
      sessionContext: {
        route,
        scopeKey: 'interview-1',
        generation: 5,
        sessionId: 'stt-session-timeout',
      },
      /** 中文：记录公共超时交付。 */
      onEvent: event => events.push(event),
      /** 中文：记录超时后页面状态清理。 */
      onTerminal,
    });

    await expect(runtime.start()).rejects.toMatchObject({
      name: 'AbortError',
    });
    await vi.waitFor(() => {
      expect(events).toEqual([
        expect.objectContaining({
          phase: 'timeout',
          text: '',
          error: {
            code: 'timeout',
            reason: 'stt_timeout',
          },
        }),
      ]);
      expect(onTerminal).toHaveBeenCalledWith('timeout');
    });
    expect(capture.start).not.toHaveBeenCalled();
    expect(runtime.isActive()).toBe(false);
    // 中文：消费测试中的迟到 Provider 打开结果，验证超时后仍不会重新激活会话。
    resolveOpen?.({
      sendAudio: vi.fn(),
      stop: vi.fn().mockResolvedValue({ value: { text: '' } }),
      cancel: vi.fn().mockResolvedValue(undefined),
      onEvent: vi.fn(() => () => undefined),
    });
  });

  it('公共会话 ready 期间取消后，迟到的 open 不能重新启动音频输入', async () => {
    let resolveOpen: ((session: SttProviderSession) => void) | undefined;
    const provider = createProviderSession();
    const streamingAdapter: SttStreamingProviderAdapter = {
      /** 中文：测试 Provider 模拟授权完成前一直等待的长连接。 */
      providerId: 'future-provider',
      /** 中文：取消发生后才释放 open，验证迟到结果不能重新激活输入源。 */
      open: vi.fn(
        () =>
          new Promise<SttProviderSession>(resolve => {
            resolveOpen = resolve;
          })
      ),
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个长连接 Service。 */
        providerId: 'future-provider',
        services: [createStreamingService(streamingAdapter)],
      },
    ]);
    const capture = createAudioCapture();
    const runtime = createSttStreamingSessionRuntime({
      /** 中文：取消前后都不应启动这个统一音频输入端口。 */
      audioInput: capture,
      /** 中文：测试使用设备音频配置。 */
      audioConfig: { mode: 'device' },
      /** 中文：请求携带已经冻结的 Provider Service 和会话身份。 */
      request: {
        requestId: 'stt-request-cancel-before-ready',
        scopeKey: 'interview-1',
        sessionId: 'stt-session-cancel-before-ready',
        mode: 'continuous_stream',
        route,
      },
      /** 中文：运行时只依赖公共 Registry，不读取设置状态。 */
      dependencies: { registry },
      /** 中文：取消后的迟到事件不能改变当前会话身份。 */
      sessionContext: {
        route,
        scopeKey: 'interview-1',
        generation: 6,
        sessionId: 'stt-session-cancel-before-ready',
      },
      /** 中文：本测试不需要展示 Provider 事件。 */
      onEvent: () => undefined,
    });

    const startPromise = runtime.start();
    await vi.waitFor(() => {
      expect(streamingAdapter.open).toHaveBeenCalledOnce();
    });
    await runtime.cancel();
    resolveOpen?.(provider.session);

    await expect(startPromise).rejects.toMatchObject({ name: 'AbortError' });
    expect(capture.start).not.toHaveBeenCalled();
    expect(provider.session.cancel).toHaveBeenCalledOnce();
    expect(runtime.isActive()).toBe(false);
  });
});
