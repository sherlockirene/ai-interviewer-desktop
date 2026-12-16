import { describe, expect, it, vi } from 'vitest';

import type { SttProviderExecutionInput } from '../sttExecutionTypes';
import type { SttProviderSession } from '../sttProviderAdapter';
import { createDevMockSttStreamingAdapter } from '../devMockSttAdapter';
import { createDevMockSttWebSocketStreamingAdapter } from '../devMockSttWebSocketAdapter';

/** 中文：可控的 WebSocket 替身，模拟浏览器 WebSocket 的关键生命周期。 */
type FakeWebSocket = {
  /** 中文：当前连接状态；1 表示 OPEN。 */
  readyState: number;
  /** 中文：要求以 ArrayBuffer 接收二进制帧。 */
  binaryType: string;
  /** 中文：客户端发出的 JSON 或音频帧。 */
  sent: Array<string | Uint8Array>;
  /** 中文：连接打开事件。 */
  onopen: (() => void) | null;
  /** 中文：服务端消息事件。 */
  onmessage: ((event: { data: string }) => void) | null;
  /** 中文：连接错误事件。 */
  onerror: (() => void) | null;
  /** 中文：连接关闭事件。 */
  onclose: (() => void) | null;
  /** 中文：发送一帧到替身 WebSocket。 */
  send: (data: string | Uint8Array) => void;
  /** 中文：关闭替身 WebSocket。 */
  close: () => void;
};

const createFakeWebSocket = (): FakeWebSocket => {
  const socket: FakeWebSocket = {
    readyState: 0,
    binaryType: '',
    sent: [],
    onopen: null,
    onmessage: null,
    onerror: null,
    onclose: null,
    send: data => socket.sent.push(data),
    close: () => {
      socket.readyState = 3;
      socket.onclose?.();
    },
  };
  return socket;
};

/** 中文：构造使用 Server egress 查询凭证的冻结 STT 输入。 */
const createInput = (
  /** 中文：可选的旧 Route 字段，用于验证它不能决定运行时传输。 */
  transport?: 'websocket'
): SttProviderExecutionInput => ({
  request: {
    requestId: 'stt-ws-request-1',
    mode: 'continuous_stream',
    operation: 'partial',
    route: {
      domain: 'stt',
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-streaming-mock',
      executionKind: 'streaming',
      /** 中文：测试服务接收设备音频，来源在路由中被冻结。 */
      audioSource: 'audio_device',
      source: 'server',
      mode: 'continuous_stream',
      model: 'paraformer-stream-mock',
      selectionKey:
        'stt:aliyun-stt-mock:server:paraformer-stream-mock:aliyun-streaming-mock',
      fallbackReason: null,
      ...(transport ? { providerConfig: { transport } } : {}),
    },
    audio: {
      audio: new Uint8Array(),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
    },
  },
  context: {
    domain: 'stt',
    operation: 'recognize_session',
    providerId: 'aliyun-stt-mock',
    model: 'paraformer-stream-mock',
    source: 'server',
    requestKey: 'stt-ws-request-1',
    usageIntentId: 'intent-ws-1',
    authorize: {
      egressTicket: 'ticket-ws-1',
      nonce: 'nonce-ws-1',
      expiresAt: '2026-09-10T00:00:00.000Z',
      binding: {
        provider: 'aliyun-stt-mock',
        method: 'POST',
        path: '/ws',
        endpoint: 'http://localhost:8788/mock/stt/v1',
        hash: 'hash-ws-1',
        providerType: 'STT',
        providerId: 'aliyun-stt-mock',
        operation: 'recognize_session',
        requestDigest: 'digest-ws-1',
      },
      providerAuth: {
        delivery: 'query',
        query: { 'x-egress-ticket': 'ticket-ws-1' },
      },
    },
  },
});

const sendServerEvent = (
  /** 中文：接收服务端 JSON 事件的 WebSocket 替身。 */
  socket: FakeWebSocket,
  /** 中文：DashScope 风格的事件信封。 */
  event: Record<string, unknown>
): void => {
  socket.onmessage?.({ data: JSON.stringify(event) });
};

