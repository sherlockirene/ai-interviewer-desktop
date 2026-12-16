import { describe, expect, it, vi } from 'vitest';
import type { SttAudioInput } from 'shared/stt/types';
import { runSentenceCommitTranscription } from '../sentenceCommitExecution';

vi.mock('../sttDebugAudioDump', () => ({
  dumpSentenceCommitAudio: vi.fn().mockResolvedValue(undefined),
}));

const input: SttAudioInput = {
  /** 中文：句窗测试使用的最小 WAV 音频。 */
  audio: new Uint8Array([1, 2, 3]),
  /** 中文：测试音频采用单声道 16kHz PCM 格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：公共 STT 执行边界只接收 WAV 输入。 */
  mimeType: 'audio/wav',
  /** 中文：测试输入模拟系统音频。 */
  source: 'system',
};

const createDeps = (error: unknown) => {
  const release = vi.fn();
  const publishEvent = vi.fn(() => true);
  const executeTranscription = vi.fn().mockRejectedValue(error);
  const requestContext = {
    /** 中文：句窗请求的稳定标识。 */
    requestId: 'sentence-request-1',
    /** 中文：请求所属的隔离作用域。 */
    scopeKey: 'stt-scope-1',
    /** 中文：当前 STT 会话代次。 */
    sessionGeneration: 1,
    /** 中文：当前 STT 会话唯一标识。 */
    sessionId: 'stt-session-1',
    /** 中文：测试取消信号。 */
    signal: new AbortController().signal,
    isCurrent: () => true,
    release,
  };

  return {
    deps: {
      getProviderId: () => 'openai',
      getMaxAudioBytes: () => undefined,
      buffer: {
        getLastCommitVadStats: () => null,
      },
      executeTranscription,
      publishEvent,
      isAbortError: () => true,
      mapProviderError: () => ({ code: 'retryable' as const }),
      nextCommitRequestId: () => 1,
      acquireRequestContext: () => requestContext,
    },
    executeTranscription,
    publishEvent,
    release,
  };
};

describe('runSentenceCommitTranscription', () => {
  it.each([
    {
      /** 中文：用户主动取消句窗请求时交付取消终态。 */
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
    const test = createDeps(error);

    await runSentenceCommitTranscription(test.deps as never, {
      preferredInput: input,
    });

    expect(test.executeTranscription).toHaveBeenCalledOnce();
    expect(test.publishEvent).toHaveBeenCalledWith({
      phase,
      text: '',
    });
    expect(test.release).toHaveBeenCalledOnce();
  });
});
