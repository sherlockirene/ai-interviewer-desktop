/**
 * 中文：腾讯实时语音识别 WebSocket Adapter。
 *
 * 只负责腾讯连接、鉴权、音频帧和 Provider 事件转换；公共 STT 会话负责
 * 采集、取消、超时、页面交付以及 Server 计费终态。
 *
 * File Size and Split Recommendation：当前文件超过 300 行，但连接生命周期、
 * 凭证解析和事件投影仍属于同一个腾讯实时协议边界；继续拆分前应先有第二个
 * 实时协议实现，避免为了行数增加无意义的转发层。
 */

import type {
  SttAudioInput,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import type { TencentRealtimeCredential } from 'preload/stt/controlPlane/types';
import { validateTencentByokCredential } from 'preload/stt/config/tencentByokValidation';
import {
  createTencentRealtimeWebSocketUrl,
  parseTencentRealtimeEvent,
} from './tencentRealtimeSttProtocol';
import type {
  SttProviderExecutionInput,
  SttProviderResult,
} from './sttExecutionTypes';
import type {
  SttProviderSession,
  SttProviderSessionEvent,
  SttStreamingProviderAdapter,
} from './sttProviderAdapter';
import { normalizeSttProviderResult } from './sttResultNormalizer';

const WEBSOCKET_OPEN = 1;
const WEBSOCKET_CLOSED = 3;

/** 中文：腾讯实时 WebSocket 的最小可替换端口，测试不触碰真实网络。 */
export type TencentRealtimeWebSocket = {
  /** 中文：底层连接状态；1 表示已打开，3 表示已关闭。 */
  readyState: number;
  /** 中文：要求底层按 ArrayBuffer 传输二进制音频。 */
  binaryType: string;
  /** 中文：连接建立回调。 */
  onopen: (() => void) | null;
  /** 中文：服务端文本消息回调。 */
  onmessage: ((event: { data: string }) => void) | null;
  /** 中文：连接错误回调。 */
  onerror: (() => void) | null;
  /** 中文：连接关闭回调。 */
  onclose: (() => void) | null;
  /** 中文：发送控制文本或音频二进制。 */
  send: (data: string | Uint8Array) => void;
  /** 中文：关闭底层 WebSocket。 */
  close: (code?: number, reason?: string) => void;
};

/** 中文：创建腾讯实时 WebSocket 的可替换依赖。 */
export type TencentRealtimeWebSocketFactory = (
  /** 中文：包含临时鉴权查询参数的 WebSocket URL。 */
  url: string
) => TencentRealtimeWebSocket;

/** 中文：腾讯实时 Adapter 的测试和运行时依赖。 */
export type TencentRealtimeSttAdapterOptions = {
  /** 中文：创建底层 WebSocket；生产默认使用浏览器/Electron WebSocket。 */
  createWebSocket?: TencentRealtimeWebSocketFactory;
  /** 中文：当前时间，签名和过期校验使用毫秒时间戳。 */
  now?: () => number;
  /** 中文：生成签名 nonce。 */
  createNonce?: () => number;
  /** 中文：生成本次 Provider 请求 voice_id。 */
  createVoiceId?: () => string;
};

const createProviderError = (reason: string): Error & { code: string; reason: string } => {
  const error = new Error(reason) as Error & { code: string; reason: string };
  error.code = 'retryable';
  error.reason = reason;
  return error;
};

const createDefaultWebSocket: TencentRealtimeWebSocketFactory = url =>
  new globalThis.WebSocket(url) as unknown as TencentRealtimeWebSocket;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readAscii = (bytes: Uint8Array, offset: number, length: number): string =>
  String.fromCharCode(...bytes.slice(offset, offset + length));

/** 中文：从公共 STT 的 WAV 片段中取出腾讯实时接口需要的 PCM 负载。 */
const extractPcmPayload = (audio: SttAudioInput): Uint8Array => {
  const bytes = audio.audio;
  if (
    bytes.byteLength < 12 ||
    readAscii(bytes, 0, 4) !== 'RIFF' ||
    readAscii(bytes, 8, 4) !== 'WAVE'
  ) {
    /** 中文：测试替身或其他公共输入若已是裸 PCM，直接透传。 */
    return bytes;
  }
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = new DataView(
      bytes.buffer,
      bytes.byteOffset + offset + 4,
      4
    ).getUint32(0, true);
    const payloadStart = offset + 8;
    const payloadEnd = Math.min(bytes.byteLength, payloadStart + chunkSize);
    if (chunkId === 'data') {
      return bytes.slice(payloadStart, payloadEnd);
    }
    offset = payloadEnd + (chunkSize % 2);
  }
  /** 中文：标准 44 字节 WAV 头的兜底，避免把容器头发给 PCM 接口。 */
  return bytes.byteLength > 44 ? bytes.slice(44) : new Uint8Array();
};

