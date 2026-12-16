// Audio-core observability helpers for stage traces and runtime feature flags.
import type { AudioArtifact } from '../types';
import { isAudioTraceStagesEnabled } from '../config/audioCoreFlags';

type LoggerLike = {
  info: (message: string, payload?: Record<string, unknown>) => void;
};

export const emitAudioArtifactTrace = (
  logger: LoggerLike,
  input: {
    providerId: string;
    trimEnabled: boolean;
    artifact: AudioArtifact;
  }
): void => {
  if (!isAudioTraceStagesEnabled()) {
    return;
  }
  logger.info('[audio-core] trace stage', {
    providerId: input.providerId,
    stage: input.artifact.stage ?? 'unknown',
    durationMs: input.artifact.stats.durationMs,
    dataLen: input.artifact.stats.dataLen,
    base64Bytes: input.artifact.stats.base64Bytes,
    sampleRate: input.artifact.stats.sampleRate,
    channels: input.artifact.stats.channels,
    bitDepth: input.artifact.stats.bitDepth,
    sampleRateSource:
      typeof input.artifact.meta?.sampleRateSource === 'string'
        ? input.artifact.meta.sampleRateSource
        : 'unknown',
    trimEnabled: input.trimEnabled,
    minSpeechMs:
      typeof input.artifact.meta?.minSpeechMs === 'number'
        ? input.artifact.meta.minSpeechMs
        : null,
    windowSeconds:
      typeof input.artifact.meta?.windowSeconds === 'number'
        ? input.artifact.meta.windowSeconds
        : null,
  });
};

export const emitAudioSegmentDecisionTrace = (
  logger: LoggerLike,
  input: {
    providerId: string;
    sessionMode: 'continuous_stream' | 'sentence_window_commit';
    segmentKind: 'partial' | 'final' | 'commit';
    decision: 'OK' | 'TRUNCATED' | 'EMPTY' | 'TOO_LARGE' | 'TOO_LONG';
    triggerReason: string | null;
    windowSeconds: number | null;
    durationMs: number;
    dataLen: number;
    base64Bytes: number;
    inputSampleRate: number | null;
    normalizedSampleRate: number | null;
    speechSegmentsCount?: number | null;
    totalSpeechMs?: number | null;
    removedSilenceMs?: number | null;
  }
): void => {
  if (!isAudioTraceStagesEnabled()) {
    return;
  }
  logger.info('[audio-core] segment decision', {
    providerId: input.providerId,
    sessionMode: input.sessionMode,
    segmentKind: input.segmentKind,
    decision: input.decision,
    triggerReason: input.triggerReason,
    windowSeconds: input.windowSeconds,
    durationMs: input.durationMs,
    dataLen: input.dataLen,
    base64Bytes: input.base64Bytes,
    inputSampleRate: input.inputSampleRate,
    normalizedSampleRate: input.normalizedSampleRate,
    speechSegmentsCount: input.speechSegmentsCount ?? null,
    totalSpeechMs: input.totalSpeechMs ?? null,
    removedSilenceMs: input.removedSilenceMs ?? null,
  });
};
