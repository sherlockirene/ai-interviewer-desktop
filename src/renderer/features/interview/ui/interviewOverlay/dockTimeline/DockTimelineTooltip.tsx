import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export interface DockTimelineTooltipProps {
  visible: boolean;
  text: string;
  x: number;
  y: number;
}

const MAX_TOOLTIP_LENGTH = 40;
const VIEWPORT_PADDING = 8;
const VERTICAL_GAP = 10;

export function DockTimelineTooltip({
  visible,
  text,
  x,
  y,
}: DockTimelineTooltipProps) {
  const displayText =
    text.length > MAX_TOOLTIP_LENGTH
      ? `${text.slice(0, MAX_TOOLTIP_LENGTH)}…`
      : text;
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState({
    left: x,
    top: Math.max(VIEWPORT_PADDING, y - 30),
  });

  useLayoutEffect(() => {
    if (!visible) {
      return;
    }
    const tooltip = tooltipRef.current;
    if (!tooltip) {
      return;
    }
    const rect = tooltip.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let nextLeft = x;
    let nextTop = y - rect.height - VERTICAL_GAP;

    const halfWidth = rect.width / 2;
    const minLeft = VIEWPORT_PADDING + halfWidth;
    const maxLeft = viewportWidth - VIEWPORT_PADDING - halfWidth;
    if (nextLeft < minLeft) {
      nextLeft = minLeft;
    }
    if (nextLeft > maxLeft) {
      nextLeft = maxLeft;
    }

    if (nextTop < VIEWPORT_PADDING) {
      nextTop = y + VERTICAL_GAP;
    }
    const maxTop = viewportHeight - VIEWPORT_PADDING - rect.height;
    if (nextTop > maxTop) {
      nextTop = maxTop;
    }

    setPosition(prev => {
      if (prev.left === nextLeft && prev.top === nextTop) {
        return prev;
      }
      return { left: nextLeft, top: nextTop };
    });
  }, [displayText, x, y, visible]);

  if (!visible) {
    return null;
  }

  return createPortal(
    <div
      ref={tooltipRef}
      data-testid="dock-timeline-tooltip"
      className={[
        'pointer-events-none fixed z-50 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-[length:var(--ui-font-size-11px)] font-medium',
        UI_SURFACE.surface2,
        UI_SURFACE.ring,
        UI_SURFACE.textSecondary,
      ].join(' ')}
      style={{
        left: `${position.left}px`,
        top: `${position.top}px`,
      }}
    >
      {displayText}
    </div>,
    document.body
  );
}