/** 中文：从冻结 Route 或 Server egress 授权中解析实时凭证。 */
const resolveCredential = (
  /** 中文：公共层传入的冻结请求和授权上下文。 */
  input: SttProviderExecutionInput
): TencentRealtimeCredential => {
  if (input.request.route.source === 'server') {
    const value = input.context.authorize?.providerAuth.credentials?.tencentRealtime;
    if (
      !isRecord(value) ||
      typeof value.appId !== 'string' ||
      typeof value.tmpSecretId !== 'string' ||
      typeof value.tmpSecretKey !== 'string' ||
      typeof value.expiredAt !== 'string'
    ) {
      throw { code: 'provider_not_configured', reason: 'tencent_realtime_egress_credentials_missing' };
    }
    return {
      appId: value.appId,
      tmpSecretId: value.tmpSecretId,
      tmpSecretKey: value.tmpSecretKey,
      ...(typeof value.token === 'string' && value.token ? { token: value.token } : {}),
      expiredAt: value.expiredAt,
    };
  }
  const config = input.request.route.providerConfig;
  const appId = typeof config?.appId === 'string' ? config.appId.trim() : '';
  const secretId =
    typeof config?.secretId === 'string' ? config.secretId.trim() : '';
  const secretKey =
    typeof config?.secretKey === 'string' ? config.secretKey.trim() : '';
  if (!appId || !secretId || !secretKey) {
    throw { code: 'provider_not_configured', reason: 'tencent_realtime_byok_key_required' };
  }
  return {
    appId,
    tmpSecretId: secretId,
    tmpSecretKey: secretKey,
    expiredAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  };
};

const estimateAudioSeconds = (audio: SttAudioInput): number => {
  const bytesPerSecond =
    audio.format.sampleRate * audio.format.channels * (audio.format.bitDepth / 8);
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) {
    return 0;
  }
  const payloadBytes = extractPcmPayload(audio).byteLength;
  return Math.max(0, payloadBytes / bytesPerSecond);
};

