// 中文：用精确留白聚焦当前目标，不给产品内容叠加装饰性描边。
import './productStageSpotlight.css';
import type { StageRect } from './stageCamera';
import { STAGE_HEIGHT, STAGE_WIDTH } from './stageCanvas';

export interface ProductStageSpotlightProps {
  rect: StageRect | null;
}

export function ProductStageSpotlight({ rect }: ProductStageSpotlightProps) {
  if (!rect) return null;

  const left = Math.max(0, rect.x);
  const top = Math.max(0, rect.y);
  const right = Math.min(STAGE_WIDTH, rect.x + rect.width);
  const bottom = Math.min(STAGE_HEIGHT, rect.y + rect.height);
  const regions = [
    { key: 'top', left: 0, top: 0, width: STAGE_WIDTH, height: top },
    { key: 'left', left: 0, top, width: left, height: bottom - top },
    {
      key: 'right',
      left: right,
      top,
      width: STAGE_WIDTH - right,
      height: bottom - top,
    },
    {
      key: 'bottom',
      left: 0,
      top: bottom,
      width: STAGE_WIDTH,
      height: STAGE_HEIGHT - bottom,
    },
  ];
  return (
    <div
      className="marketing-guide-spotlight"
      data-testid="marketing-guide-spotlight"
      data-pointer-events="none"
      aria-hidden="true"
    >
      {regions.map(region => (
        <div
          key={region.key}
          data-mask-region
          style={{
            left: region.left,
            top: region.top,
            width: region.width,
            height: region.height,
          }}
        />
      ))}
    </div>
  );
}
