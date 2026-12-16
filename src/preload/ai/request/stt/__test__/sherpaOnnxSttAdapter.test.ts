import { describe, expect, it, vi } from 'vitest';

import { encodeWav } from 'lib/audio/recording/encodeWav';
import type { SttSessionEventContext } from 'shared/stt/types';
import type { SttExecutionRoute } from '../sttExecutionTypes';
import {
  createSherpaOnnxSttSessionProviderAdapter,
  type SherpaOnnxRuntime,
} from '../sherpaOnnxSttAdapter';

const route: SttExecutionRoute = {
  /** 中文：本地模型请求固定属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：本地模型 Provider 身份由设置层冻结。 */
  providerId: 'local-sherpa-onnx',
  /** 中文：首个本地中文流式服务身份。 */
  serviceId: 'streaming-zipformer-zh-int8',
  /** 中文：本地模型使用公共 local_session 执行形态。 */
  executionKind: 'local_session',
  /** 中文：本地模型使用长占用连续识别模式。 */
  mode: 'continuous_stream',
  /** 中文：测试输入来自本机麦克风。 */
  audioSource: 'microphone',
  /** 中文：本地模型不使用 BYOK 或 Server 资源。 */
  source: 'local',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:local-sherpa-onnx:local::streaming-zipformer-zh-int8',
  /** 中文：本次路由没有发生自动降级。 */
  fallbackReason: null,
};

const context: SttSessionEventContext = {
  /** 中文：本地事件沿用公共会话代次。 */
  sessionGeneration: 1,
  /** 中文：本地事件所属的业务作用域。 */
  scopeKey: 'interview-1',
  /** 中文：本地事件所属的会话身份。 */
  sessionId: 'stt-session-1',
};

const createAudio = (samples: Int16Array) => ({
  /** 中文：测试音频使用 WAV PCM16 字节。 */
  audio: encodeWav(samples, { sampleRate: 16_000, channels: 1, bitDepth: 16 }),
  /** 中文：测试音频格式与本地模型采样率一致。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 } as const,
  /** 中文：本地模型沿用公共 STT WAV 输入协议。 */
  mimeType: 'audio/wav' as const,
  /** 中文：测试音频来自设备采集。 */
  source: 'device' as const,
  /** 中文：音频来源属于公共本机麦克风来源。 */
  audioSource: 'microphone' as const,
  /** 中文：音频片段归属当前公共 STT 会话。 */
  sessionId: context.sessionId,
});

const createRuntime = () => {
  const session = {
    /** 中文：测试运行时收到的 PCM16 转 Float32 后音频。 */
    pushPcm: vi.fn().mockResolvedValue([
      { phase: 'partial' as const, text: '你好' },
    ]),
    /** 中文：测试运行时停止时返回最终文本。 */
    finish: vi
      .fn()
      .mockResolvedValue([{ phase: 'final' as const, text: '你好世界' }]),
    /** 中文：测试运行时释放识别器和音频流。 */
    close: vi.fn().mockResolvedValue(undefined),
  };
  const runtime = {
    /** 中文：测试运行时为当前资源创建一个独立本地识别会话。 */
    open: vi.fn().mockResolvedValue(session),
  };
  return { runtime, session };
};

