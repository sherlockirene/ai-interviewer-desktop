// Shared waveform semantic helpers to avoid renderer drift.

export const STT_WAVE_BIN_COUNT = 48;

export const clamp01 = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
};

export const normalizeWaveformBins = (bins?: number[]): number[] => {
  if (!Array.isArray(bins)) {
    return Array.from({ length: STT_WAVE_BIN_COUNT }, () => 0);
  }
  const next = Array.from({ length: STT_WAVE_BIN_COUNT }, () => 0);
  const size = Math.min(STT_WAVE_BIN_COUNT, bins.length);
  for (let index = 0; index < size; index += 1) {
    next[index] = clamp01(bins[index] ?? 0);
  }
  return next;
};

export const resolveStableMaskFromSeconds = (input: {
  active: boolean;
  stableSec?: number;
  durationSec: number;
}): boolean[] => {
  const mask = Array.from({ length: STT_WAVE_BIN_COUNT }, () => false);
  if (!input.active) {
    return mask;
  }
  if (typeof input.stableSec !== 'number' || !Number.isFinite(input.stableSec)) {
    return mask;
  }
  const boundedStableSec = Math.max(0, Math.min(input.durationSec, input.stableSec));
  if (boundedStableSec <= 0) {
    return mask;
  }
  const stableEndIndex = Math.min(
    STT_WAVE_BIN_COUNT - 1,
    Math.max(
      0,
      Math.floor((boundedStableSec / input.durationSec) * (STT_WAVE_BIN_COUNT - 1))
    )
  );
  for (let index = 0; index <= stableEndIndex; index += 1) {
    mask[index] = true;
  }
  return mask;
};

export const resolvePendingMask = (input: {
  cumulative: number[];
  stableMask: boolean[];
}): boolean[] => {
  const result = Array.from({ length: STT_WAVE_BIN_COUNT }, () => false);
  for (let index = 0; index < STT_WAVE_BIN_COUNT; index += 1) {
    const hasCumulative = (input.cumulative[index] ?? 0) > 0;
    const isStable = Boolean(input.stableMask[index]);
    result[index] = hasCumulative && !isStable;
  }
  return result;
};
