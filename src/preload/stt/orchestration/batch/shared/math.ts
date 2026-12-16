import type { AudioChunk } from 'shared/audio/types';

export const REFINE_DROP_THRESHOLD_MS = 80;
export const REFINE_UNCHANGED_TOLERANCE_MS = 30;

export const toChunkDurationMs = (chunk: AudioChunk): number => {
  const samples = chunk.data.length;
  const divisor = chunk.format.sampleRate * chunk.format.channels;
  if (samples <= 0 || divisor <= 0) {
    return 1;
  }
  return Math.max(1, Math.round((samples / divisor) * 1000));
};

export const toMsFromSamples = (samples: number, sampleRate: number): number => {
  if (!Number.isFinite(samples) || samples <= 0 || sampleRate <= 0) {
    return 0;
  }
  return Math.round((samples / sampleRate) * 1000);
};

export const arePcm16ArraysEqual = (
  left: Int16Array | undefined,
  right: Int16Array | undefined
): boolean => {
  if (!left || !right) {
    return false;
  }
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
};

export const classifyRefineReplacePatchKind = (input: {
  inputSamples: Int16Array | undefined;
  outputSamples: Int16Array | undefined;
  sampleRate: number;
}): 'drop' | 'tighten' | 'unchanged' => {
  if (!input.inputSamples || !input.outputSamples || input.sampleRate <= 0) {
    return 'tighten';
  }
  if (arePcm16ArraysEqual(input.inputSamples, input.outputSamples)) {
    return 'unchanged';
  }
  const deltaSamples = input.outputSamples.length - input.inputSamples.length;
  const deltaMs = toMsFromSamples(Math.abs(deltaSamples), input.sampleRate);
  if (deltaSamples < 0 && deltaMs >= REFINE_DROP_THRESHOLD_MS) {
    return 'drop';
  }
  if (deltaMs <= REFINE_UNCHANGED_TOLERANCE_MS) {
    return 'unchanged';
  }
  return 'tighten';
};

export const resolveRefineCloudRangeMs = (input: {
  beforeTotalSamples: number;
  afterTotalSamples: number;
  segmentSamples: number;
  sampleRate: number;
}): { startMs: number; endMs: number } => {
  const beforeMs = toMsFromSamples(input.beforeTotalSamples, input.sampleRate);
  const afterMs = toMsFromSamples(input.afterTotalSamples, input.sampleRate);
  if (afterMs > beforeMs) {
    return { startMs: beforeMs, endMs: afterMs };
  }
  const segmentMs = Math.max(
    1,
    toMsFromSamples(input.segmentSamples, input.sampleRate)
  );
  const startMs = Math.max(0, afterMs - segmentMs);
  const endMs = Math.max(startMs + 1, afterMs);
  return { startMs, endMs };
};

export const resolveStablePrefixBoundaryMs = (
  patch:
    | {
        kind: 'replace';
        startMs: number;
        endMs: number;
        samples: Int16Array;
      }
    | {
        kind: 'drop';
        startMs: number;
        endMs: number;
      },
  sampleRate: number
): number => {
  if (patch.kind === 'drop') {
    return Math.max(0, patch.startMs);
  }
  const replacementMs = Math.max(1, toMsFromSamples(patch.samples.length, sampleRate));
  return Math.max(0, patch.startMs + replacementMs);
};
