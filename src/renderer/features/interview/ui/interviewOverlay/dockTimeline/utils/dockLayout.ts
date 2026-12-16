// DockTimeline visual layout calculation inspired by macOS Dock geometry.

export type DockAlignment = 'start' | 'center';

// 中心节点的最大放大倍率；越大，hover 聚焦节点越突出。
export const DOCK_MAX_SCALE = 2.1;
// 未 hover 时每个节点占用的基础槽位宽度，也是命中带计算的基准间距。
export const DOCK_BASE_SLOT_PX = 20;
// 受 hover 影响节点的最大上抬距离，用于形成轻微 macOS Dock 波浪感。
export const DOCK_MAX_LIFT_PX = 4;
// Dock 在可视区域左右两侧保留的安全边距，避免放大后贴边或溢出。
export const DOCK_SAFE_PADDING_PX = 8;
// 中心节点左右各有多少个节点参与放大和抬起效果。
export const DOCK_AFFECTED_SIDE_COUNT = 2;
// 无精确指针位置时按节点距离使用的兜底放大档位。
export const DOCK_SCALE_STEPS = [2.1, 1.55, 1.35] as const;
// 节点放大后槽位随之扩张的阻尼比例；越大，放大节点之间距离越宽。
export const DOCK_SPACING_SCALE_RATIO = 0.35;
// 指针距离影响的额外衰减槽位，让缩放过渡更连续。
const DOCK_POINTER_FALLOFF_EXTRA_SLOTS = 1.5;
const DOCK_STABLE_WINDOW_SAMPLE_COUNT = 40;

export interface DockVisualLayoutItem {
  index: number;
  centerX: number;
  localCenterX: number;
  scale: number;
  slotWidth: number;
  translateY: number;
  translateX: number;
  opacity: number;
  isMax: boolean;
  isNear: boolean;
  glowPx: number;
  glowOpacity: number;
}

export interface DockVisualLayout {
  alignment: DockAlignment;
  left: number;
  totalWidth: number;
  baseTotalWidth: number;
  baseSlotPx: number;
  items: DockVisualLayoutItem[];
}

