import { describe, expect, it, vi } from 'vitest';

import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import type { SttProviderExecutionInput } from '../stt/sttExecutionTypes';
import { createDevMockSttStreamingAdapter } from '../stt/devMockSttAdapter';

/** 中文：构造客户端发给 Mock Server 的 PCM16 WAV 测试音频。 */
const createWavPcm16 = (
  /** 中文：每个采样点的 PCM16 振幅；0 表示静音。 */
  samples: number[],
  /** 中文：测试采样率，单位为 Hz。 */
  sampleRate = 1_000
): Uint8Array => {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeAscii = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);
  samples.forEach((sample, index) => {
    view.setInt16(44 + index * 2, sample, true);
  });
  return new Uint8Array(buffer);
};

/** 中文：Fake Server 只读取 WAV 有效载荷，不能扫描文件头。 */
const wavHasVoice = (bytes: Uint8Array): boolean => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 44; offset + 1 < view.byteLength; offset += 2) {
    if (view.getInt16(offset, true) !== 0) {
      return true;
    }
  }
  return false;
};

const createInput = (signal?: AbortSignal): SttProviderExecutionInput => ({
  /** 中文：mock Adapter 只验证公共 STT 输入，不读取业务页面状态。 */
  request: {
    requestId: 'stt-mock-request-1',
    mode: 'continuous_stream',
    operation: 'partial',
    route: {
      domain: 'stt',
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-streaming-mock',
      executionKind: 'streaming',
      source: 'server',
      mode: 'continuous_stream',
      /** 中文：Mock 长连接使用设备音频来源。 */
      audioSource: 'audio_device',
      model: 'paraformer-stream-mock',
      selectionKey: 'stt:aliyun-stt-mock:server:paraformer-stream-mock:aliyun-streaming-mock',
      fallbackReason: null,
    },
    audio: {
      audio: new Uint8Array([0]),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
    },
    signal,
  },
  /** 中文：egress binding 提供 mock Server 的会话创建地址。 */
  context: {
    domain: 'stt',
    operation: 'recognize_session',
    providerId: 'aliyun-stt-mock',
    model: 'paraformer-stream-mock',
    source: 'server',
    requestKey: 'stt-mock-request-1',
    usageIntentId: 'intent-1',
    authorize: {
      egressTicket: 'ticket-1',
      nonce: 'nonce-1',
      expiresAt: '2026-09-08T00:00:00.000Z',
      binding: {
        provider: 'aliyun-stt-mock',
        method: 'POST',
        path: '/sessions',
        endpoint: 'http://localhost:8788/mock/stt/v1',
        hash: 'hash-1',
        providerType: 'STT',
        providerId: 'aliyun-stt-mock',
        operation: 'recognize_session',
        requestDigest: 'digest-1',
      },
      providerAuth: {
        delivery: 'headers',
        headers: {
          'x-egress-ticket': 'ticket-1',
        },
      },
    },
  },
});

