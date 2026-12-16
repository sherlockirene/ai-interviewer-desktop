// Provides deterministic image scale calculations for the preview viewport.
export const MIN_IMAGE_SCALE = 0.25;
export const MAX_IMAGE_SCALE = 4;
export const IMAGE_SCALE_STEP = 0.25;

/** Clamps an image scale to the supported preview range. */
export function clampScale(scale: number): number {
  return Math.min(MAX_IMAGE_SCALE, Math.max(MIN_IMAGE_SCALE, scale));
}

/** Fits an image inside a viewport without enlarging images above 100%. */
export function calculateFitScale(
  naturalWidth: number,
  naturalHeight: number,
  viewportWidth: number,
  viewportHeight: number
): number {
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return 1;
  }
  return Math.min(
    1,
    viewportWidth / naturalWidth,
    viewportHeight / naturalHeight
  );
}

/** Moves the current scale by one fixed zoom step. */
export function stepScale(scale: number, direction: -1 | 1): number {
  return clampScale(scale + direction * IMAGE_SCALE_STEP);
}
