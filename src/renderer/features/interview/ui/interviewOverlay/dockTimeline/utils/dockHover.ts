// Dock timeline hover hit testing utilities.

export interface DockMarkerRect {
  left: number;
  right: number;
  width: number;
}

export interface ResolveDockHoverIndexParams {
  pointerX: number;
  markerRects: DockMarkerRect[];
  bandMargin?: number;
}

const DEFAULT_BAND_MARGIN = 10;

export function resolveDockHoverIndex({
  pointerX,
  markerRects,
  bandMargin = DEFAULT_BAND_MARGIN,
}: ResolveDockHoverIndexParams): number | null {
  const measuredRects = markerRects.filter(rect => rect.width > 0);
  if (measuredRects.length === 0) {
    return null;
  }

  const first = measuredRects[0];
  const last = measuredRects[measuredRects.length - 1];
  const bandLeft = first.left - bandMargin;
  const bandRight = last.right + bandMargin;

  if (pointerX < bandLeft || pointerX > bandRight) {
    return null;
  }

  let nearestIndex = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const [index, rect] of measuredRects.entries()) {
    const center = rect.left + rect.width / 2;
    const distance = Math.abs(pointerX - center);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  }

  return nearestIndex;
}
