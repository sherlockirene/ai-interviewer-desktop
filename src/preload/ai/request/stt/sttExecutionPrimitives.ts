import { resamplePcm16To16kMono } from 'lib/audio-core/normalizer/resamplePcm16To16kMono';
import { decodeSnapshotPcm16 } from 'lib/audio-core/vad/postprocess/decodeSnapshotPcm16';
import { encodeWav } from 'lib/audio/recording/encodeWav';
import type { AiCapabilityUsageUnit } from 'shared/ai/capabilityUsage';
import type { AudioChunk } from 'shared/audio/types';
import type { SttAudioInput, SttTranscript } from 'shared/stt/types';
import type {
  SttExecutionRequest,
  SttExecutionRoute,
} from './sttExecutionTypes';
import type { SttServiceDefinition } from './sttProviderRegistry';

const STT_PROVIDER_AUDIO_FORMAT = Object.freeze({
  /** 中文：本地和云端 STT 公共输入统一采样率。 */
  sampleRate: 16_000,
  /** 中文：公共 STT 输入统一使用单声道，避免模型误读交错多声道样本。 */
  channels: 1,
  /** 中文：公共 STT 输入统一使用 PCM16。 */
  bitDepth: 16 as const,
});

const isSttProviderAudioFormat = (format: AudioChunk['format']): boolean =>
  format.sampleRate === STT_PROVIDER_AUDIO_FORMAT.sampleRate &&
  format.channels === STT_PROVIDER_AUDIO_FORMAT.channels &&
  format.bitDepth === STT_PROVIDER_AUDIO_FORMAT.bitDepth;

/** 中文：把任意采集片段统一为 Provider 和音频证据共同使用的 PCM 格式。 */
export const normalizeSttAudioChunk = (
  /** 中文：音频来源产生的一个交错 PCM16 片段。 */
  chunk: AudioChunk
): AudioChunk => {
  if (isSttProviderAudioFormat(chunk.format)) {
    return chunk;
  }
  return resamplePcm16To16kMono(chunk).chunk;
};

/**
 * 中文：STT 公共执行器共享的最小数据变换；不包含 Provider、设置或业务状态。
 *
 * 这些函数只负责把冻结 Service/Route 转成公共执行需要的字段，单次转写、
 * 长会话和本地 Adapter 包装都从这里复用，避免各执行入口各自推断语义。
 */

/** 中文：把 Service 声明的计量粒度转换为公共用量单位；缺失实报时不猜测数量。 */
export const resolveSttUsageUnit = (
  /** 中文：由 Registry 解析出的冻结 STT Service。 */
  service: SttServiceDefinition
): AiCapabilityUsageUnit =>
  service.serverBillingKind === 'per_request' ? 'request' : 'second';

/** 中文：按保存音频自己的计费声明选择公共用量单位；本地能力仅用于零值摘要。 */
export const resolveSttStoredAudioUsageUnit = (
  /** 中文：由 Registry 解析出的冻结 STT Service。 */
  service: SttServiceDefinition
): AiCapabilityUsageUnit =>
  service.capability.storedAudio.serverBillingKind === 'per_request'
    ? 'request'
    : 'second';

/** 中文：把冻结 Route 的中性音频来源投影为现有物理来源字段。 */
export const resolveSttPhysicalAudioSource = (
  /** 中文：当前请求冻结的中性音频来源。 */
  audioSource: SttExecutionRoute['audioSource']
): SttAudioInput['source'] =>
  audioSource === 'system_audio' ? 'system' : 'device';

/** 中文：创建带有冻结音频来源身份的长会话打开占位。 */
export const createSttSessionPlaceholderAudio = (
  /** 中文：当前请求冻结的中性音频来源。 */
  audioSource: SttExecutionRoute['audioSource']
): SttExecutionRequest['audio'] => ({
  /** 中文：打开长连接时没有首个音频片段，使用空字节占位。 */
  audio: new Uint8Array(),
  /** 中文：公共 STT 会话使用统一 PCM 格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：Provider 会话打开阶段统一声明 WAV 输入。 */
  mimeType: 'audio/wav',
  /** 中文：物理来源只用于兼容底层音频字段，不参与 Provider 选择。 */
  source: resolveSttPhysicalAudioSource(audioSource),
  /** 中文：Provider 侧继续保留冻结的中性音频来源。 */
  audioSource,
});

/** 中文：在进入 Provider 边界时补齐并校验冻结 Route 的音频来源。 */
export const normalizeSttAudioForRoute = (
  /** 中文：来源层或旧音频核心产生的公共音频输入。 */
  audio: SttAudioInput,
  /** 中文：设置层冻结的 Provider、服务和音频来源。 */
  route: SttExecutionRoute
): SttAudioInput => {
  if (audio.audioSource && audio.audioSource !== route.audioSource) {
    throw new Error(
      `STT audio source mismatch: ${audio.audioSource}:${route.audioSource}`
    );
  }
  const withSource = {
    ...audio,
    /** 中文：缺失来源只能由冻结 Route 补齐，禁止从 mode 或 deviceId 猜测。 */
    audioSource: route.audioSource,
  };
  if (withSource.audio.byteLength === 0) {
    return {
      ...withSource,
      /** 中文：空打开占位也声明模型真正接收的公共格式。 */
      format: STT_PROVIDER_AUDIO_FORMAT,
    };
  }
  if (isSttProviderAudioFormat(withSource.format)) {
    return withSource;
  }
  const normalized = normalizeSttAudioChunk({
    /** 中文：从 WAV 或原始 PCM 中解码出交错 PCM16 样本。 */
    data: decodeSnapshotPcm16(withSource),
    /** 中文：沿用输入声明的格式交给公共归一化器处理。 */
    format: withSource.format,
    /** 中文：Provider 边界不使用伪造的业务时间戳。 */
    timestamp: 0,
    /** 中文：归一化不改变物理设备或系统来源。 */
    source: withSource.source,
  });
  return {
    ...withSource,
    /** 中文：Provider 输入统一编码为 16k 单声道 WAV。 */
    audio: encodeWav(normalized.data, normalized.format),
    format: normalized.format,
    mimeType: 'audio/wav',
  };
};

/** 中文：把 Provider 会话文本和音频来源构造成公共 STT 领域值。 */
export const createSttSessionTranscript = (
  /** 中文：Provider 会话事件中的归一化文本。 */
  text: string,
  /** 中文：本次会话音频的领域来源。 */
  source: SttExecutionRequest['audio']['source']
): SttTranscript => ({
  /** 中文：partial 或 final 的当前文本。 */
  text,
  /** 中文：Provider 没有提供时间片段时保持空数组。 */
  segments: [],
  /** 中文：事件在公共执行层被转换的时间。 */
  createdAt: Date.now(),
  /** 中文：事件沿用启动时冻结的音频来源。 */
  source,
});