describe('development mock STT WebSocket adapter', () => {
  it('轮次确认超时后重试使用相同编号，避免重复消费文本', async () => {
    vi.useFakeTimers();
    try {
      const socket = createFakeWebSocket();
      const adapter = createDevMockSttWebSocketStreamingAdapter({ createWebSocket: () => socket });
      const opening = adapter.open(createInput());
      socket.readyState = 1;
      socket.onopen?.();
      sendServerEvent(socket, { header: { task_id: 'stt-ws-request-1', event: 'task-started' }, payload: {} });
      const session = await opening;
      const first = session.finalizeCurrentTurn!();
      const firstFailure = expect(first).rejects.toMatchObject({ reason: 'stt_turn_timeout' });
      const firstCommand = JSON.parse(String(socket.sent.at(-1))) as { payload: { turn_id: string } };
      await vi.advanceTimersByTimeAsync(10000);
      await firstFailure;
      const retry = session.finalizeCurrentTurn!();
      const retryCommand = JSON.parse(String(socket.sent.at(-1))) as { payload: { turn_id: string } };
      expect(retryCommand.payload.turn_id).toBe(firstCommand.payload.turn_id);
      sendServerEvent(socket, { header: { task_id: 'stt-ws-request-1', event: 'turn-finalized' }, payload: { turn_id: retryCommand.payload.turn_id, text: '第一题', segment_id: 1 } });
      expect(await retry).toMatchObject({ text: '第一题', boundary: { segmentId: 1 } });
      await session.cancel();
    } finally { vi.useRealTimers(); }
  });
  it('确认当前轮最终文本与水位后，长连接仍可继续接收音频', async () => {
    const socket = createFakeWebSocket();
    const adapter = createDevMockSttWebSocketStreamingAdapter({ createWebSocket: () => socket });
    const opening = adapter.open(createInput());
    socket.readyState = 1;
    socket.onopen?.();
    sendServerEvent(socket, { header: { task_id: 'stt-ws-request-1', event: 'task-started' }, payload: {} });
    const session = await opening;
    expect(session.finalizeCurrentTurn).toBeTypeOf('function');
    const finalizing = session.finalizeCurrentTurn?.();
    await Promise.resolve();
    const command = JSON.parse(String(socket.sent.at(-1))) as { header: { action: string }; payload: { turn_id: string } };
    expect(command.header.action).toBe('finalize-turn');
    sendServerEvent(socket, { header: { task_id: 'stt-ws-request-1', event: 'turn-finalized' }, payload: { turn_id: command.payload.turn_id, text: '模拟第1段', segment_id: 1 } });
    expect(await finalizing).toEqual({ text: '模拟第1段', boundary: { sessionId: 'stt-ws-request-1', segmentId: 1 } });
    expect(socket.readyState).toBe(1);
    await session.cancel();
  });
  it('发送 run-task 和二进制音频，并把嵌套事件归一化为公共会话结果', async () => {
    const socket = createFakeWebSocket();
    const adapter = createDevMockSttWebSocketStreamingAdapter({
      /** 中文：测试注入替身，避免测试依赖真实网络。 */
      createWebSocket: url => {
        expect(url).toBe(
          'ws://localhost:8788/mock/stt/v1/ws?x-egress-ticket=ticket-ws-1'
        );
        return socket;
      },
    });
    const opening = adapter.open(createInput());
    socket.readyState = 1;
    socket.onopen?.();
    expect(typeof socket.sent[0]).toBe('string');
    const runTask = JSON.parse(String(socket.sent[0])) as {
      header?: { action?: string; streaming?: string };
      payload?: {
        task_group?: string;
        task?: string;
        function?: string;
        model?: string;
        parameters?: { format?: string; sample_rate?: number };
      };
    };
    expect(runTask.header).toMatchObject({
      action: 'run-task',
      streaming: 'duplex',
    });
    expect(runTask.payload).toMatchObject({
      task_group: 'audio',
      task: 'asr',
      function: 'recognition',
      model: 'paraformer-stream-mock',
      parameters: { format: 'wav', sample_rate: 16_000 },
    });

    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'task-started' },
      payload: {},
    });
    const session: SttProviderSession = await opening;
    const events: Array<{
      phase: string;
      text: string;
      usage?: unknown;
      segmentIdentity?: unknown;
    }> = [];
    session.onEvent(event =>
      events.push({
        phase: event.phase,
        text: event.text,
        ...(event.usage ? { usage: event.usage } : {}),
        ...(event.segmentIdentity
          ? { segmentIdentity: event.segmentIdentity }
          : {}),
      })
    );

    const audio = new Uint8Array([1, 2, 3]);
    await session.sendAudio({
      audio,
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
    });
    expect(socket.sent[1]).toBe(audio);

    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'result-generated' },
      payload: {
        output: {
          sentence: {
            text: '你好',
            sentence_end: false,
            heartbeat: false,
            begin_time: 1_000,
          },
        },
      },
    });
    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'result-generated' },
      payload: {
        output: {
          sentence: { text: '', sentence_end: false, heartbeat: true },
        },
      },
    });

    const stopping = session.stop();
    const finishTask = JSON.parse(String(socket.sent[2])) as {
      header?: { action?: string; streaming?: string };
      payload?: { input?: Record<string, never> };
    };
    expect(finishTask.header?.action).toBe('finish-task');
    expect(finishTask.header?.streaming).toBe('duplex');
    expect(finishTask.payload).toEqual({ input: {} });
    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'result-generated' },
      payload: {
        output: {
          sentence: {
            text: '你好世界',
            sentence_end: true,
            heartbeat: false,
            begin_time: 1_000,
          },
        },
        usage: { duration: 3 },
      },
    });
    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'task-finished' },
      payload: {},
    });
    const result = await stopping;

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      phase: 'partial',
      text: '你好',
      segmentIdentity: {
        sessionId: 'stt-ws-request-1',
        segmentId: 1,
        revision: 1,
      },
    });
    expect(events[1]).toMatchObject({
      phase: 'final',
      text: '你好世界',
      usage: { seconds: 3 },
      segmentIdentity: {
        sessionId: 'stt-ws-request-1',
        segmentId: 1,
        revision: 2,
      },
    });
    expect(result.value.text).toBe('你好世界');
    expect(result.usage).toEqual({ seconds: 3 });
  });

  it('Provider 失败事件归一化为 failed，且不伪装成正常 stop', async () => {
    const socket = createFakeWebSocket();
    const opening = createDevMockSttWebSocketStreamingAdapter({
      /** 中文：失败测试仍使用完全隔离的 WebSocket 替身。 */
      createWebSocket: () => socket,
    }).open(createInput());
    socket.readyState = 1;
    socket.onopen?.();
    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'task-started' },
      payload: {},
    });
    const session = await opening;
    const events: Array<{ phase: string; errorCode?: string }> = [];
    session.onEvent(event =>
      events.push({ phase: event.phase, errorCode: event.errorCode })
    );
    sendServerEvent(socket, {
      header: {
        task_id: 'task-ws-1',
        event: 'task-failed',
        error_code: 'mock_provider_unavailable',
      },
      payload: {},
    });

    expect(events).toEqual([
      { phase: 'failed', errorCode: 'mock_provider_unavailable' },
    ]);
    await expect(session.stop()).rejects.toThrow('mock_provider_unavailable');
  });

  it('公共 Mock 入口按 Server 授权绑定选择 WebSocket Adapter', async () => {
    const socket = createFakeWebSocket();
    const opening = createDevMockSttStreamingAdapter({
      /** 中文：只验证选择逻辑，不建立真实网络连接。 */
      createWebSocket: () => socket,
    }).open(createInput('websocket'));
    socket.readyState = 1;
    socket.onopen?.();
    sendServerEvent(socket, {
      header: { task_id: 'task-ws-2', event: 'task-started' },
      payload: {},
    });

    const session = await opening;
    expect(JSON.parse(String(socket.sent[0]))).toMatchObject({
      header: { action: 'run-task', streaming: 'duplex' },
    });
    await session.cancel();
  });

  it('Route 中残留的 transport 不能覆盖 Server 授权绑定', async () => {
    const input = createInput('websocket');
    const authorize = input.context.authorize;
    const binding = input.context.authorize?.binding;
    if (!authorize || !binding) {
      throw new Error('test_authorize_binding_missing');
    }
    const httpBoundInput: SttProviderExecutionInput = {
      ...input,
      context: {
        ...input.context,
        authorize: {
          ...authorize,
          binding: {
            ...binding,
            /** 中文：授权绑定的路径才是本次请求的实际传输协议。 */
            path: '/sessions',
          },
        },
      },
    };
    const fetchMock = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValue(new Error('http transport selected'));
    const createWebSocket = vi.fn(() => {
      throw new Error('route transport must not select websocket');
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(
        createDevMockSttStreamingAdapter({ createWebSocket }).open(
          httpBoundInput
        )
      ).rejects.toThrow('http transport selected');
    } finally {
      vi.unstubAllGlobals();
    }

    expect(createWebSocket).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8788/mock/stt/v1/sessions',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('Server 授权绑定为 WebSocket 时不依赖设置快照里的 transport 字段', async () => {
    const socket = createFakeWebSocket();
    const input = createInput();
    const authorize = input.context.authorize;
    const binding = input.context.authorize?.binding;
    if (!authorize || !binding) {
      throw new Error('test_authorize_binding_missing');
    }
    const serverBoundInput: SttProviderExecutionInput = {
      ...input,
      context: {
        ...input.context,
        authorize: {
          ...authorize,
          binding: {
            ...binding,
            /** 中文：Server 授权返回的实际厂商传输入口。 */
            path: '/ws',
          },
        },
      },
    };
    const opening = createDevMockSttStreamingAdapter({
      /** 中文：验证 Server 授权绑定直接驱动传输适配。 */
      createWebSocket: () => socket,
    }).open(serverBoundInput);
    socket.readyState = 1;
    socket.onopen?.();
    sendServerEvent(socket, {
      header: { task_id: 'task-ws-1', event: 'task-started' },
      payload: {},
    });

    await opening;

    expect(socket.sent).toHaveLength(1);
    expect(typeof socket.sent[0]).toBe('string');
    expect(JSON.parse(String(socket.sent[0]))).toMatchObject({
      header: { action: 'run-task', streaming: 'duplex' },
    });
  });
});