describe('development mock STT streaming adapter', () => {
  it('把 mock SSE 事件归一化为公共 STT 会话事件，并支持发送和停止', async () => {
    const encoder = new TextEncoder();
    let eventStreamController: ReadableStreamDefaultController<Uint8Array>;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input, init) => {
        const url = String(input);
        if (url.endsWith('/sessions')) {
          return new Response(
            JSON.stringify({
              session_id: 'mock-session-1',
              provider_request_id: 'mock-request-1',
            }),
            { status: 201, headers: { 'content-type': 'application/json' } }
          );
        }
        if (url.endsWith('/events')) {
          const body = new ReadableStream<Uint8Array>({
            start(controller) {
              eventStreamController = controller;
            },
          });
          return new Response(body, {
            status: 200,
            headers: { 'content-type': 'text/event-stream' },
          });
        }
        if (url.endsWith('/audio')) {
          expect(init?.method).toBe('POST');
          return new Response('{}', { status: 202 });
        }
        if (url.endsWith('/stop')) {
          return new Response(
            JSON.stringify({
              text: '最终文本',
              provider_request_id: 'mock-request-1',
              usage_seconds: 2,
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        throw new Error(`unexpected mock URL: ${url}`);
      }
    );

    try {
      const adapter = createDevMockSttStreamingAdapter();
      const session = await adapter.open(createInput());
      const events: Array<{
        /** 中文：公共层收到的归一化事件阶段。 */
        phase: string;
        /** 中文：公共层收到的归一化文本。 */
        text: string;
        /** 中文：Adapter 不得丢失 Provider 的分段身份和 revision。 */
        segmentIdentity?: SttTranscriptSegmentIdentity;
      }> = [];
      session.onEvent(event =>
        events.push({
          phase: event.phase,
          text: event.text,
          ...(event.segmentIdentity
            ? { segmentIdentity: event.segmentIdentity }
            : {}),
        })
      );

      await new Promise(resolve => setTimeout(resolve, 0));
      eventStreamController!.enqueue(
        encoder.encode(
          'event: result-generated\ndata: {"session_id":"mock-session-1","segment_id":1,"revision":2,"text":"增量'
        )
      );
      eventStreamController!.enqueue(
        encoder.encode('文本","sentence_end":false}\n\n')
      );
      await session.sendAudio({
        audio: new Uint8Array([1, 2]),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'device',
      });
      const result = await session.stop();

      expect(result.value.text).toBe('最终文本');
      expect(result.providerRequestId).toBe('mock-request-1');
      expect(result.usage?.seconds).toBe(2);
      expect(events).toContainEqual({
        phase: 'partial',
        text: '增量文本',
        segmentIdentity: {
          sessionId: 'mock-session-1',
          segmentId: 1,
          revision: 2,
        },
      });
      expect(events).toContainEqual({
        phase: 'final',
        text: '最终文本',
        segmentIdentity: {
          sessionId: 'mock-session-1',
          segmentId: 1,
          revision: 2,
        },
      });
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:8788/mock/stt/v1/sessions/mock-session-1/audio',
        expect.objectContaining({ method: 'POST' })
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('客户端发送静音不显示文本，发送有声 WAV 后由 Adapter 交付统一 partial/final', async () => {
    const encoder = new TextEncoder();
    let eventStreamController: ReadableStreamDefaultController<Uint8Array>;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input, init) => {
        const url = String(input);
        if (url.endsWith('/sessions')) {
          return new Response(
            JSON.stringify({
              session_id: 'mock-audio-session',
              provider_request_id: 'mock-audio-request',
            }),
            { status: 201 }
          );
        }
        if (url.endsWith('/events')) {
          const body = new ReadableStream<Uint8Array>({
            start(controller) {
              eventStreamController = controller;
            },
          });
          return new Response(body, { status: 200 });
        }
        if (url.endsWith('/audio')) {
          const body = init?.body;
          const bytes = body
            ? new Uint8Array(await new Response(body).arrayBuffer())
            : new Uint8Array();
          if (wavHasVoice(bytes)) {
            eventStreamController!.enqueue(
              encoder.encode(
                'event: result-generated\ndata: ' +
                  JSON.stringify({
                    /** 中文：Fake Server 只在检测到有声数据后返回 partial。 */
                    event: 'result-generated',
                    text: '模拟有声回答',
                    sentence_end: false,
                    segment_id: 1,
                    revision: 1,
                  }) +
                  '\n\n'
              )
            );
          }
          return new Response(
            JSON.stringify({ accepted: true, usage_seconds: 0.004 }),
            { status: 202 }
          );
        }
        if (url.endsWith('/stop')) {
          return new Response(
            JSON.stringify({
              /** 中文：停止响应返回当前有声分段的最终快照。 */
              text: '模拟有声回答',
              segment_id: 1,
              revision: 2,
              provider_request_id: 'mock-audio-request',
              usage_seconds: 0.008,
            }),
            { status: 200 }
          );
        }
        throw new Error(`unexpected mock URL: ${url}`);
      }
    );

    try {
      const session = await createDevMockSttStreamingAdapter().open(
        createInput()
      );
      const events: Array<{ phase: string; text: string }> = [];
      session.onEvent(event => events.push({ phase: event.phase, text: event.text }));

      await new Promise(resolve => setTimeout(resolve, 0));
      await session.sendAudio({
        /** 中文：静音音频必须被服务端识别为无效语音，不产生事件。 */
        audio: createWavPcm16([0, 0, 0, 0]),
        format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'device',
      });
      expect(events).toEqual([]);

      await session.sendAudio({
        /** 中文：有声音频驱动 Fake Server 返回一个当前分段 partial。 */
        audio: createWavPcm16([0, 2_000, 2_000, 0]),
        format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'device',
      });
      await vi.waitFor(() => {
        expect(events).toContainEqual({ phase: 'partial', text: '模拟有声回答' });
      });

      const result = await session.stop();
      expect(result.value.text).toBe('模拟有声回答');
      expect(events).toContainEqual({ phase: 'final', text: '模拟有声回答' });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('收到 sentence_end 后交付最终事件，停止空会话不伪造最终文本', async () => {
    const encoder = new TextEncoder();
    let eventStreamController: ReadableStreamDefaultController<Uint8Array>;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input) => {
        const url = String(input);
        if (url.endsWith('/sessions')) {
          return new Response(
            JSON.stringify({
              session_id: 'mock-empty-session',
              provider_request_id: 'mock-empty-request',
            }),
            { status: 201 }
          );
        }
        if (url.endsWith('/events')) {
          const body = new ReadableStream<Uint8Array>({
            start(controller) {
              eventStreamController = controller;
            },
          });
          return new Response(body, { status: 200 });
        }
        if (url.endsWith('/stop')) {
          return new Response(
            JSON.stringify({
              /** 中文：服务端确认没有有效语音时返回空文本。 */
              text: '',
              provider_request_id: 'mock-empty-request',
              usage_seconds: 1,
            }),
            { status: 200 }
          );
        }
        throw new Error(`unexpected mock URL: ${url}`);
      }
    );

    try {
      const session = await createDevMockSttStreamingAdapter().open(
        createInput()
      );
      const events: Array<{ phase: string; text: string }> = [];
      session.onEvent(event => events.push({ phase: event.phase, text: event.text }));

      await new Promise(resolve => setTimeout(resolve, 0));
      eventStreamController!.enqueue(
        encoder.encode(
          'event: result-generated\ndata: ' +
            JSON.stringify({
              /** 中文：模拟正常长识别返回的句子结束标志。 */
              event: 'result-generated',
              text: '第一句',
              sentence_end: true,
              segment_id: 1,
              revision: 1,
            }) +
            '\n\n'
        )
      );
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(events).toContainEqual({ phase: 'final', text: '第一句' });
      eventStreamController!.enqueue(
        encoder.encode(
          'event: result-generated\ndata: ' +
            JSON.stringify({
              /** 中文：新的句子必须独立交付，不能被上一句的终态锁死。 */
              event: 'result-generated',
              text: '第二句',
              sentence_end: true,
              segment_id: 2,
              revision: 1,
            }) +
            '\n\n'
        )
      );
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(events).toContainEqual({ phase: 'final', text: '第二句' });
      eventStreamController!.close();

      const emptySession = await createDevMockSttStreamingAdapter().open(
        createInput()
      );
      const emptyEvents: Array<{ phase: string; text: string }> = [];
      emptySession.onEvent(event =>
        emptyEvents.push({ phase: event.phase, text: event.text })
      );
      const result = await emptySession.stop();
      expect(result.value.text).toBe('');
      expect(emptyEvents).not.toContainEqual({ phase: 'final', text: '' });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('把 Provider 失败事件的累计用量带入公共失败事件', async () => {
    const encoder = new TextEncoder();
    let eventStreamController: ReadableStreamDefaultController<Uint8Array>;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input) => {
        const url = String(input);
        if (url.endsWith('/sessions')) {
          return new Response(
            JSON.stringify({
              session_id: 'mock-failure-session',
              provider_request_id: 'mock-failure-request',
            }),
            { status: 201 }
          );
        }
        if (url.endsWith('/events')) {
          const body = new ReadableStream<Uint8Array>({
            start(controller) {
              eventStreamController = controller;
            },
          });
          return new Response(body, { status: 200 });
        }
        throw new Error(`unexpected mock URL: ${url}`);
      }
    );

    try {
      const session = await createDevMockSttStreamingAdapter().open(
        createInput()
      );
      const events: Array<{
        phase: string;
        usage?: { seconds?: number };
        errorCode?: string;
      }> = [];
      session.onEvent(event =>
        events.push({
          phase: event.phase,
          usage: event.usage,
          errorCode: event.errorCode,
        })
      );

      await new Promise(resolve => setTimeout(resolve, 0));
      eventStreamController!.enqueue(
        encoder.encode(
          'event: task-failed\ndata: ' +
            JSON.stringify({
              event: 'task-failed',
              provider_request_id: 'mock-failure-request',
              usage_seconds: 3,
              error_code: 'mock_provider_unavailable',
            }) +
            '\n\n'
        )
      );

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(events).toContainEqual({
        phase: 'failed',
        usage: { seconds: 3 },
        errorCode: 'mock_provider_unavailable',
      });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('在取消前保留音频发送响应中的最新累计用量', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input) => {
        const url = String(input);
        if (url.endsWith('/sessions')) {
          return new Response(
            JSON.stringify({
              session_id: 'mock-cancel-session',
              provider_request_id: 'mock-cancel-request',
            }),
            { status: 201 }
          );
        }
        if (url.endsWith('/events')) {
          return new Response(
            new ReadableStream<Uint8Array>({}),
            { status: 200 }
          );
        }
        if (url.endsWith('/audio')) {
          return new Response(
            JSON.stringify({ accepted: true, usage_seconds: 4 }),
            { status: 202 }
          );
        }
        if (url.endsWith('/mock-cancel-session')) {
          expect(input).toBe('http://localhost:8788/mock/stt/v1/sessions/mock-cancel-session');
          return new Response(null, { status: 204 });
        }
        throw new Error(`unexpected mock URL: ${url}`);
      }
    );

    try {
      const session = await createDevMockSttStreamingAdapter().open(
        createInput()
      );
      await session.sendAudio({
        audio: new Uint8Array([1, 2]),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'device',
      });

      const usage = (
        session as unknown as {
          /** 中文：读取 Adapter 在取消前保留的最新 Provider 用量。 */
          getUsage?: () => { seconds?: number } | undefined;
        }
      ).getUsage?.();
      expect(usage).toEqual({ seconds: 4 });
      await session.cancel();
    } finally {
      fetchMock.mockRestore();
    }
  });
});
