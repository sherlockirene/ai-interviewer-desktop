// Sentence window segmenter for commit-time trim/compact/min-speech checks.
import {
  isAudioVadCompactEnabled,
} from 'lib/audio-core/config/audioCoreFlags';
import { compactSamplesBySegments } from 'lib/audio-core/vad/postprocess/segmentCompactor';
import { normalizeVadSegments } from 'lib/audio-core/vad/postprocess/segmentNormalizer';
import { detectEnergyVadSegments } from 'lib/audio-core/vad/providers/energy/energyVadDetector';
import type { AudioFormat } from 'shared/audio/types';

export type CommitVadStats = {
  speechSegmentsCount: number;
  totalSpeechMs: number;
  removedSilenceMs: number;
  paddingMs: number;
};

export type SentenceWindowSegmentOptions = {
  trimLeadingSilence?: boolean;
  minSpeechMs?: number;
};

export type SentenceWindowSegmentResult = {
  samples: Int16Array | null;
  vadStats: CommitVadStats | null;
};

const SPEECH_WINDOW_MS = 10;
const REQUIRED_SPEECH_WINDOWS = 2;

/**
 * Applies commit-time segmentation for sentence window snapshots.
 */
export const segmentSentenceWindowSamples = (
  inputSamples: Int16Array,
  format: AudioFormat,
  options: SentenceWindowSegmentOptions
): SentenceWindowSegmentResult => {
  let samples = inputSamples;
  let vadStats: CommitVadStats | null = null;

  if (options.trimLeadingSilence) {
    const trimmed = trimLeadingSilence(samples, format);
    samples = trimmed.length > 0 ? trimmed : inputSamples;

    if (isAudioVadCompactEnabled()) {
      const detected = detectEnergyVadSegments(samples, {
        sampleRate: format.sampleRate,
        channels: format.channels,
        windowMs: SPEECH_WINDOW_MS,
        minSpeechWindows: REQUIRED_SPEECH_WINDOWS,
        minNoiseFloor: 80,
        enterMultiplier: 3.2,
        exitMultiplier: 2.3,
      });

      if (detected.segments.length > 0) {
        const totalMs = Math.round(
          (samples.length / (format.sampleRate * format.channels)) * 1000
        );
        const normalized = normalizeVadSegments({
          segments: detected.segments,
          totalMs,
          paddingMs: 80,
        });

        const compacted = compactSamplesBySegments({
          samples,
          sampleRate: format.sampleRate,
          channels: format.channels,
          segments: normalized,
          trimLeadingSilence: true,
          compactEnabled: true,
        });

        vadStats = {
          speechSegmentsCount: normalized.length,
          totalSpeechMs: compacted.speechMs,
          removedSilenceMs: compacted.removedSilenceMs,
          paddingMs: 80,
        };

        if (compacted.samples.length > 0) {
          samples = compacted.samples;
        }
      } else {
        vadStats = {
          speechSegmentsCount: 0,
          totalSpeechMs: 0,
          removedSilenceMs: 0,
          paddingMs: 80,
        };
      }
    }
  }

  if (typeof options.minSpeechMs === 'number' && options.minSpeechMs > 0) {
    const minSpeechSamples =
      (format.sampleRate * format.channels * options.minSpeechMs) / 1000;
    if (samples.length < minSpeechSamples) {
      return {
        samples: null,
        vadStats,
      };
    }
  }

  return {
    samples,
    vadStats,
  };
};

const trimLeadingSilence = (
  samples: Int16Array,
  format: AudioFormat
): Int16Array => {
  const detection = detectEnergyVadSegments(samples, {
    sampleRate: format.sampleRate,
    channels: format.channels,
    windowMs: SPEECH_WINDOW_MS,
    minSpeechWindows: REQUIRED_SPEECH_WINDOWS,
    minNoiseFloor: 80,
    enterMultiplier: 3.2,
    exitMultiplier: 2.3,
  });
  const firstSegment = detection.segments[0];
  if (!firstSegment) {
    return new Int16Array();
  }
  const startIndex = Math.max(
    0,
    Math.floor((firstSegment.startMs / 1000) * format.sampleRate * format.channels)
  );

  if (startIndex === 0) {
    return samples;
  }
  return samples.slice(startIndex);
};
