// Silero VAD adapter for commit-snapshot analysis with timeout/fallback guards.
import {
  createOutputFromSegments,
  normalizeSegments,
} from './sileroVadSegmentCompaction';
import { decodeSnapshotPcm16 } from '../../postprocess/decodeSnapshotPcm16';
import { toMonoFloat32 } from './sileroVadAudio';
import { withTimeout } from './sileroVadTimeout';
import {
  createBaseSileroMetrics,
  createSileroFallbackResult,
  createSileroSuccessResult,
} from './sileroVadAnalysisResult';
import { resolveSileroInstance } from './sileroVadRuntime';
import type {
  SileroVadAnalyzeInput,
  SileroVadAnalyzeResult,
  SileroVadSegment,
} from './sileroVadTypes';

export type {
  SileroVadAnalyzeInput,
  SileroVadAnalyzeResult,
  SileroVadFallbackReason,
  SileroVadMetrics,
  SileroVadSegment,
} from './sileroVadTypes';


/**
 * Runs Silero NonRealTimeVAD on commit snapshot audio and returns compacted output.
 */
export const analyzeSileroVadSnapshot = async (
  input: SileroVadAnalyzeInput
): Promise<SileroVadAnalyzeResult> => {
  const baseMetrics = createBaseSileroMetrics();

  const format = input.snapshot.format;
  if (format.bitDepth !== 16) {
    return createSileroFallbackResult({
      reason: 'unsupported_format',
      errorMessage: 'unsupported audio format for silero VAD',
      metrics: baseMetrics,
    });
  }

  const init = await resolveSileroInstance(input);
  if (!init.ok) {
    return createSileroFallbackResult({
      reason: init.reason,
      errorMessage: init.errorMessage ?? undefined,
      metrics: {
        ...baseMetrics,
        assetCheckMs: init.assetCheckMs,
      },
    });
  }

  const pcm = decodeSnapshotPcm16(input.snapshot);
  const monoFloat = toMonoFloat32(pcm, format.channels);
  const runStartedAt = Date.now();
  const inference = await withTimeout(
    (async () => {
      const collected: SileroVadSegment[] = [];
      for await (const segment of init.instance.run(monoFloat, format.sampleRate)) {
        collected.push({
          startMs: Math.max(0, Math.floor(segment.start)),
          endMs: Math.max(0, Math.ceil(segment.end)),
        });
      }
      return collected;
    })(),
    input.inferenceTimeoutMs,
    'inference_timeout'
  );

  if (!inference.ok) {
    return createSileroFallbackResult({
      reason: inference.timedOut ? inference.reason : 'inference_failed',
      errorMessage: inference.errorMessage ?? undefined,
      metrics: {
        ...baseMetrics,
        initMs: init.initMs,
        assetCheckMs: init.assetCheckMs,
        inferenceMs: Date.now() - runStartedAt,
      },
    });
  }

  const totalMs = Math.round((pcm.length / (format.sampleRate * format.channels)) * 1000);
  const normalizedSegments = normalizeSegments(
    inference.value,
    totalMs,
    input.paddingMs
  );

  if (normalizedSegments.length === 0) {
    return createSileroFallbackResult({
      reason: 'no_segments',
      metrics: {
        ...baseMetrics,
        initMs: init.initMs,
        assetCheckMs: init.assetCheckMs,
        inferenceMs: Date.now() - runStartedAt,
      },
    });
  }

  const shortSegmentCount = normalizedSegments.filter(
    segment => segment.endMs - segment.startMs < input.shortSegmentMs
  ).length;
  const fragmentationRatio =
    normalizedSegments.length === 0
      ? 0
      : shortSegmentCount / normalizedSegments.length;

  if (
    normalizedSegments.length >= input.minSegmentsForFragmentationCheck &&
    fragmentationRatio > input.maxFragmentationRatio
  ) {
    return createSileroFallbackResult({
      reason: 'over_fragmented',
      segments: normalizedSegments,
      metrics: {
        ...baseMetrics,
        initMs: init.initMs,
        assetCheckMs: init.assetCheckMs,
        inferenceMs: Date.now() - runStartedAt,
        segmentCount: normalizedSegments.length,
        shortSegmentCount,
        fragmentationRatio,
      },
    });
  }

  const output = createOutputFromSegments({
    snapshot: input.snapshot,
    format,
    segments: normalizedSegments,
    trimLeadingSilence: input.trimLeadingSilence,
    compactEnabled: input.compactEnabled,
    minSpeechMs: input.minSpeechMs,
  });

  if (!output.output) {
    return createSileroFallbackResult({
      reason: 'empty_compaction',
      segments: normalizedSegments,
      metrics: {
        ...baseMetrics,
        initMs: init.initMs,
        assetCheckMs: init.assetCheckMs,
        inferenceMs: Date.now() - runStartedAt,
        segmentCount: normalizedSegments.length,
        speechMs: output.speechMs,
        removedSilenceMs: output.removedSilenceMs,
        shortSegmentCount,
        fragmentationRatio,
      },
    });
  }

  return createSileroSuccessResult({
    output: output.output,
    segments: normalizedSegments,
    metrics: {
      ...baseMetrics,
      initMs: init.initMs,
      assetCheckMs: init.assetCheckMs,
      inferenceMs: Date.now() - runStartedAt,
      segmentCount: normalizedSegments.length,
      speechMs: output.speechMs,
      removedSilenceMs: output.removedSilenceMs,
      shortSegmentCount,
      fragmentationRatio,
    },
  });
};
