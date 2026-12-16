// 中文：把应用画布坐标转换为舞台上的贴边讲解卡位置。
import type { StageRect } from './stageCamera';
import { STAGE_WIDTH } from './stageCanvas';

export type StageGuidePlacementSide = 'right' | 'left' | 'bottom' | 'top';

export interface StageGuidePlacement {
  side: StageGuidePlacementSide;
  left: number;
  top: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

interface StageBounds extends ViewportSize {
  left: number;
  top: number;
}

/** 把舞台坐标换算到浏览器视口，再在高亮区域外寻找讲解卡位置。 */
export function getStageGuidePlacement(
  target: StageRect,
  stage: StageBounds,
  viewport: ViewportSize,
  card: ViewportSize,
  gap = 18,
  margin = 16
): StageGuidePlacement {
  const scale = stage.width / STAGE_WIDTH;
  const x = stage.left + target.x * scale;
  const y = stage.top + target.y * scale;
  const right = x + target.width * scale;
  const bottom = y + target.height * scale;
  const targetCenterY = (y + bottom) / 2;
  const targetCenterX = (x + right) / 2;
  const topLimit = viewport.height - card.height - margin;
  const leftLimit = viewport.width - card.width - margin;
  const centeredTop = clamp(targetCenterY - card.height / 2, margin, topLimit);
  const centeredLeft = clamp(targetCenterX - card.width / 2, margin, leftLimit);
  const verticalFits = card.height <= viewport.height - margin * 2;
  const horizontalFits = card.width <= viewport.width - margin * 2;
  const wideTarget = right - x >= viewport.width * 0.55;
  const rightCandidate: StageGuidePlacement | null =
    right + gap + card.width <= viewport.width - margin && verticalFits
      ? { side: 'right', left: right + gap, top: centeredTop }
      : null;
  const leftCandidate: StageGuidePlacement | null =
    x - gap - card.width >= margin && verticalFits
      ? { side: 'left', left: x - gap - card.width, top: centeredTop }
      : null;
  const bottomCandidate: StageGuidePlacement | null =
    bottom + gap + card.height <= viewport.height - margin && horizontalFits
      ? { side: 'bottom', left: centeredLeft, top: bottom + gap }
      : null;
  const topCandidate: StageGuidePlacement | null =
    y - gap - card.height >= margin && horizontalFits
      ? { side: 'top', left: centeredLeft, top: y - gap - card.height }
      : null;
  const candidates: Array<StageGuidePlacement | null> = wideTarget
    ? [topCandidate, bottomCandidate, leftCandidate, rightCandidate]
    : [rightCandidate, leftCandidate, bottomCandidate, topCandidate];
  const fitting = candidates.find(Boolean);
  if (fitting) return fitting;

  const spaces = [
    {
      side: 'right' as const,
      available: viewport.width - right - gap - margin,
    },
    { side: 'left' as const, available: x - gap - margin },
    {
      side: 'bottom' as const,
      available: viewport.height - bottom - gap - margin,
    },
    { side: 'top' as const, available: y - gap - margin },
  ];
  const side = spaces.sort((a, b) => b.available - a.available)[0].side;
  if (side === 'right') return { side, left: right + gap, top: centeredTop };
  if (side === 'left')
    return {
      side,
      left: Math.max(margin, x - gap - card.width),
      top: centeredTop,
    };
  if (side === 'bottom')
    return { side, left: centeredLeft, top: Math.min(bottom + gap, topLimit) };
  return {
    side,
    left: centeredLeft,
    top: Math.max(margin, y - gap - card.height),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
