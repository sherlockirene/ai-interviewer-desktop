import { describe, expect, it, vi } from 'vitest';
import type { SttDeliveryEvent } from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import { createSttSessionEventDelivery } from '../sttSessionEventDelivery';

const context = Object.freeze({
  /** 中文：事件所属的 STT 会话代次。 */
  generation: 3,
  /** 中文：事件所属的业务并发隔离作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：事件所属的跨进程 STT 会话身份。 */
  sessionId: 'stt-session-3',
  /** 中文：事件所属会话冻结的最小测试路由。 */
  route: Object.freeze({
    domain: 'stt' as const,
    providerId: 'openai',
    /** 中文：测试事件使用 OpenAI 当前窗口服务。 */
    serviceId: 'openai-window',
    /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
    executionKind: 'unary',
    /** 中文：测试事件来自已经冻结的设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：测试事件使用连续音频调度模式。 */
    mode: 'continuous_stream',
    source: 'byok' as const,
    model: 'whisper-1',
    selectionKey: 'stt:openai:byok:whisper-1',
    fallbackReason: null,
  }),
});

const createEvent = (
  /** 中文：要验证映射行为的统一 STT 事件阶段。 */
  phase: SttDeliveryEvent['phase'],
  /** 中文：该阶段携带的识别文本或空文本。 */
  text = '',
  /** 中文：失败场景携带的结构化错误，可为空以验证默认映射。 */
  error?: SttDeliveryEvent['error'],
  /** 中文：可选的分段身份，用于验证事件桥不丢失业务边界。 */
  segmentIdentity?: SttTranscriptSegmentIdentity
): SttDeliveryEvent => ({
  context,
  phase,
  text,
  ...(error ? { error } : {}),
  ...(segmentIdentity ? { segmentIdentity } : {}),
});

describe('createSttSessionEventDelivery', () => {
  it('把成功和非终态错误交给同一组 Preload 事件处理器', () => {
    const handlers = {
      emitPartial: vi.fn(),
      emitFinal: vi.fn(),
      emitError: vi.fn(),
    };
    const deliver = createSttSessionEventDelivery(handlers);
    const segmentIdentity: SttTranscriptSegmentIdentity = Object.freeze({
      /** 中文：分段身份属于当前 STT 会话。 */
      sessionId: 'stt-session-3',
      /** 中文：测试第一个识别分段。 */
      segmentId: 1,
      /** 中文：测试第一个分段的第一次修订。 */
      revision: 1,
    });

    deliver(createEvent('partial', '增量文本', undefined, segmentIdentity));
    deliver(createEvent('final', '最终文本', undefined, segmentIdentity));
    deliver(
      createEvent('error', '', {
        /** 中文：句窗策略错误的公共错误码。 */
        code: 'retryable',
        /** 中文：句窗输入为空时的稳定错误原因。 */
        reason: 'empty_audio',
      })
    );

    expect(handlers.emitPartial).toHaveBeenCalledWith(
      '增量文本',
      expect.objectContaining({
        sessionGeneration: 3,
        scopeKey: 'interview-session-1',
        sessionId: 'stt-session-3',
      }),
      undefined,
      segmentIdentity
    );
    expect(handlers.emitFinal).toHaveBeenCalledWith(
      '最终文本',
      expect.objectContaining({
        sessionGeneration: 3,
        scopeKey: 'interview-session-1',
        sessionId: 'stt-session-3',
      }),
      undefined,
      segmentIdentity
    );
    expect(handlers.emitError).toHaveBeenCalledWith(
      { code: 'retryable', reason: 'empty_audio' },
      expect.objectContaining({
        sessionGeneration: 3,
        scopeKey: 'interview-session-1',
        sessionId: 'stt-session-3',
      }),
      undefined
    );
  });

  it('为取消和超时补齐公共错误原因', () => {
    const handlers = {
      emitPartial: vi.fn(),
      emitFinal: vi.fn(),
      emitError: vi.fn(),
    };
    const deliver = createSttSessionEventDelivery(handlers);

    deliver(createEvent('cancelled'));
    deliver(createEvent('timeout'));

    expect(handlers.emitError).toHaveBeenNthCalledWith(
      1,
      { code: 'retryable', reason: 'cancelled' },
      expect.any(Object),
      undefined
    );
    expect(handlers.emitError).toHaveBeenNthCalledWith(
      2,
      { code: 'timeout', reason: 'stt_timeout' },
      expect.any(Object),
      undefined
    );
  });
});
