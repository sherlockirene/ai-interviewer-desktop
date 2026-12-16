import { describe, expect, it, vi } from 'vitest';

import type { SttProviderExecutionInput } from '../sttExecutionTypes';
import type { SttProviderSession } from '../sttProviderAdapter';
import { createTencentRealtimeSttStreamingAdapter } from '../tencentRealtimeSttAdapter';

/** 中文：可控的 WebSocket 替身，只模拟腾讯实时协议需要的生命周期。 */
type FakeWebSocket = {
  /** 中文：连接状态；1 表示 OPEN，3 表示 CLOSED。 */
  readyState: number;
  /** 中文：二进制音频发送格式。 */
  binaryType: string;
  /** 中文：客户端发送的控制帧和音频帧。 */
  sent: Array<string | Uint8Array>;
  /** 中文：WebSocket 连接建立回调。 */
  onopen: (() => void) | null;
  /** 中文：服务端文本消息回调。 */
  onmessage: ((event: { data: string }) => void) | null;
  /** 中文：传输错误回调。 */
  onerror: (() => void) | null;
  /** 中文：连接关闭回调。 */
  onclose: (() => void) | null;
  /** 中文：记录客户端发送的数据。 */
  send: (data: string | Uint8Array) => void;
  /** 中文：客户端主动调用 close 的次数。 */
  closeCalls: number;
  /** 中文：关闭连接并触发公共关闭回调。 */
  close: (code?: number, reason?: string) => void;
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
    closeCalls: 0,
    send: data => socket.sent.push(data),
    close: () => {
      socket.closeCalls += 1;
      socket.readyState = 3;
      socket.onclose?.();
    },
  };
  return socket;
};

