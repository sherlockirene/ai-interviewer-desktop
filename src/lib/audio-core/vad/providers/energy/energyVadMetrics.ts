import { createBaseVadMetrics, type VadMetrics, type VadSegment } from '../../contracts/vadTypes';

export const createEnergyVadMetrics = (input: {
  startedAt: number;
  segments: VadSegment[];
  speechMs: number;
  removedSilenceMs: number;
  shortSegmentMs: number;
}): VadMetrics => {
  const shortSegmentCount = input.segments.filter(
    segment => segment.endMs - segment.startMs < input.shortSegmentMs
  ).length;

  return {
    ...createBaseVadMetrics(),
    inferenceMs: Date.now() - input.startedAt,
    segmentCount: input.segments.length,
    speechMs: input.speechMs,
    removedSilenceMs: input.removedSilenceMs,
    shortSegmentCount,
    fragmentationRatio:
      input.segments.length === 0
        ? 0
        : shortSegmentCount / input.segments.length,
  };
};
