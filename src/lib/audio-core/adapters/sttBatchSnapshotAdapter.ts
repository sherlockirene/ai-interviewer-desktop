// Adapter to project existing STT batch snapshots into audio-core artifacts.
import type { SttAudioInput } from 'shared/stt/types';
import type { AudioArtifact } from '../types';

const WAV_HEADER_BYTES = 44;

const toAudioDurationMs = (input: SttAudioInput): number => {
  const bytesPerSample = input.format.bitDepth / 8;
  const channelCount = input.format.channels;
  const sampleRate = input.format.sampleRate;
  if (bytesPerSample <= 0 || channelCount <= 0 || sampleRate <= 0) {
    return 0;
  }
  const pcmBytes = Math.max(0, input.audio.byteLength - WAV_HEADER_BYTES);
  const sampleCount = pcmBytes / bytesPerSample / channelCount;
  return Math.round((sampleCount / sampleRate) * 1000);
};

const estimateBase64Bytes = (byteLength: number): number => {
  if (byteLength <= 0) {
    return 0;
  }
  return Math.ceil(byteLength / 3) * 4;
};

export type SnapshotArtifactMeta = {
  stage: 'before_trim' | 'after_trim';
  trimEnabled: boolean;
  minSpeechMs: number | null;
  windowSeconds: number | null;
};

export const createArtifactFromSnapshot = (
  input: SttAudioInput | null,
  meta: SnapshotArtifactMeta
): AudioArtifact | null => {
  if (!input) {
    return null;
  }
  return {
    audio: input.audio,
    format: input.format,
    mimeType: input.mimeType,
    source: input.source,
    stage: meta.stage,
    meta: {
      sampleRateSource: 'capture_format',
      minSpeechMs: meta.minSpeechMs,
      windowSeconds: meta.windowSeconds,
      trimEnabled: meta.trimEnabled,
    },
    stats: {
      durationMs: toAudioDurationMs(input),
      dataLen: input.audio.byteLength,
      base64Bytes: estimateBase64Bytes(input.audio.byteLength),
      sampleRate: input.format.sampleRate,
      channels: input.format.channels,
      bitDepth: input.format.bitDepth,
    },
  };
};

export const toSttAudioInputFromArtifact = (
  artifact: AudioArtifact
): SttAudioInput => ({
  audio: artifact.audio,
  format: artifact.format,
  mimeType: 'audio/wav',
  source: artifact.source,
});
