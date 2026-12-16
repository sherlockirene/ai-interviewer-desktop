import type { VadSegment } from '../../contracts/vadTypes';

type DetectEnergyVadSegmentsOptions = {
  sampleRate: number;
  channels: number;
  windowMs: number;
  minSpeechWindows: number;
  minNoiseFloor: number;
  enterMultiplier: number;
  exitMultiplier: number;
};

const computeWindowRms = (
  samples: Int16Array,
  start: number,
  end: number
): number => {
  let sumSquares = 0;
  let count = 0;
  for (let index = start; index < end; index += 1) {
    const sample = samples[index] ?? 0;
    sumSquares += sample * sample;
    count += 1;
  }
  if (count === 0) {
    return 0;
  }
  return Math.sqrt(sumSquares / count);
};

const resolveNoiseFloor = (
  energyWindows: number[],
  minNoiseFloor: number
): number => {
  if (energyWindows.length === 0) {
    return minNoiseFloor;
  }
  const sorted = [...energyWindows].sort((left, right) => left - right);
  const percentileIndex = Math.max(
    0,
    Math.floor((sorted.length - 1) * 0.2)
  );
  return Math.max(minNoiseFloor, sorted[percentileIndex] ?? minNoiseFloor);
};

export const detectEnergyVadSegments = (
  samples: Int16Array,
  options: DetectEnergyVadSegmentsOptions
): {
  segments: VadSegment[];
  enterThreshold: number;
  exitThreshold: number;
} => {
  const windowSamples = Math.max(
    options.channels,
    Math.floor((options.sampleRate * options.channels * options.windowMs) / 1000)
  );
  const energyWindows: number[] = [];

  for (
    let windowStart = 0;
    windowStart < samples.length;
    windowStart += windowSamples
  ) {
    const windowEnd = Math.min(samples.length, windowStart + windowSamples);
    energyWindows.push(computeWindowRms(samples, windowStart, windowEnd));
  }

  const noiseFloor = resolveNoiseFloor(energyWindows, options.minNoiseFloor);
  const enterThreshold = noiseFloor * options.enterMultiplier;
  const exitThreshold = noiseFloor * options.exitMultiplier;

  const sampleSegments: Array<{ start: number; end: number }> = [];
  let inSpeech = false;
  let speechWindows = 0;
  let segmentStart = 0;

  for (let index = 0; index < energyWindows.length; index += 1) {
    const energy = energyWindows[index] ?? 0;
    const windowStart = index * windowSamples;
    const isSpeechWindow = inSpeech
      ? energy >= exitThreshold
      : energy >= enterThreshold;

    if (isSpeechWindow && !inSpeech) {
      if (speechWindows === 0) {
        segmentStart = windowStart;
      }
      speechWindows += 1;
      if (speechWindows >= options.minSpeechWindows) {
        inSpeech = true;
      }
      continue;
    }

    if (isSpeechWindow && inSpeech) {
      continue;
    }

    if (inSpeech && !isSpeechWindow) {
      inSpeech = false;
      speechWindows = 0;
      sampleSegments.push({
        start: segmentStart,
        end: windowStart,
      });
      continue;
    }

    speechWindows = 0;
  }

  if (inSpeech) {
    sampleSegments.push({
      start: segmentStart,
      end: samples.length,
    });
  }

  const segments = sampleSegments
    .filter(segment => segment.end > segment.start)
    .map(segment => ({
      startMs:
        (segment.start / (options.sampleRate * options.channels)) * 1000,
      endMs: (segment.end / (options.sampleRate * options.channels)) * 1000,
    }));

  return {
    segments,
    enterThreshold,
    exitThreshold,
  };
};
