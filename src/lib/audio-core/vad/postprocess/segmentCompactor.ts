import type { VadSegment } from '../contracts/vadTypes';

export const compactSamplesBySegments = (input: {
  samples: Int16Array;
  sampleRate: number;
  channels: number;
  segments: VadSegment[];
  trimLeadingSilence: boolean;
  compactEnabled: boolean;
}): { samples: Int16Array; speechMs: number; removedSilenceMs: number } => {
  const originalMs = Math.round(
    (input.samples.length / (input.sampleRate * input.channels)) * 1000
  );

  let keptSamples: Int16Array;
  if (!input.trimLeadingSilence) {
    keptSamples = input.samples;
  } else if (input.compactEnabled) {
    const chunks: Int16Array[] = [];
    let total = 0;
    for (const segment of input.segments) {
      const start = Math.max(
        0,
        Math.floor((segment.startMs / 1000) * input.sampleRate * input.channels)
      );
      const end = Math.min(
        input.samples.length,
        Math.ceil((segment.endMs / 1000) * input.sampleRate * input.channels)
      );
      if (end <= start) {
        continue;
      }
      const chunk = input.samples.slice(start, end);
      chunks.push(chunk);
      total += chunk.length;
    }
    keptSamples = new Int16Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      keptSamples.set(chunk, offset);
      offset += chunk.length;
    }
  } else {
    const firstSegment = input.segments[0];
    if (!firstSegment) {
      keptSamples = new Int16Array();
    } else {
      const start = Math.max(
        0,
        Math.floor((firstSegment.startMs / 1000) * input.sampleRate * input.channels)
      );
      keptSamples = input.samples.slice(start);
    }
  }

  const speechMs = Math.round(
    (keptSamples.length / (input.sampleRate * input.channels)) * 1000
  );

  return {
    samples: keptSamples,
    speechMs,
    removedSilenceMs: Math.max(0, originalMs - speechMs),
  };
};
