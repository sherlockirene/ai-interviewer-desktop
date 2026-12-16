// STT 云端长连接运行时的音频转换、事件映射和终态错误辅助函数。
import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import type { AiCapabilityLifecycleEvent } from 'preload/ai/request/aiCapabilityExecution';
import type { AiCapabilitySessionEvent } from 'preload/ai/request/aiCapabilitySessionExecution';
import type {
  SttDeliveryEvent,
  SttExecutionRequest,
  SttSessionContext,
  SttSessionEventMetadata,
} from 'preload/ai/request/stt/sttExecutionTypes';
import type { AppError, AppErrorCode } from 'shared/appError';
import type { AudioCaptureConfig, AudioChunk } from 'shared/audio/types';
import type { SttAudioSourceKind, SttTranscript } from 'shared/stt/types';
import type { SttStreamingSessionTerminalReason } from './streamingSessionRuntimeTypes';

const encoder = new WavPcm16Encoder();

const APP_ERROR_CODES: readonly AppErrorCode[] = [
  'permission_denied',
  'provider_not_configured',
  'provider_source_not_selected',
  'invalid_ai_result',
  'retryable',
  'timeout',
  'fatal',
];

/** 中文：根据采集配置创建长连接打开阶段使用的空音频占位。 */
export const createInitialAudio = (
  /** 中文：用采集配置冻结打开阶段的音频来源和格式。 */
  config: AudioCaptureConfig,
  /** 中文：没有显式模式时沿用设备音频默认语义。 */
  source: 'system' | 'device',
  /** 中文：当前冻结 STT 会话的唯一身份。 */
  sessionId?: string,
  /** 中文：当前冻结 STT 会话的中性音频来源。 */
  audioSource?: SttAudioSourceKind
): SttExecutionRequest['audio'] => ({
  ...(sessionId ? { sessionId } : {}),
  /** 中文：Provider 打开阶段没有首个片段，使用空 WAV 占位。 */
  audio: new Uint8Array(),
  /** 中文：打开阶段的格式必须与后续采集片段保持一致。 */
  format: {
    sampleRate: config.sampleRate ?? 16_000,
    channels: config.channels ?? 1,
    bitDepth: 16,
  },
  /** 中文：长连接统一使用 WAV PCM16 输入协议。 */
  mimeType: 'audio/wav',
  /** 中文：公共事件结果沿用本次采集的设备或系统来源。 */
  source,
  ...(audioSource ? { audioSource } : {}),
});

/** 中文：把采集片段编码成所有 STT Streaming Adapter 共用的音频输入。 */
export const toProviderAudio = (
  /** 中文：来源层产生的一个 PCM 音频片段。 */
  chunk: AudioChunk,
  /** 中文：当前冻结 STT 会话的唯一身份。 */
  sessionId?: string,
  /** 中文：当前冻结 STT 会话的中性音频来源。 */
  audioSource?: SttAudioSourceKind
): SttExecutionRequest['audio'] => {
  const encoded = encoder.encode(chunk.data, chunk.format);
  return {
    ...(sessionId ? { sessionId } : {}),
    /** 中文：每个采集片段转换成 Provider 统一接收的 WAV 字节。 */
    audio: encoded.bytes,
    /** 中文：保留采集片段的原始 PCM 格式元数据。 */
    format: chunk.format,
    /** 中文：所有 STT Provider 适配器接收统一 WAV 协议。 */
    mimeType: 'audio/wav',
    /** 中文：保留设备或系统音频来源，便于结果归因和回放。 */
    source: chunk.source,
    ...(audioSource ? { audioSource } : {}),
  };
};

