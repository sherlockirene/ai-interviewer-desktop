import { describe, expect, it, vi } from 'vitest';
import type { SttAudioInput } from 'shared/stt/types';
import { runStreamingTranscription } from '../streamingExecution';

const input: SttAudioInput = {
  /** 中文：用于验证事件发布链路的最小 WAV 输入。 */
  audio: new Uint8Array([1, 2, 3]),
  /** 中文：测试音频的标准 PCM 格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：STT 公共执行边界只接收 WAV。 */
  mimeType: 'audio/wav',
  /** 中文：测试输入模拟系统音频。 */
  source: 'system',
};

describe('runStreamingTranscription', () => {
  it('将云端成功结果交给统一会话事件发布端口', async () => {
    const publishEvent = vi.fn(() => true);
    const executeTranscription = vi.fn().mockResolvedValue({
      /** 中文：Provider 已归一化的识别文本。 */
      text: '统一事件文本',
    });

    await runStreamingTranscription(
      {
        getProviderId: () => 'openai',
        executeTranscription,
        getSnapshot: () => input,
        publishEvent,
        isAbortError: () => false,
        mapProviderError: () => ({ code: 'retryable' }),
        acquireRequestContext: () => ({
          /** 中文：测试请求稳定标识。 */
          requestId: 'stt-request-1',
          /** 中文：测试会话并发隔离作用域。 */
          scopeKey: 'stt-scope-1',
          /** 中文：测试 Renderer 会话代次。 */
          sessionGeneration: 1,
          /** 中文：测试跨进程会话唯一标识。 */
          sessionId: 'stt-session-1',
          /** 中文：测试请求取消信号。 */
          signal: new AbortController().signal,
          isCurrent: () => true,
          release: vi.fn(),
        }),
      },
      { segmentKind: 'partial' }
    );

    expect(executeTranscription).toHaveBeenCalledOnce();
    expect(executeTranscription).toHaveBeenCalledWith(
      input,
      {
        /** 中文：请求编号由调度器生成，供 Debug 与 Provider 关联。 */
        requestId: 'stt-request-1',
        /** 中文：公共执行链识别当前是连续流式音频。 */
        mode: 'continuous_stream',
        /** 中文：本次执行只描述音频操作阶段，不携带会话身份。 */
        operation: 'partial',
      },
      expect.anything()
    );
    expect(publishEvent).toHaveBeenCalledWith({
      phase: 'partial',
      text: '统一事件文本',
    });
  });

  it.each([
    {
      /** 中文：用户主动取消当前片段时交付取消终态。 */
      name: '取消',
      error: new DOMException('cancelled', 'AbortError'),
      phase: 'cancelled' as const,
    },
    {
      /** 中文：公共执行预算耗尽时交付超时终态。 */
      name: '超时',
      error: Object.assign(
        new DOMException('timed out', 'AbortError'),
        { __aiTimeout: true }
      ),
      phase: 'timeout' as const,
    },
    {
      /** 中文：Provider 专用收口已经映射成应用超时时也必须交付超时终态。 */
      name: 'Provider映射超时',
      error: { code: 'timeout', reason: 'stt_timeout' },
      phase: 'timeout' as const,
    },
  ])('$name时把终态交给统一会话事件发布端口', async ({ error, phase }) => {
    const publishEvent = vi.fn(() => true);
    const requestContext = {
      /** 中文：测试请求稳定标识。 */
      requestId: 'stt-request-terminal',
      /** 中文：测试请求取消信号。 */
      signal: new AbortController().signal,
      isCurrent: () => true,
      release: vi.fn(),
    };

    await runStreamingTranscription(
      {
        getProviderId: () => 'openai',
        executeTranscription: vi.fn().mockRejectedValue(error),
        getSnapshot: () => input,
        publishEvent,
        isAbortError: () => true,
        mapProviderError: () => ({ code: 'retryable' }),
        acquireRequestContext: () => requestContext,
      },
      { segmentKind: 'partial' }
    );

    expect(publishEvent).toHaveBeenCalledWith({ phase, text: '' });
  });
});
