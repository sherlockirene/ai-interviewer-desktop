// Compute fixed-size waveform bins from cloud track pcm for renderer display.

const MAX_SAMPLES_PER_BIN = 256;
const PCM_NORMALIZER = 32768;
const RMS_GAIN = 2.5;
const PEAK_GAIN = 1.2;
const NON_ZERO_FLOOR = 0.02;

const clamp01 = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
};

const toBinZeroArray = (count: number): number[] => {
  return Array.from({ length: count }, () => 0);
};

export const computeWaveformBinsFromPcm = (input: {
  pcm: Int16Array;
  sampleRate: number;
  channels: number;
  windowSeconds: number;
  binCount: number;
}): number[] => {
  const binCount = Math.max(1, Math.floor(input.binCount));
  const sampleRate = Math.max(1, Math.floor(input.sampleRate));
  const channels = Math.max(1, Math.floor(input.channels));
  const windowSeconds = Math.max(1, input.windowSeconds);
  const windowSamples = Math.max(
    1,
    Math.floor(windowSeconds * sampleRate * channels)
  );
  const pcmLength = Math.max(0, input.pcm.length);
  if (pcmLength <= 0) {
    return toBinZeroArray(binCount);
  }

  const bins = toBinZeroArray(binCount);

  for (let binIndex = 0; binIndex < binCount; binIndex += 1) {
    const windowStart = Math.floor((binIndex * windowSamples) / binCount);
    const windowEnd = Math.max(
      windowStart + 1,
      Math.floor(((binIndex + 1) * windowSamples) / binCount)
    );
    const overlapStart = windowStart;
    const overlapEnd = Math.min(windowEnd, pcmLength);
    if (overlapEnd <= overlapStart) {
      continue;
    }
    const pcmStart = overlapStart;
    const pcmEnd = overlapEnd;
    if (pcmEnd <= pcmStart) {
      continue;
    }
    const overlapSamples = pcmEnd - pcmStart;
    const sampleCount = Math.max(
      1,
      Math.min(MAX_SAMPLES_PER_BIN, overlapSamples)
    );
    const step = overlapSamples / sampleCount;
    let sumSquares = 0;
    let peak = 0;
    for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex += 1) {
      const offset = Math.min(
        overlapSamples - 1,
        Math.floor(sampleIndex * step)
      );
      const pcmValue = Math.abs(input.pcm[pcmStart + offset] ?? 0);
      const normalized = pcmValue / PCM_NORMALIZER;
      sumSquares += normalized * normalized;
      if (normalized > peak) {
        peak = normalized;
      }
    }
    const rms = Math.sqrt(sumSquares / sampleCount);
    const gainValue = Math.max(rms * RMS_GAIN, peak * PEAK_GAIN);
    const clamped = clamp01(gainValue);
    bins[binIndex] = clamped > 0 ? Math.max(NON_ZERO_FLOOR, clamped) : 0;
  }

  return bins;
};