/** 中文：把公共会话事件转换成 STT 业务事件，隔离 Provider 协议字段。 */
export const toDeliveryEvent = (
  /** 中文：公共会话已经补齐 Provider、来源和请求身份的事件。 */
  event: AiCapabilitySessionEvent<SttTranscript, SttSessionEventMetadata>,
  /** 中文：本次 STT 会话启动时冻结的完整身份。 */
  sessionContext: SttSessionContext,
  /** 中文：当前 Service 的 Provider 标识。 */
  providerId: string
): SttDeliveryEvent => {
  const error: AppError | undefined =
    event.phase === 'failed' && event.errorCode
      ? { code: 'retryable', reason: event.errorCode }
      : undefined;
  return {
    /** 中文：事件只允许回到产生它的冻结会话。 */
    context: sessionContext,
    /** 中文：公共会话的失败阶段直接映射为 STT 失败终态。 */
    phase: event.phase,
    /** 中文：Provider 领域结果没有文本时统一交付空字符串。 */
    text: event.value?.text ?? '',
    ...(event.textMode ? { textMode: event.textMode } : {}),
    ...(event.segmentIdentity
      ? {
          /** 中文：统一 STT 事件保留云端 Provider 的分段身份和修订号。 */
          segmentIdentity: event.segmentIdentity,
        }
      : {}),
    ...(error ? { error } : {}),
    ...(event.usage ? { usage: event.usage } : {}),
    /** 中文：Provider 诊断元数据只透传已归一化信息，不参与业务路由。 */
    providerMeta: event.providerMeta ?? { providerId },
  };
};

/** 中文：把发送音频失败转换成可交付的公共 STT 失败终态。 */
export const createSendFailureEvent = (
  /** 中文：Provider 发送音频失败时的原始错误。 */
  error: unknown,
  /** 中文：当前 STT 会话启动时冻结的完整身份。 */
  sessionContext: SttSessionContext,
  /** 中文：当前 Service 的 Provider 标识。 */
  providerId: string
): SttDeliveryEvent => ({
  /** 中文：发送失败事件只能回到产生它的当前会话。 */
  context: sessionContext,
  /** 中文：音频发送失败统一进入 STT 失败终态。 */
  phase: 'failed',
  /** 中文：发送失败没有可交付的新文本。 */
  text: '',
  /** 中文：底层传输失败对业务统一归类为可重试错误。 */
  error: {
    code: 'retryable',
    reason:
      error instanceof Error && error.message
        ? error.message
        : 'stt_audio_send_failed',
  },
  /** 中文：Provider 身份只用于诊断，不改变错误处理路径。 */
  providerMeta: { providerId },
});

/** 中文：识别公共生命周期事件中的终态失败和超时。 */
export const isTerminalFailure = (
  /** 中文：公共生命周期当前事件。 */
  event: AiCapabilityLifecycleEvent
): event is AiCapabilityLifecycleEvent & {
  state: SttStreamingSessionTerminalReason;
} =>
  event.state === 'failed' ||
  event.state === 'cancelled' ||
  event.state === 'timeout';

const isAppErrorCode = (
  /** 中文：公共生命周期携带的可选错误码。 */
  errorCode: string | undefined
): errorCode is AppErrorCode =>
  errorCode !== undefined &&
  APP_ERROR_CODES.includes(errorCode as AppErrorCode);

/** 中文：把公共失败/超时生命周期转换为一次 STT 终态事件。 */
export const createLifecycleDeliveryEvent = (
  /** 中文：公共能力层已经确认的失败或超时生命周期事件。 */
  event: AiCapabilityLifecycleEvent,
  /** 中文：本次 STT 会话启动时冻结的完整身份。 */
  sessionContext: SttSessionContext
): SttDeliveryEvent => {
  const isTimeout = event.state === 'timeout';
  const error: AppError = isTimeout
    ? {
        code: 'timeout',
        reason: event.errorCode ?? 'stt_timeout',
      }
    : isAppErrorCode(event.errorCode)
      ? {
          code: event.errorCode,
          reason: 'stt_session_failed',
        }
      : {
          code: 'retryable',
          reason: event.errorCode ?? 'stt_session_failed',
        };
  return {
    /** 中文：公共失败/超时事件只能回到产生它的冻结会话。 */
    context: sessionContext,
    /** 中文：生命周期失败状态映射到 STT 的可交付终态。 */
    phase: isTimeout ? 'timeout' : 'failed',
    /** 中文：启动失败或超时没有可交付的新文本。 */
    text: '',
    error,
    ...(event.usage ? { usage: event.usage } : {}),
    /** 中文：Provider 身份只用于诊断，不改变业务处理路径。 */
    providerMeta: { providerId: event.providerId },
  };
};
