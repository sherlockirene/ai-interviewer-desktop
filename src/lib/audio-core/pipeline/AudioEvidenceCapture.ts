// 公共音频证据捕获入口；实时 STT 与本地录音共享同一套生命周期和格式归一化。

import { resamplePcm16To16kMono } from 'lib/audio-core/normalizer/resamplePcm16To16kMono';
import type {
  ReplayEvidenceFallbackStats,
} from './ReplayEvidenceProcessor';
import type { AudioEvidenceCaptureSession as AudioEvidenceCaptureSessionType } from './AudioEvidenceCaptureSession';
import type {
  AudioChunk,
  AudioFormat,
  AudioParty,
  CapturedAudioSegmentInput,
} from 'shared/audio/types';

/** 公共证据捕获启动时固定的格式、来源和音频角色。 */
export type AudioEvidenceCaptureStartInput = {
  /** 归一化 PCM 的固定格式。 */
  format: AudioFormat;
  /** 当前捕获的物理来源。 */
  source: AudioChunk['source'];
  /** 证据属于面试对方还是己方伴随音频。 */
  audioParty: AudioParty;
  /** 不含密钥、卡片状态和音频正文的配置摘要。 */
  captureConfig: Record<string, string | number | boolean>;
};

/** 公共证据入口依赖的最小核心会话接口。 */
export type AudioEvidenceCaptureSessionPort = Pick<
  AudioEvidenceCaptureSessionType,
  'start' | 'appendChunk' | 'finalizeAndRotate' | 'stop'
>;

/** 创建公共证据会话所需的底层依赖。 */
export type AudioEvidenceCaptureDeps = {
  /** 根据本次物理格式创建独立的核心证据会话。 */
  createCaptureSession: (
    /** 当前捕获会话固定的格式和来源。 */
    input: Pick<AudioEvidenceCaptureStartInput, 'format' | 'source'>
  ) => AudioEvidenceCaptureSessionPort;
};

/** 实时 STT 与本地录音共同使用的公共证据端口。 */
export type AudioEvidenceCapture = {
  /** 启动一条独立于 Provider 的音频证据捕获。 */
  start: (input: AudioEvidenceCaptureStartInput) => void;
  /** 追加采集层提供的 PCM chunk。 */
  appendChunk: (chunk: AudioChunk) => void;
  /** 旋转当前证据片段并继续接收后续音频。 */
  finalizeAndRotate: (
    fallbackStats?: ReplayEvidenceFallbackStats
  ) => Promise<CapturedAudioSegmentInput | null>;
  /** 停止捕获并封存最后片段，可透传采集阶段统计作为安全回退。 */
  stop: (
    fallbackStats?: ReplayEvidenceFallbackStats
  ) => Promise<CapturedAudioSegmentInput | null>;
};

/**
 * 创建公共音频证据捕获入口。
 *
 * Provider、音频来源和业务卡片只负责提供依赖与配置；VAD、格式归一化、
 * 分段和最终证据生命周期统一由本入口管理。
 */
export const createAudioEvidenceCapture = (
  deps: AudioEvidenceCaptureDeps
): AudioEvidenceCapture => {
  let captureSession: AudioEvidenceCaptureSessionPort | null = null;
  /** 中文：当前保存链声明的目标 PCM 格式。 */
  let captureFormat: AudioFormat | null = null;

  const normalizeChunkForCapture = (
    /** 采集层携带真实采样率和声道数的原始 PCM。 */
    chunk: AudioChunk,
    /** 保存链启动时声明的目标格式。 */
    targetFormat: AudioFormat
  ): AudioChunk => {
    if (
      chunk.format.sampleRate === targetFormat.sampleRate &&
      chunk.format.channels === targetFormat.channels &&
      chunk.format.bitDepth === targetFormat.bitDepth
    ) {
      return chunk;
    }

    if (
      targetFormat.sampleRate !== 16_000 ||
      targetFormat.channels !== 1 ||
      targetFormat.bitDepth !== 16
    ) {
      throw new Error('audio evidence target format is unsupported');
    }

    return resamplePcm16To16kMono(chunk).chunk;
  };

  return {
    start: input => {
      if (captureSession) {
        throw new Error('audio evidence capture 已启动');
      }
      const nextSession = deps.createCaptureSession({
        format: input.format,
        source: input.source,
      });
      nextSession.start({
        audioParty: input.audioParty,
        captureConfig: { ...input.captureConfig },
      });
      captureSession = nextSession;
      captureFormat = { ...input.format };
    },
    appendChunk: chunk => {
      if (!captureSession || !captureFormat) {
        return;
      }
      const normalizedChunk = normalizeChunkForCapture(chunk, captureFormat);
      captureSession.appendChunk(normalizedChunk.data);
    },
    finalizeAndRotate: fallbackStats =>
      captureSession?.finalizeAndRotate(fallbackStats) ?? Promise.resolve(null),
    stop: fallbackStats => {
      const current = captureSession;
      captureSession = null;
      captureFormat = null;
      return current?.stop(fallbackStats) ?? Promise.resolve(null);
    },
  };
};