/** 中文：创建腾讯实时 WebSocket 适配器并接入公共 streaming Service。 */
export const createTencentRealtimeSttStreamingAdapter = (
  /** 中文：生产连接和测试替身的运行时依赖。 */
  options: TencentRealtimeSttAdapterOptions = {}
): SttStreamingProviderAdapter => {
  const createWebSocket = options.createWebSocket ?? createDefaultWebSocket;
  const now = options.now ?? (() => Date.now());
  const createNonce =
    options.createNonce ?? (() => Math.floor(Math.random() * 1_000_000_000));
  const createVoiceId =
    options.createVoiceId ??
    (() => globalThis.crypto?.randomUUID?.() ?? `voice-${now()}`);

  return {
    /** 中文：该适配器绑定 Tencent Provider，不决定业务任务。 */
    providerId: 'tencent-asr',
    validateCredentials: async input => {
      if (input.source === 'server') {
        return { ok: true };
      }
      const appId =
        typeof input.credentials.appId === 'string'
          ? input.credentials.appId.trim()
          : '';
      const secretId =
        typeof input.credentials.secretId === 'string'
          ? input.credentials.secretId.trim()
          : '';
      const secretKey =
        typeof input.credentials.secretKey === 'string'
          ? input.credentials.secretKey.trim()
          : '';
      if (
        !appId ||
        secretId.length < 12 ||
        secretKey.length < 24 ||
        !secretId.startsWith('AKID')
      ) {
        return {
          ok: false,
          error: {
            code: 'provider_not_configured',
            reason: 'tencent_realtime_byok_key_required',
          },
        };
      }
      return validateTencentByokCredential({ secretId, secretKey });
    },
    open: async input => {
      const credential = resolveCredential(input);
      const expiredAt = Date.parse(credential.expiredAt);
      if (Number.isFinite(expiredAt) && expiredAt <= now()) {
        throw { code: 'provider_not_configured', reason: 'tencent_realtime_credential_expired' };
      }
      const voiceId = createVoiceId();
      const socket = createWebSocket(
        createTencentRealtimeWebSocketUrl({
          credential,
          engineModelType: input.request.route.model,
          now: now(),
          nonce: createNonce(),
          voiceId,
        })
      );
      socket.binaryType = 'arraybuffer';
      const listeners = new Set<(event: SttProviderSessionEvent) => void>();
      let opened = false;
      let closed = false;
      let cancelled = false;
      let endSent = false;
      let failed: Error | undefined;
      let latestText = '';
      let latestUsage: SttProviderResult['usage'] | undefined;
      let latestProviderRequestId = voiceId;
      let lastSegmentIdentity: SttTranscriptSegmentIdentity | undefined;
      let resolveOpen: (() => void) | undefined;
      let rejectOpen: ((error: unknown) => void) | undefined;
      let resolveFinished: (() => void) | undefined;
      let rejectFinished: ((error: unknown) => void) | undefined;
      let removeAbortListener: (() => void) | undefined;
      const openPromise = new Promise<void>((resolve, reject) => {
        resolveOpen = resolve;
        rejectOpen = reject;
      });
      const finishedPromise = new Promise<void>((resolve, reject) => {
        resolveFinished = resolve;
        rejectFinished = reject;
      });
      void openPromise.catch(() => undefined);
      void finishedPromise.catch(() => undefined);

      const emit = (event: SttProviderSessionEvent): void => {
        for (const listener of listeners) {
          try {
            listener(event);
          } catch {
            // 中文：单个订阅者异常不能阻断公共事件和计费终态。
          }
        }
      };
      const close = (code = 1000, reason = 'stt session closed'): void => {
        /** 中文：无论连接由谁先关闭，都要移除公共取消信号监听器。 */
        removeAbortListener?.();
        removeAbortListener = undefined;
        if (closed) {
          return;
        }
        closed = true;
        if (socket.readyState === WEBSOCKET_CLOSED) {
          return;
        }
        socket.close(code, reason);
      };
      const abortSession = (): void => {
        if (cancelled || failed) {
          return;
        }
        cancelled = true;
        const cancellation = new DOMException(
          'Tencent realtime STT session cancelled',
          'AbortError'
        );
        rejectOpen?.(cancellation);
        rejectFinished?.(cancellation);
        close(1000, 'stt session cancelled');
      };
      const fail = (reason: string, raw?: unknown): void => {
        if (failed || cancelled) {
          return;
        }
        failed = createProviderError(reason);
        rejectOpen?.(failed);
        rejectFinished?.(failed);
        emit({
          phase: 'failed',
          text: '',
          providerRequestId: latestProviderRequestId,
          errorCode: reason,
          raw,
        });
        close(1011, reason);
      };
      const handleMessage = (data: string): void => {
        const event = parseTencentRealtimeEvent(data);
        if (!event) {
          fail('tencent_realtime_event_invalid');
          return;
        }
        if (event.code !== 0) {
          fail(`tencent_realtime_provider_${event.code}`, event.raw);
          return;
        }
        if (event.voiceId) {
          latestProviderRequestId = event.voiceId;
        }
        if (
          event.text &&
          (event.sliceType === 0 || event.sliceType === 1 || event.sliceType === 2)
        ) {
          latestText = event.text;
          lastSegmentIdentity = {
            sessionId: input.request.sessionId ?? input.request.requestId,
            segmentId: event.segmentId ?? 0,
          };
          const phase = event.sliceType === 2 ? 'final' : 'partial';
          emit({
            phase,
            text: event.text,
            textMode: 'replace',
            segmentIdentity: lastSegmentIdentity,
            providerRequestId: latestProviderRequestId,
            ...(latestUsage ? { usage: latestUsage } : {}),
            raw: event.raw,
          });
        }
        if (event.final) {
          resolveFinished?.();
        }
      };

      socket.onopen = () => {
        if (cancelled || failed) {
          return;
        }
        opened = true;
        resolveOpen?.();
      };
      socket.onmessage = event => handleMessage(event.data);
      socket.onerror = () => {
        if (!opened) {
          rejectOpen?.(createProviderError('tencent_realtime_websocket_error'));
        }
        fail('tencent_realtime_websocket_error');
      };
      socket.onclose = () => {
        closed = true;
        if (cancelled) {
          return;
        }
        if (endSent && !failed) {
          resolveFinished?.();
          return;
        }
        fail('tencent_realtime_websocket_closed');
      };
      const signal = input.context.signal;
      if (signal) {
        signal.addEventListener('abort', abortSession, { once: true });
        removeAbortListener = () =>
          signal.removeEventListener('abort', abortSession);
        if (signal.aborted) {
          abortSession();
        }
      }

      const providerSession: SttProviderSession = {
        sendAudio: async audio => {
          await openPromise;
          if (failed || cancelled || closed || socket.readyState !== WEBSOCKET_OPEN) {
            throw failed ?? createProviderError('tencent_realtime_session_closed');
          }
          const seconds = estimateAudioSeconds(audio);
          latestUsage = { seconds: (latestUsage?.seconds ?? 0) + seconds };
          const pcmPayload = extractPcmPayload(audio);
          if (pcmPayload.byteLength > 0) {
            socket.send(pcmPayload);
          }
        },
        stop: async () => {
          try {
            if (!opened) {
              await openPromise;
            }
            if (failed) {
              throw failed;
            }
            if (cancelled) {
              throw new DOMException('STT session cancelled', 'AbortError');
            }
            if (!endSent) {
              endSent = true;
              socket.send('{"type":"end"}');
            }
            await finishedPromise;
            if (failed) {
              throw failed;
            }
            return {
              value: normalizeSttProviderResult(input.request.audio, {
                text: latestText,
                providerRequestId: latestProviderRequestId,
                ...(latestUsage?.seconds !== undefined
                  ? { usageSeconds: latestUsage.seconds }
                  : {}),
              }),
              providerRequestId: latestProviderRequestId,
              ...(latestUsage ? { usage: latestUsage } : {}),
            };
          } finally {
            /** 中文：收到 final 后也主动关闭，不能依赖腾讯服务端继续发送 onclose。 */
            close(1000, 'stt session stopped');
          }
        },
        getUsage: () => latestUsage,
        cancel: async () => {
          if (cancelled) {
            return;
          }
          /** 中文：取消必须唤醒尚未完成握手的 open/stop，避免公共终态悬挂。 */
          abortSession();
        },
        onEvent: listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
      await openPromise;
      return providerSession;
    },
  };
};
