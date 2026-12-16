// 中文：将导览说明贴近当前高亮目标，并随舞台尺寸重排。
import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ProductStageGuideCard } from './ProductStageGuideCard';
import type { StageRect } from './stageCamera';
import { getStageGuidePlacement } from './stageGuidePlacement';
import type { StageGuidePlacement } from './stageGuidePlacement';
import type { StageStep } from './stageTimeline';

interface ProductStageGuidePopoverProps {
  viewportRef: RefObject<HTMLDivElement | null>;
  target: StageRect | null;
  step: StageStep;
  action: string;
  durationMs: number;
  timingKey: number;
  cueReady: boolean;
  paused: boolean;
  onTogglePause: () => void;
  onTakeover: () => void;
}

export function ProductStageGuidePopover({
  viewportRef,
  target,
  step,
  action,
  durationMs,
  timingKey,
  cueReady,
  paused,
  onTogglePause,
  onTakeover,
}: ProductStageGuidePopoverProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<StageGuidePlacement | null>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const card = cardRef.current;
    if (!viewport || !card || !target) {
      setPlacement(null);
      return;
    }
    const measure = () => {
      const bounds = viewport.getBoundingClientRect();
      const next = getStageGuidePlacement(
        target,
        {
          left: bounds.left,
          top: bounds.top,
          width: bounds.width,
          height: bounds.height,
        },
        { width: window.innerWidth, height: window.innerHeight },
        {
          width: card.offsetWidth || 340,
          height: card.offsetHeight || 220,
        }
      );
      setPlacement(current =>
        current?.left === next.left &&
        current.top === next.top &&
        current.side === next.side
          ? current
          : next
      );
    };
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);
    observer?.observe(viewport);
    observer?.observe(card);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    measure();
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [target, viewportRef]);

  if (!target) return null;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="ps-guide-overlay" data-guide-overlay>
      <div
        ref={cardRef}
        className="ps-guide-positioner"
        data-placement={placement?.side ?? 'bottom'}
        style={
          placement
            ? {
                left: placement.left,
                top: placement.top,
                visibility: 'visible',
              }
            : { left: '50%', top: '50%', visibility: 'hidden' }
        }
      >
        <ProductStageGuideCard
          step={step}
          action={action}
          durationMs={durationMs}
          timingKey={timingKey}
          cueReady={cueReady}
          paused={paused}
          onTogglePause={onTogglePause}
          onTakeover={onTakeover}
        />
      </div>
    </div>,
    document.body
  );
}