export interface ComputeDockVisualLayoutParams {
  itemCount: number;
  pointerX: number | null;
  resolvedIndex: number | null;
  viewportWidth: number;
  alignment?: DockAlignment;
  baseSlotPx?: number;
  maxScale?: number;
  influenceRadius?: number;
  maxLiftPx?: number;
  safePaddingPx?: number;
  slotExpansionRatio?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

function baselineLeft({
  alignment,
  viewportWidth,
  totalWidth,
  safePaddingPx,
}: {
  alignment: DockAlignment;
  viewportWidth: number;
  totalWidth: number;
  safePaddingPx: number;
}): number {
  if (alignment === 'start') {
    return safePaddingPx;
  }

  return Math.max(safePaddingPx, (viewportWidth - totalWidth) / 2);
}

function resolveScaleForDistance(distance: number): number {
  if (distance < 0 || distance >= DOCK_SCALE_STEPS.length) {
    return 1;
  }

  return DOCK_SCALE_STEPS[distance] ?? 1;
}

function resolveScaleForPointerDistance({
  distance,
  baseSlotPx,
  maxScale,
}: {
  distance: number;
  baseSlotPx: number;
  maxScale: number;
}): number {
  const falloffSlots =
    DOCK_AFFECTED_SIDE_COUNT + DOCK_POINTER_FALLOFF_EXTRA_SLOTS;
  const distanceSlots = distance / baseSlotPx;
  if (distanceSlots > falloffSlots) {
    return 1;
  }

  const intensity =
    0.5 + 0.5 * Math.cos((Math.PI * distanceSlots) / falloffSlots);
  return 1 + (maxScale - 1) * intensity;
}

function resolveSpacingScale(scale: number): number {
  return 1 + (scale - 1) * DOCK_SPACING_SCALE_RATIO;
}

function resolveScales({
  baseCenters,
  baseSlotPx,
  maxScale,
  pointerX,
  resolvedIndex,
}: {
  baseCenters: number[];
  baseSlotPx: number;
  maxScale: number;
  pointerX: number | null;
  resolvedIndex: number | null;
}): number[] {
  return baseCenters.map((center, index) => {
    if (resolvedIndex === null) {
      return 1;
    }

    const distance = Math.abs(index - resolvedIndex);
    if (distance > DOCK_AFFECTED_SIDE_COUNT) {
      return 1;
    }

    const scale =
      pointerX === null
        ? resolveScaleForDistance(distance)
        : resolveScaleForPointerDistance({
            distance: Math.abs(pointerX - center),
            baseSlotPx,
            maxScale,
          });

    return Math.max(1, Math.min(maxScale, scale));
  });
}

function resolveStableWindowWidth({
  baseSlotPx,
  maxScale,
  relativeIndexes,
}: {
  baseSlotPx: number;
  maxScale: number;
  relativeIndexes: number[];
}): number {
  let maxWidth = relativeIndexes.length * baseSlotPx;

  for (let step = 0; step <= DOCK_STABLE_WINDOW_SAMPLE_COUNT; step += 1) {
    const pointerOffset =
      -baseSlotPx / 2 + (baseSlotPx * step) / DOCK_STABLE_WINDOW_SAMPLE_COUNT;
    const width = relativeIndexes.reduce((sum, relativeIndex) => {
      const scale = resolveScaleForPointerDistance({
        distance: Math.abs(relativeIndex * baseSlotPx - pointerOffset),
        baseSlotPx,
        maxScale,
      });

      return sum + baseSlotPx * resolveSpacingScale(scale);
    }, 0);

    maxWidth = Math.max(maxWidth, width);
  }

  return maxWidth;
}

export function computeDockVisualLayout({
  itemCount,
  pointerX,
  resolvedIndex,
  viewportWidth,
  alignment = 'center',
  baseSlotPx = DOCK_BASE_SLOT_PX,
  maxScale = DOCK_MAX_SCALE,
  maxLiftPx = DOCK_MAX_LIFT_PX,
  safePaddingPx = DOCK_SAFE_PADDING_PX,
}: ComputeDockVisualLayoutParams): DockVisualLayout {
  if (itemCount <= 0) {
    return {
      alignment,
      left: safePaddingPx,
      totalWidth: 0,
      baseTotalWidth: 0,
      baseSlotPx,
      items: [],
    };
  }

  const baseTotalWidth = itemCount * baseSlotPx;
  const baseLeft = baselineLeft({
    alignment,
    viewportWidth,
    totalWidth: baseTotalWidth,
    safePaddingPx,
  });
  const baseCenters = Array.from(
    { length: itemCount },
    (_, index) => baseLeft + index * baseSlotPx + baseSlotPx / 2
  );

  const scales = resolveScales({
    baseCenters,
    baseSlotPx,
    maxScale,
    pointerX,
    resolvedIndex,
  });
  const slotWidths = scales.map(
    scale => baseSlotPx * resolveSpacingScale(scale)
  );
  let centers = [...baseCenters];
  let totalWidth = baseTotalWidth;
  let left = baseLeft;

  if (resolvedIndex !== null) {
    const fullAffectedCount = Math.min(
      itemCount,
      DOCK_AFFECTED_SIDE_COUNT * 2 + 1
    );
    const fullRelativeIndexes = Array.from(
      { length: fullAffectedCount },
      (_, index) => index - DOCK_AFFECTED_SIDE_COUNT
    );
    const stableWindowWidth = resolveStableWindowWidth({
      baseSlotPx,
      maxScale,
      relativeIndexes: fullRelativeIndexes,
    });
    const stableTotalWidth =
      baseTotalWidth + stableWindowWidth - fullAffectedCount * baseSlotPx;
    const stableLeft = clamp(
      baselineLeft({
        alignment,
        viewportWidth,
        totalWidth: stableTotalWidth,
        safePaddingPx,
      }),
      safePaddingPx,
      viewportWidth - safePaddingPx - stableTotalWidth
    );
    const stableRight = stableLeft + stableTotalWidth;
    const affectedStart = Math.max(0, resolvedIndex - DOCK_AFFECTED_SIDE_COUNT);
    const affectedEnd = Math.min(
      itemCount - 1,
      resolvedIndex + DOCK_AFFECTED_SIDE_COUNT
    );
    const affectedCount = affectedEnd - affectedStart + 1;
    const relativeIndexes = Array.from(
      { length: affectedCount },
      (_, index) => affectedStart + index - resolvedIndex
    );
    const windowWidth =
      affectedCount === fullAffectedCount
        ? stableWindowWidth
        : resolveStableWindowWidth({
            baseSlotPx,
            maxScale,
            relativeIndexes,
          });
    const isLeftEdgeWindow =
      affectedCount < fullAffectedCount &&
      resolvedIndex < DOCK_AFFECTED_SIDE_COUNT;
    const isRightEdgeWindow =
      affectedCount < fullAffectedCount &&
      resolvedIndex > itemCount - 1 - DOCK_AFFECTED_SIDE_COUNT;

    totalWidth = baseTotalWidth + windowWidth - affectedCount * baseSlotPx;
    left = isLeftEdgeWindow
      ? stableRight - totalWidth
      : clamp(
          stableLeft,
          safePaddingPx,
          viewportWidth - safePaddingPx - totalWidth
        );

    const windowLeft = left + affectedStart * baseSlotPx;
    const windowRight = windowLeft + windowWidth;
    const actualWindowWidth = slotWidths
      .slice(affectedStart, affectedEnd + 1)
      .reduce((sum, width) => sum + width, 0);
    const sequenceLeft = isLeftEdgeWindow
      ? windowRight - actualWindowWidth
      : isRightEdgeWindow
        ? windowLeft
        : windowLeft + (windowWidth - actualWindowWidth) / 2;
    const nextCenters = Array.from({ length: itemCount }, (_, index) => {
      if (index < affectedStart) {
        return left + index * baseSlotPx + baseSlotPx / 2;
      }

      if (index > affectedEnd) {
        return (
          windowRight + (index - affectedEnd - 1) * baseSlotPx + baseSlotPx / 2
        );
      }

      const precedingWidth = slotWidths
        .slice(affectedStart, index)
        .reduce((sum, width) => sum + width, 0);
      return sequenceLeft + precedingWidth + slotWidths[index] / 2;
    });

    centers = nextCenters;
  }

  const items = scales.map((scale, index) => {
    const centerX = centers[index];
    const intensity = Math.max(0, Math.min(1, (scale - 1) / (maxScale - 1)));
    const isMax = resolvedIndex === index;
    const isAffected = scale > 1;
    const glowPx = isMax
      ? Math.min(3, Math.max(0, (scale - 1) * 3))
      : isAffected
        ? Math.min(2.1, Math.max(1.2, 1.1 + intensity * 1.6))
        : 0;
    const glowOpacity = isMax
      ? 0.14
      : isAffected
        ? Math.min(0.13, Math.max(0.1, 0.09 + intensity * 0.07))
        : 0;
    return {
      index,
      centerX,
      localCenterX: centerX - left,
      scale,
      slotWidth: slotWidths[index],
      translateY: isAffected ? -Math.max(0.5, maxLiftPx * intensity) : 0,
      translateX: 0,
      opacity: 1,
      isMax,
      isNear: !isMax && isAffected,
      glowPx,
      glowOpacity,
    };
  });

  return {
    alignment,
    left,
    totalWidth,
    baseTotalWidth,
    baseSlotPx,
    items,
  };
}
