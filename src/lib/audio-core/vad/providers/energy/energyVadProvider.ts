import type { VadProvider } from '../../contracts/vadProvider';
import {
  type VadAnalyzeInput,
  type VadAnalyzeResult,
  createBaseVadMetrics,
} from '../../contracts/vadTypes';
import { decodeSnapshotPcm16 } from '../../postprocess/decodeSnapshotPcm16';
import { compactSamplesBySegments } from '../../postprocess/segmentCompactor';
import { normalizeVadSegments } from '../../postprocess/segmentNormalizer';
import { encodeVadOutput } from '../../postprocess/segmentOutputEncoder';
import { detectEnergyVadSegments } from './energyVadDetector';
import { createEnergyVadMetrics } from './energyVadMetrics';

const SPEECH_WINDOW_MS = 10;
const REQUIRED_SPEECH_WINDOWS = 2;
const MIN_NOISE_FLOOR = 80;
const ENTER_MULTIPLIER = 3.2;
const EXIT_MULTIPLIER = 2.3;

export const createEnergyVadProvider = (): VadProvider => {
  return {
    id: 'energy',
    analyze: async (input: VadAnalyzeInput): Promise<VadAnalyzeResult> => {
      const startedAt = Date.now();
      const format = input.snapshot.format;
      if (format.bitDepth !== 16) {
        return {
          ok: false,
          providerId: 'energy',
          fallbackReason: 'unsupported_format',
          errorMessage: 'unsupported audio format for energy VAD',
          output: null,
          segments: [],
          metrics: createBaseVadMetrics(),
        };
      }

      const samples = decodeSnapshotPcm16(input.snapshot);
      if (samples.length === 0) {
        return {
          ok: false,
          providerId: 'energy',
          fallbackReason: 'no_segments',
          output: null,
          segments: [],
          metrics: {
            ...createBaseVadMetrics(),
            inferenceMs: Date.now() - startedAt,
          },
        };
      }

      const effectiveWindowMs = Math.max(
        SPEECH_WINDOW_MS,
        1_000 / Math.max(1, format.sampleRate)
      );
      const detection = detectEnergyVadSegments(samples, {
        sampleRate: format.sampleRate,
        channels: format.channels,
        windowMs: SPEECH_WINDOW_MS,
        minSpeechWindows: Math.max(
          REQUIRED_SPEECH_WINDOWS,
          Math.ceil((input.minSpeechSegmentMs ?? 0) / effectiveWindowMs)
        ),
        minNoiseFloor: MIN_NOISE_FLOOR,
        enterMultiplier: ENTER_MULTIPLIER,
        exitMultiplier: EXIT_MULTIPLIER,
      });

      const totalMs = Math.round(
        (samples.length / (format.sampleRate * format.channels)) * 1000
      );
      const normalizedSegments = normalizeVadSegments({
        segments: detection.segments,
        totalMs,
        paddingMs: input.paddingMs,
      });

      if (normalizedSegments.length === 0) {
        return {
          ok: false,
          providerId: 'energy',
          fallbackReason: 'no_segments',
          output: null,
          segments: [],
          metrics: {
            ...createBaseVadMetrics(),
            inferenceMs: Date.now() - startedAt,
          },
        };
      }

      const compacted = compactSamplesBySegments({
        samples,
        sampleRate: format.sampleRate,
        channels: format.channels,
        segments: normalizedSegments,
        trimLeadingSilence: input.trimLeadingSilence,
        compactEnabled: input.compactEnabled,
      });
      const speechMs = compacted.speechMs;

      const metrics = createEnergyVadMetrics({
        startedAt,
        segments: normalizedSegments,
        speechMs,
        removedSilenceMs: compacted.removedSilenceMs,
        shortSegmentMs: input.shortSegmentMs,
      });

      if (
        typeof input.minSpeechMs === 'number' &&
        speechMs < input.minSpeechMs
      ) {
        return {
          ok: false,
          providerId: 'energy',
          fallbackReason: 'empty_compaction',
          output: null,
          segments: normalizedSegments,
          metrics,
        };
      }

      if (compacted.samples.length === 0) {
        return {
          ok: false,
          providerId: 'energy',
          fallbackReason: 'empty_compaction',
          output: null,
          segments: normalizedSegments,
          metrics,
        };
      }

      return {
        ok: true,
        providerId: 'energy',
        output: encodeVadOutput({
          samples: compacted.samples,
          format,
          source: input.snapshot.source,
        }),
        segments: normalizedSegments,
        metrics,
      };
    },
  };
};
