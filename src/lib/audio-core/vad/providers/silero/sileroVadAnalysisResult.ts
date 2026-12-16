// Result builders for Silero VAD analysis outcomes.
import type {
  SileroVadAnalyzeResult,
  SileroVadFallbackReason,
  SileroVadMetrics,
  SileroVadSegment,
} from './sileroVadTypes';

export const createBaseSileroMetrics = (): SileroVadMetrics => ({
  initMs: null,
  assetCheckMs: null,
  inferenceMs: 0,
  segmentCount: 0,
  speechMs: 0,
  removedSilenceMs: 0,
  shortSegmentCount: 0,
  fragmentationRatio: 0,
});

export const createSileroFallbackResult = (input: {
  reason: SileroVadFallbackReason;
  metrics: SileroVadMetrics;
  segments?: SileroVadSegment[];
  errorMessage?: string;
}): SileroVadAnalyzeResult => ({
  ok: false,
  fallbackReason: input.reason,
  errorMessage: input.errorMessage,
  output: null,
  segments: input.segments ?? [],
  metrics: input.metrics,
});

export const createSileroSuccessResult = (input: {
  output: NonNullable<SileroVadAnalyzeResult['output']>;
  segments: SileroVadSegment[];
  metrics: SileroVadMetrics;
}): SileroVadAnalyzeResult => ({
  ok: true,
  output: input.output,
  segments: input.segments,
  metrics: input.metrics,
});
