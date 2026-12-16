// 复盘音频证据的统一 VAD、静音压缩、编码和 raw fallback 实现。

import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import {
  type VadPipelineExecutionResult,
  type VadProvider,
  createEnergyVadProvider,
  createVadProviderRegistry,
  runVadPipelineWithFallback,
} from 'lib/audio-core/vad';
import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';
import type { SpeechAudioProcessingPolicy } from './speechAudioProcessingTypes';

const REPLAY_AUDIO_SHORT_SEGMENT_MS = 120;
const REPLAY_AUDIO_MIN_SEGMENTS_FOR_FRAGMENTATION_CHECK = 6;
const REPLAY_AUDIO_MAX_FRAGMENTATION_RATIO = 0.7;
const REPLAY_AUDIO_PROCESSING_VERSION = 1;

/** 采集阶段形成的原始能量统计；只用于统一处理链的安全回退。 */
export type ReplayEvidenceFallbackStats = {
  /** 原始录音总时长，单位秒。 */
  durationSec: number;
  /** 原始能量阈值判定的有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
};

/** 复盘证据处理的原始 PCM 输入。 */
export type ReplayEvidenceProcessInput = {
  /** 同一录音生命周期内的完整 PCM16 采样。 */
  samples: Int16Array;
  /** VAD 无法形成片段时使用的原始能量统计。 */
  fallbackStats?: ReplayEvidenceFallbackStats;
};

/** 统一复盘证据处理的可观测统计。 */
export type ReplayEvidenceStats = {
  /** 原始录音总时长，单位秒。 */
  durationSec: number;
  /** VAD 检测到的有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** 从输出中移除的静音时长，单位毫秒。 */
  removedSilenceMs: number;
  /** 最终聚合的语音片段数量。 */
  speechSegmentsCount: number;
  /** 实际完成结果的 VAD 引擎。 */
  vadEngine: 'energy' | 'silero';
  /** 是否启用片段压缩。 */
  compactEnabled: true;
  /** 输出为 compact 音频还是原始音频安全回退。 */
  outputKind: 'compact' | 'empty_audio' | 'raw_fallback';
  /** 处理算法版本，用于诊断和后续兼容。 */
  processingVersion: number;
};

/** 统一复盘证据处理结果。 */
export type ReplayEvidenceProcessResult = {
  /** 最终可写盘的 WAV 字节。 */
  audio: Uint8Array;
  /** 最终音频格式。 */
  format: AudioFormat;
  /** 最终音频 MIME 类型。 */
  mimeType: 'audio/wav';
  /** 最终音频来源。 */
  source: SttAudioInput['source'];
  /** 本次处理的可观测统计。 */
  stats: ReplayEvidenceStats;
};

/** 执行复盘证据处理所需的实例级参数。 */
export type ReplayEvidenceProcessorOptions = {
  /** PCM 采集格式。 */
  format: AudioFormat;
  /** 音频来源。 */
  source: SttAudioInput['source'];
  /** 已归一化的 replay_evidence 处理策略。 */
  policy: SpeechAudioProcessingPolicy;
  /** 当前进程能够提供的 VAD 实现。 */
  vadProviders?: {
    /** 可替换的 energy provider。 */
    energy?: VadProvider;
    /** 可选 Silero provider。 */
    silero?: VadProvider;
  };
};

const toDurationSec = (samples: Int16Array, format: AudioFormat): number =>
  samples.length /
  Math.max(1, format.channels) /
  Math.max(1, format.sampleRate);

/**
 * 使用统一 audio-core 管线生成复盘音频证据。
 * @param options 当前隔离实例的格式、来源和处理策略。
 * @param input 完整 PCM 及可选原始能量统计。
 */
export const processReplayEvidence = async (
  options: ReplayEvidenceProcessorOptions,
  input: ReplayEvidenceProcessInput
): Promise<ReplayEvidenceProcessResult> => {
  const encoder = new WavPcm16Encoder();
  const encoded = encoder.encode(input.samples, options.format);
  const originalSnapshot: SttAudioInput = {
    audio: encoded.bytes,
    format: options.format,
    mimeType: encoded.mimeType,
    source: options.source,
  };
  const durationSec = toDurationSec(input.samples, options.format);
  const registry = createVadProviderRegistry({
    energy: options.vadProviders?.energy ?? createEnergyVadProvider(),
    silero: options.vadProviders?.silero,
  });
  const primaryEngine = options.policy.sileroRefineEnabled
    ? 'silero'
    : 'energy';
  let pipelineResult: VadPipelineExecutionResult;
  try {
    pipelineResult = await runVadPipelineWithFallback({
      config: {
        engine: primaryEngine,
        mode: 'replace',
        shadowEnabled: false,
      },
      registry,
      fallbackEngine: primaryEngine === 'silero' ? 'energy' : undefined,
      analyzeInput: {
        snapshot: originalSnapshot,
        trimLeadingSilence: true,
        compactEnabled: true,
        minSpeechMs: options.policy.minSpeechMs,
        minSpeechSegmentMs: REPLAY_AUDIO_SHORT_SEGMENT_MS,
        paddingMs: options.policy.paddingMs,
        shortSegmentMs: REPLAY_AUDIO_SHORT_SEGMENT_MS,
        maxFragmentationRatio: REPLAY_AUDIO_MAX_FRAGMENTATION_RATIO,
        minSegmentsForFragmentationCheck:
          REPLAY_AUDIO_MIN_SEGMENTS_FOR_FRAGMENTATION_CHECK,
      },
    });
  } catch {
    return {
      audio: encoded.bytes,
      format: options.format,
      mimeType: encoded.mimeType,
      source: options.source,
      stats: {
        durationSec,
        effectiveSpeechSec: input.fallbackStats?.effectiveSpeechSec ?? 0,
        removedSilenceMs: 0,
        speechSegmentsCount: 0,
        vadEngine: primaryEngine,
        compactEnabled: true,
        outputKind: 'raw_fallback',
        processingVersion: REPLAY_AUDIO_PROCESSING_VERSION,
      },
    };
  }
  const selectedResult = pipelineResult.selectedResult;

  if (selectedResult?.ok && selectedResult.output) {
    return {
      audio: selectedResult.output.audio,
      format: selectedResult.output.format,
      mimeType: 'audio/wav',
      source: selectedResult.output.source,
      stats: {
        durationSec,
        effectiveSpeechSec: selectedResult.metrics.speechMs / 1_000,
        removedSilenceMs: selectedResult.metrics.removedSilenceMs,
        speechSegmentsCount: selectedResult.metrics.segmentCount,
        vadEngine: selectedResult.providerId === 'silero' ? 'silero' : 'energy',
        compactEnabled: true,
        outputKind: 'compact',
        processingVersion: REPLAY_AUDIO_PROCESSING_VERSION,
      },
    };
  }

  const confirmedEmpty =
    selectedResult?.fallbackReason === 'no_segments' ||
    selectedResult?.fallbackReason === 'empty_compaction';
  return {
    audio: encoded.bytes,
    format: options.format,
    mimeType: encoded.mimeType,
    source: options.source,
    stats: {
      durationSec,
      effectiveSpeechSec: input.fallbackStats?.effectiveSpeechSec ?? 0,
      removedSilenceMs: 0,
      speechSegmentsCount: 0,
      vadEngine: 'energy',
      compactEnabled: true,
      outputKind: confirmedEmpty ? 'empty_audio' : 'raw_fallback',
      processingVersion: REPLAY_AUDIO_PROCESSING_VERSION,
    },
  };
};
