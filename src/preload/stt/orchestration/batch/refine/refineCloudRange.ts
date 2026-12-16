// Resolve cloud range and stable-prefix updates for refine enqueue.
import { resolveRefineCloudRangeMs, toMsFromSamples } from '../shared/math';

export const resolveRefineCloudRange = (input: {
  inputRange?: { startMs: number; endMs: number };
  appendToCloud: boolean;
  inputPcmLength: number;
  sampleRate: number;
  stablePrefixEndMs: number;
  getCloudTotalSamples: () => number;
  appendSegment: () => void;
}): {
  cloudRangeMs: { startMs: number; endMs: number };
  nextStablePrefixEndMs: number;
} => {
  if (
    input.inputRange &&
    Number.isFinite(input.inputRange.startMs) &&
    Number.isFinite(input.inputRange.endMs) &&
    input.inputRange.endMs > input.inputRange.startMs
  ) {
    return {
      cloudRangeMs: {
        startMs: Math.max(0, Math.floor(input.inputRange.startMs)),
        endMs: Math.max(0, Math.floor(input.inputRange.endMs)),
      },
      nextStablePrefixEndMs: input.stablePrefixEndMs,
    };
  }

  if (input.appendToCloud) {
    const beforeTotalSamples = input.getCloudTotalSamples();
    input.appendSegment();
    const afterTotalSamples = input.getCloudTotalSamples();
    const droppedSamples = Math.max(
      0,
      beforeTotalSamples + input.inputPcmLength - afterTotalSamples
    );
    const droppedMs = toMsFromSamples(droppedSamples, input.sampleRate);
    return {
      cloudRangeMs: resolveRefineCloudRangeMs({
        beforeTotalSamples,
        afterTotalSamples,
        segmentSamples: input.inputPcmLength,
        sampleRate: input.sampleRate,
      }),
      nextStablePrefixEndMs:
        droppedSamples > 0 && input.stablePrefixEndMs > 0
          ? Math.max(0, input.stablePrefixEndMs - droppedMs)
          : input.stablePrefixEndMs,
    };
  }

  const totalSamples = Math.max(input.getCloudTotalSamples(), input.inputPcmLength);
  const startSamples = Math.max(0, totalSamples - input.inputPcmLength);
  const startMs = toMsFromSamples(startSamples, input.sampleRate);
  const endMsFromTrack = toMsFromSamples(totalSamples, input.sampleRate);
  const segmentMs = Math.max(1, toMsFromSamples(input.inputPcmLength, input.sampleRate));
  return {
    cloudRangeMs: {
      startMs,
      endMs: Math.max(endMsFromTrack, startMs + segmentMs),
    },
    nextStablePrefixEndMs: input.stablePrefixEndMs,
  };
};
