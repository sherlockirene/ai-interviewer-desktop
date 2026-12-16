// STT provider policy helpers for window constraints.

export const clampWindowDurationSec = (value: number): number => {
  return Math.max(10, Math.min(60, Math.floor(value || 60)));
};

export const clampWindowBufferedSec = (
  value: number,
  durationSec: number
): number => {
  return Math.max(0, Math.min(durationSec, value));
};
