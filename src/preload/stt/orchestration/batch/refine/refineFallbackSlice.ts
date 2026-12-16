// Utility helpers for fallback refine slice selection.

export const resolveFallbackRefinePcm = (input: {
  bufferedSeconds: number;
  minUnrefinedSec: number;
  tailPcm: Int16Array | null;
}): Int16Array | null => {
  if (input.bufferedSeconds < input.minUnrefinedSec) {
    return null;
  }
  if (!input.tailPcm || input.tailPcm.length === 0) {
    return null;
  }
  return input.tailPcm;
};