describe('SherpaOnnxSttAdapter', () => {
  it('提交当前问题时获取最终尾音并重开识别流，继续接收新音频', async () => {
    const first = createRuntime();
    const next = createRuntime();
    first.runtime.open.mockResolvedValueOnce(first.session).mockResolvedValueOnce(next.session);
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime: first.runtime });
    await binding.adapter.startListening({ route, context, config: { language: 'zh' } });
    const text = await binding.extensions?.finalizeCurrentSegment?.();
    expect(text).toEqual({ text: '你好世界', boundary: { sessionId: context.sessionId, segmentId: 1 } });
    expect(first.session.finish).toHaveBeenCalledOnce();
    expect(first.session.close).toHaveBeenCalledOnce();
    expect(first.runtime.open).toHaveBeenCalledTimes(2);
    await binding.adapter.sendAudio(createAudio(new Int16Array([1000, -1000])));
    expect(next.session.pushPcm).toHaveBeenCalledOnce();
    await binding.adapter.cancel?.();
  });
  it('下一轮模型流启动失败时保留已确认的尾音供重试', async () => {
    const first = createRuntime();
    const next = createRuntime();
    first.runtime.open.mockResolvedValueOnce(first.session).mockRejectedValueOnce(new Error('暂不可用')).mockResolvedValueOnce(next.session);
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime: first.runtime });
    await binding.adapter.startListening({ route, context });
    await expect(binding.extensions?.finalizeCurrentSegment?.()).rejects.toMatchObject({ code: 'retryable' });
    await expect(binding.extensions?.finalizeCurrentSegment?.()).resolves.toMatchObject({ text: '你好世界' });
    expect(first.session.finish).toHaveBeenCalledOnce();
    await binding.adapter.sendAudio(createAudio(new Int16Array([1000, -1000])));
    expect(next.session.pushPcm).toHaveBeenCalledOnce();
    await binding.adapter.cancel?.();
  });
  it('收尾结果包含本轮先前已定稿的分段，且下一轮不会重复', async () => {
    const first = createRuntime();
    const next = createRuntime();
    const third = createRuntime();
    first.session.pushPcm.mockResolvedValue([{ phase: 'final', text: '第一段' }]);
    first.session.finish.mockResolvedValue([{ phase: 'final', text: '最后一段' }]);
    next.session.finish.mockResolvedValue([{ phase: 'final', text: '下一题' }]);
    first.runtime.open.mockResolvedValueOnce(first.session).mockResolvedValueOnce(next.session).mockResolvedValueOnce(third.session);
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime: first.runtime });
    await binding.adapter.startListening({ route, context });
    await binding.adapter.sendAudio(createAudio(new Int16Array([1000, -1000])));
    await expect(binding.extensions?.finalizeCurrentSegment?.()).resolves.toMatchObject({ text: '第一段\n最后一段', boundary: { sessionId: context.sessionId, segmentId: 2 } });
    await expect(binding.extensions?.finalizeCurrentSegment?.()).resolves.toMatchObject({ text: '下一题', boundary: { sessionId: context.sessionId, segmentId: 3 } });
    await binding.adapter.cancel?.();
  });
  it('同一分段的增量与定稿共享身份，下一轮高于已退休水位', async () => {
    const first = createRuntime();
    const next = createRuntime();
    first.runtime.open.mockResolvedValueOnce(first.session).mockResolvedValueOnce(next.session);
    first.session.pushPcm.mockResolvedValueOnce([{ phase: 'partial', text: '一' }]).mockResolvedValueOnce([{ phase: 'final', text: '一题' }]);
    next.session.pushPcm.mockResolvedValueOnce([{ phase: 'partial', text: '二' }]);
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime: first.runtime });
    const listener = vi.fn();
    binding.adapter.onEvent(listener);
    await binding.adapter.startListening({ route, context });
    await binding.adapter.sendAudio(createAudio(new Int16Array([1, 2])));
    await binding.adapter.sendAudio(createAudio(new Int16Array([1, 2])));
    const result = await binding.extensions?.finalizeCurrentSegment?.();
    await binding.adapter.sendAudio(createAudio(new Int16Array([1, 2])));
    expect(listener.mock.calls[0]?.[0].segmentIdentity).toMatchObject({ segmentId: 1, revision: 1 });
    expect(listener.mock.calls[1]?.[0].segmentIdentity).toMatchObject({ segmentId: 1, revision: 2 });
    expect(listener.mock.calls[2]?.[0].segmentIdentity.segmentId).toBeGreaterThan(result?.boundary.segmentId ?? Infinity);
    await binding.adapter.cancel?.();
  });
  it('准备下一流期间取消会关闭迟到的模型流，不重新启动会话', async () => {
    const first = createRuntime();
    const next = createRuntime();
    let finishOpen: ((value: typeof next.session) => void) | undefined;
    first.runtime.open.mockResolvedValueOnce(first.session).mockImplementationOnce(() => new Promise(resolve => { finishOpen = resolve; }));
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime: first.runtime });
    await binding.adapter.startListening({ route, context });
    const finalizing = binding.extensions?.finalizeCurrentSegment?.();
    await binding.adapter.cancel?.();
    finishOpen?.(next.session);
    await expect(finalizing).rejects.toMatchObject({ reason: 'stt_session_changed' });
    expect(next.session.close).toHaveBeenCalledOnce();
    expect(first.session.finish).not.toHaveBeenCalled();
  });
  it('把公共 WAV 音频转换为 PCM 并交付累计 partial/final 事件', async () => {
    const { runtime, session } = createRuntime();
    const binding = createSherpaOnnxSttSessionProviderAdapter({
      /** 中文：测试注入本地识别运行时。 */
      runtime,
    });
    const listener = vi.fn();
    binding.adapter.onEvent(listener);

    await binding.adapter.startListening({ route, context });
    await binding.adapter.sendAudio(createAudio(Int16Array.from([0, 1000, -1000])));
    await binding.adapter.stop();

    expect(runtime.open).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: context.sessionId })
    );
    expect(session.pushPcm).toHaveBeenCalledWith(
      16_000,
      expect.any(Float32Array)
    );
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'partial',
        text: '你好',
        context,
      })
    );
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'final',
        text: '你好世界',
        context,
      })
    );
    expect(session.close).toHaveBeenCalledTimes(1);
  });

  it('静音运行时不向公共事件链发送虚假文本', async () => {
    const { runtime, session } = createRuntime();
    session.pushPcm.mockResolvedValue([]);
    const binding = createSherpaOnnxSttSessionProviderAdapter({
      /** 中文：测试注入静音不返回文本的运行时。 */
      runtime,
    });
    const listener = vi.fn();
    binding.adapter.onEvent(listener);

    await binding.adapter.startListening({ route, context });
    await binding.adapter.sendAudio(createAudio(new Int16Array(10)));

    expect(listener).not.toHaveBeenCalled();
  });

  it('内部取消直接关闭本地会话，不调用 finish 或产生最终事件', async () => {
    const { runtime, session } = createRuntime();
    const binding = createSherpaOnnxSttSessionProviderAdapter({
      /** 中文：注入可观测的本地识别运行时。 */
      runtime,
    });
    const listener = vi.fn();
    binding.adapter.onEvent(listener);

    await binding.adapter.startListening({ route, context });
    expect(binding.adapter.cancel).toBeTypeOf('function');
    await binding.adapter.cancel?.();

    expect(session.finish).not.toHaveBeenCalled();
    expect(session.close).toHaveBeenCalledOnce();
    expect(listener).not.toHaveBeenCalled();
  });

  it('停止和取消都只释放当前本地会话，不影响另一个会话', async () => {
    const first = createRuntime();
    const second = createRuntime();
    const firstBinding = createSherpaOnnxSttSessionProviderAdapter({
      /** 中文：第一个并发会话的运行时。 */
      runtime: first.runtime,
    });
    const secondBinding = createSherpaOnnxSttSessionProviderAdapter({
      /** 中文：第二个并发会话的运行时。 */
      runtime: second.runtime,
    });

    await firstBinding.adapter.startListening({ route, context });
    await secondBinding.adapter.startListening({
      route,
      context: { ...context, sessionId: 'stt-session-2' },
    });
    await firstBinding.adapter.stop();

    expect(first.session.close).toHaveBeenCalledTimes(1);
    expect(second.session.close).not.toHaveBeenCalled();
  });

  it('把主进程资源错误映射为公共 Provider 不可用错误', async () => {
    const { runtime } = createRuntime();
    runtime.open = vi.fn().mockRejectedValue({
      /** 中文：模拟主进程资源清单缺失错误。 */
      code: 'local_stt_resource_missing',
      /** 中文：模拟供日志使用的资源错误信息。 */
      message: 'manifest missing',
    });
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime });

    await expect(
      binding.adapter.startListening({ route, context })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'local_stt_resource_missing',
    });
  });

  it('把未分类的本地模型启动异常映射为稳定的运行时错误', async () => {
    const { runtime } = createRuntime();
    /** 中文：模拟模型初始化失败但底层没有提供稳定错误码。 */
    runtime.open = vi
      .fn()
      .mockRejectedValue(new Error('model initialization failed'));
    const binding = createSherpaOnnxSttSessionProviderAdapter({ runtime });

    await expect(
      binding.adapter.startListening({ route, context })
    ).rejects.toMatchObject({
      /** 中文：Provider 不可用状态由稳定原因统一描述。 */
      code: 'retryable',
      reason: 'local_stt_runtime_failed',
      /** 中文：底层诊断文案仍保留给日志。 */
      message: 'model initialization failed',
    });
  });
});