/** 中文：构造 Tencent BYOK 实时 WebSocket 的公共执行输入。 */
const createByokInput = (): SttProviderExecutionInput => ({
  request: {
    requestId: 'tencent-realtime-request-1',
    sessionId: 'tencent-realtime-session-1',
    mode: 'continuous_stream',
    operation: 'partial',
    route: {
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      executionKind: 'streaming',
      audioSource: 'audio_device',
      source: 'byok',
      mode: 'continuous_stream',
      model: '16k_zh',
      selectionKey:
        'stt:tencent-asr:byok:16k_zh:tencent-realtime',
      fallbackReason: null,
      providerConfig: {
        appId: '1234567890',
        secretId: 'AKIDbyok',
        secretKey: 'byok-secret-key',
      },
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
    providerId: 'tencent-asr',
    model: '16k_zh',
    source: 'byok',
    requestKey: 'tencent-realtime-request-1',
    signal: new AbortController().signal,
  },
});

/** 中文：构造腾讯实时协议的 JSON 服务端事件。 */
const emitTencentEvent = (
  socket: FakeWebSocket,
  event: Record<string, unknown>
): void => {
  socket.onmessage?.({ data: JSON.stringify(event) });
};

describe('Tencent realtime STT adapter', () => {
  it('使用 BYOK 凭证生成签名连接，并把 partial/final 映射为公共事件', async () => {
    const socket = createFakeWebSocket();
    const adapter = createTencentRealtimeSttStreamingAdapter({
      /** 中文：测试注入 WebSocket，禁止访问真实腾讯网络。 */
      createWebSocket: url => {
        const parsed = new URL(url);
        expect(parsed.protocol).toBe('wss:');
        expect(parsed.hostname).toBe('asr.cloud.tencent.com');
        expect(parsed.pathname).toBe('/asr/v2/1234567890');
        expect(parsed.searchParams.get('appid')).toBeNull();
        expect(parsed.searchParams.get('secretid')).toBe('AKIDbyok');
        expect(parsed.searchParams.get('engine_model_type')).toBe('16k_zh');
        expect(parsed.searchParams.get('signature')).toBeTruthy();
        return socket;
      },
      /** 中文：固定签名参数，保证协议测试可重复。 */
      now: () => 1_700_000_000_000,
      createNonce: () => 12345,
      createVoiceId: () => 'voice-id-1',
    });

    const opening = adapter.open(createByokInput());
    socket.readyState = 1;
    socket.onopen?.();
    const session: SttProviderSession = await opening;
    const events: Array<{
      phase: string;
      text: string;
      textMode?: string;
      segmentIdentity?: unknown;
    }> = [];
    session.onEvent(event =>
      events.push({
        phase: event.phase,
        text: event.text,
        ...(event.textMode ? { textMode: event.textMode } : {}),
        ...(event.segmentIdentity
          ? { segmentIdentity: event.segmentIdentity }
          : {}),
      })
    );

    emitTencentEvent(socket, {
      code: 0,
      voice_id: 'voice-id-1',
      result: { slice_type: 0, index: 0, voice_text_str: '你好' },
    });
    emitTencentEvent(socket, {
      code: 0,
      voice_id: 'voice-id-1',
      result: { slice_type: 2, index: 0, voice_text_str: '你好世界' },
      final: 1,
    });

    expect(events).toEqual([
      {
        phase: 'partial',
        text: '你好',
        textMode: 'replace',
        segmentIdentity: {
          sessionId: 'tencent-realtime-session-1',
          segmentId: 0,
        },
      },
      {
        phase: 'final',
        text: '你好世界',
        textMode: 'replace',
        segmentIdentity: {
          sessionId: 'tencent-realtime-session-1',
          segmentId: 0,
        },
      },
    ]);
  });

  it('发送音频使用二进制帧，正常停止发送 end 控制帧，取消只关闭连接', async () => {
    const socket = createFakeWebSocket();
    const adapter = createTencentRealtimeSttStreamingAdapter({
      /** 中文：测试注入 WebSocket，验证停止和取消不触发真实网络。 */
      createWebSocket: () => socket,
      now: () => 1_700_000_000_000,
      createNonce: () => 12345,
      createVoiceId: () => 'voice-id-2',
    });
    const session = await (async () => {
      const opening = adapter.open(createByokInput());
      socket.readyState = 1;
      socket.onopen?.();
      return opening;
    })();

    await session.sendAudio({
      audio: new Uint8Array([1, 2, 3]),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
    });
    expect(socket.sent).toContainEqual(new Uint8Array([1, 2, 3]));

    const wav = new Uint8Array(48);
    wav.set(new TextEncoder().encode('RIFF'), 0);
    wav.set(new TextEncoder().encode('WAVE'), 8);
    wav.set(new TextEncoder().encode('data'), 36);
    new DataView(wav.buffer).setUint32(40, 4, true);
    wav.set([4, 5, 6, 7], 44);
    await session.sendAudio({
      audio: wav,
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
    });
    /** 中文：实时 PCM 协议不能把公共 WAV 容器头发送给腾讯。 */
    expect(socket.sent).toContainEqual(new Uint8Array([4, 5, 6, 7]));

    const stopping = session.stop();
    expect(socket.sent).toContain('{"type":"end"}');
    emitTencentEvent(socket, {
      code: 0,
      voice_id: 'voice-id-2',
      result: { slice_type: 2, index: 0, voice_text_str: '停止结果' },
      final: 1,
    });
    await expect(stopping).resolves.toMatchObject({
      value: { text: '停止结果' },
    });
    /** 中文：收到 final 后不能依赖服务端 onclose，Adapter 必须主动释放连接。 */
    expect(socket.closeCalls).toBe(1);
    expect(socket.readyState).toBe(3);

    const cancelSocket = createFakeWebSocket();
    const cancelAdapter = createTencentRealtimeSttStreamingAdapter({
      /** 中文：第二个连接用于证明取消不发送正常结束帧。 */
      createWebSocket: () => cancelSocket,
      now: () => 1_700_000_000_000,
      createNonce: () => 12346,
      createVoiceId: () => 'voice-id-3',
    });
    const cancelOpening = cancelAdapter.open(createByokInput());
    cancelSocket.readyState = 1;
    cancelSocket.onopen?.();
    const cancelSession = await cancelOpening;
    await cancelSession.cancel();
    expect(cancelSocket.sent).not.toContain('{"type":"end"}');
    expect(cancelSocket.readyState).toBe(3);
  });

  it('Server 会话只从 egress 授权上下文读取实时临时凭证', async () => {
    const socket = createFakeWebSocket();
    const input = createByokInput();
    const serverInput: SttProviderExecutionInput = {
      ...input,
      request: {
        ...input.request,
        route: {
          ...input.request.route,
          source: 'server',
          providerConfig: undefined,
        },
      },
      context: {
        ...input.context,
        source: 'server',
        authorize: {
          egressTicket: 'ticket-1',
          nonce: 'nonce-1',
          expiresAt: '2026-09-20T00:00:00.000Z',
          providerAuth: {
            delivery: 'none',
            authMode: 'tencent_asr_realtime_temp',
            credentials: {
              tencentRealtime: {
                appId: '987654321',
                tmpSecretId: 'TMPID_1',
                tmpSecretKey: 'TMPKEY_1',
                token: 'TOKEN_1',
                expiredAt: '2026-09-20T00:00:00.000Z',
              },
            },
          },
        },
      },
    };
    const adapter = createTencentRealtimeSttStreamingAdapter({
      /** 中文：Server 凭证必须驱动 URL，而不能读取 BYOK 路由配置。 */
      createWebSocket: url => {
        const parsed = new URL(url);
        expect(parsed.pathname).toBe('/asr/v2/987654321');
        expect(parsed.searchParams.get('secretid')).toBe('TMPID_1');
        expect(parsed.searchParams.get('token')).toBe('TOKEN_1');
        return socket;
      },
      now: () => 1_700_000_000_000,
      createNonce: () => 12347,
      createVoiceId: () => 'voice-id-4',
    });

    const opening = adapter.open(serverInput);
    socket.readyState = 1;
    socket.onopen?.();
    await opening;
  });

  it('连接尚未握手完成时收到公共取消信号会结束 open，而不是悬挂', async () => {
    const socket = createFakeWebSocket();
    const controller = new AbortController();
    const adapter = createTencentRealtimeSttStreamingAdapter({
      /** 中文：连接故意保持 CONNECTING，验证超时/取消传播到 WebSocket。 */
      createWebSocket: () => socket,
      now: () => 1_700_000_000_000,
      createNonce: () => 12348,
      createVoiceId: () => 'voice-id-5',
    });
    const opening = adapter.open({
      ...createByokInput(),
      context: {
        ...createByokInput().context,
        signal: controller.signal,
      },
    });
    controller.abort();
    await expect(opening).rejects.toMatchObject({ name: 'AbortError' });
    expect(socket.readyState).toBe(3);
  });
});
