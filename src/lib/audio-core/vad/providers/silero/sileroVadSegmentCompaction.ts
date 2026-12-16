import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';
import { compactSamplesBySegments } from '../../postprocess/segmentCompactor';
import { decodeSnapshotPcm16 } from '../../postprocess/decodeSnapshotPcm16';
import { normalizeVadSegments } from '../../postprocess/segmentNormalizer';
import { encodeVadOutput } from '../../postprocess/segmentOutputEncoder';

import type { SileroVadSegment } from './sileroVadTypes';

export const normalizeSegments = (
  segments: SileroVadSegment[],
  totalMs: number,
  paddingMs: number
): SileroVadSegment[] => {
  return normalizeVadSegments({
    segments,
    totalMs,
    paddingMs,
  });
};

export const createOutputFromSegments = (input: {
  snapshot: SttAudioInput;
  format: AudioFormat;
  segments: SileroVadSegment[];
  trimLeadingSilence: boolean;
  compactEnabled: boolean;
  minSpeechMs?: number;
}): { output: SttAudioInput | null; speechMs: number; removedSilenceMs: number } => {
  const samples = decodeSnapshotPcm16(input.snapshot);

  if (samples.length === 0) {
    return { output: null, speechMs: 0, removedSilenceMs: 0 };
  }

  const sampleRate = input.format.sampleRate;
  const channels = input.format.channels;
  const compacted = compactSamplesBySegments({
    samples,
    sampleRate,
    channels,
    segments: input.segments,
    trimLeadingSilence: input.trimLeadingSilence,
    compactEnabled: input.compactEnabled,
  });
  const speechMs = compacted.speechMs;

  if (typeof input.minSpeechMs === 'number' && speechMs < input.minSpeechMs) {
    return {
      output: null,
      speechMs,
      removedSilenceMs: compacted.removedSilenceMs,
    };
  }

  if (compacted.samples.length === 0) {
    return {
      output: null,
      speechMs,
      removedSilenceMs: compacted.removedSilenceMs,
    };
  }

  return {
    output: encodeVadOutput({
      samples: compacted.samples,
      format: input.format,
      source: input.snapshot.source,
    }),
    speechMs,
    removedSilenceMs: compacted.removedSilenceMs,
  };
};
