// Energy VAD segment compactor for sentence commit payload optimization.
import { detectEnergyVadSegments } from '../vad/providers/energy/energyVadDetector';

export type CompactSpeechOptions = {
  sampleRate: number;
  channels: number;
  windowMs: number;
  minSpeechWindows: number;
  minNoiseFloor: number;
  enterMultiplier: number;
  exitMultiplier: number;
  paddingMs: number;
};

export type CompactSpeechStats = {
  speechSegmentsCount: number;
  totalSpeechMs: number;
  removedSilenceMs: number;
  paddingMs: number;
};

const concatInt16 = (chunks: Int16Array[], total: number): Int16Array => {
  const merged = new Int16Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
};

/**
 * Compacts middle silence by keeping voiced segments with configurable padding.
 */
export const compactSpeechSegments = (
  samples: Int16Array,
  options: CompactSpeechOptions
): { samples: Int16Array; stats: CompactSpeechStats } => {
  const paddingSamples = Math.max(
    0,
    Math.floor((options.sampleRate * options.channels * options.paddingMs) / 1000)
  );

  const detection = detectEnergyVadSegments(samples, {
    sampleRate: options.sampleRate,
    channels: options.channels,
    windowMs: options.windowMs,
    minSpeechWindows: options.minSpeechWindows,
    minNoiseFloor: options.minNoiseFloor,
    enterMultiplier: options.enterMultiplier,
    exitMultiplier: options.exitMultiplier,
  });

  if (detection.segments.length === 0) {
    return {
      samples,
      stats: {
        speechSegmentsCount: 0,
        totalSpeechMs: 0,
        removedSilenceMs: 0,
        paddingMs: options.paddingMs,
      },
    };
  }

  const segments = detection.segments.map(segment => ({
    start: Math.max(
      0,
      Math.floor((segment.startMs / 1000) * options.sampleRate * options.channels)
    ),
    end: Math.min(
      samples.length,
      Math.ceil((segment.endMs / 1000) * options.sampleRate * options.channels)
    ),
  }));

  const mergedSegments: Array<{ start: number; end: number }> = [];
  for (const segment of segments) {
    const padded = {
      start: Math.max(0, segment.start - paddingSamples),
      end: Math.min(samples.length, segment.end + paddingSamples),
    };
    const previous = mergedSegments[mergedSegments.length - 1];
    if (!previous || padded.start > previous.end) {
      mergedSegments.push(padded);
      continue;
    }
    previous.end = Math.max(previous.end, padded.end);
  }

  const chunks: Int16Array[] = [];
  let total = 0;
  for (const segment of mergedSegments) {
    const chunk = samples.slice(segment.start, segment.end);
    chunks.push(chunk);
    total += chunk.length;
  }

  const compacted = concatInt16(chunks, total);
  const totalSpeechMs = Math.round(
    (compacted.length / (options.sampleRate * options.channels)) * 1000
  );
  const originalMs = Math.round(
    (samples.length / (options.sampleRate * options.channels)) * 1000
  );

  return {
    samples: compacted,
    stats: {
      speechSegmentsCount: mergedSegments.length,
      totalSpeechMs,
      removedSilenceMs: Math.max(0, originalMs - totalSpeechMs),
      paddingMs: options.paddingMs,
    },
  };
};
