// DockTimelineMarkers renders dock nodes and the current-node marker.
import type * as React from 'react';
import type {
  DockNodeVariant,
  DockTimelineItem,
  TimelineStatus,
} from './DockTimelineTypes';
import type { DockVisualLayout } from './utils/dockLayout';

const NODE_STATUS_CLASS: Record<TimelineStatus, string> = {
  idle: 'bg-[var(--ui-surface-raised)] ring-[var(--ui-border)]',
  done: 'bg-[var(--ui-status-success)] ring-[var(--ui-status-success-border)]',
  generating:
    'bg-[var(--ui-status-info)] ring-[var(--ui-status-info-border)] dock-breathe',
  partial:
    'bg-[var(--ui-status-warning)] ring-[var(--ui-status-warning-border)]',
  error: 'bg-[var(--ui-status-error)] ring-[var(--ui-status-error-border)]',
};

const DEFAULT_HIT = 'h-5 w-5 -mx-[7px]';
const DOT_DEFAULT = 'h-2 w-2';
const CURRENT_HIT = 'h-6 w-6 -mx-[6px]';
const DOT_CURRENT = DOT_DEFAULT;
const BAR_HORIZONTAL = 'h-3 w-1';
const BAR_VERTICAL = 'h-1 w-3';

interface DockTimelineMarkersProps {
  activeCardIndex: number;
  isVertical: boolean;
  nodeVariant: DockNodeVariant;
  timelineItems: DockTimelineItem[];
  visualLayout: DockVisualLayout;
  onSelectMarker: (index: number) => void;
}

export function DockTimelineMarkers({
  activeCardIndex,
  isVertical,
  nodeVariant,
  timelineItems,
  visualLayout,
  onSelectMarker,
}: DockTimelineMarkersProps) {
  const markerShapeClass =
    nodeVariant === 'bar'
      ? isVertical
        ? BAR_VERTICAL
        : BAR_HORIZONTAL
      : DOT_DEFAULT;
  const currentMarkerShapeClass =
    nodeVariant === 'bar'
      ? isVertical
        ? BAR_VERTICAL
        : BAR_HORIZONTAL
      : DOT_CURRENT;
  const currentIndicatorClass =
    isVertical && nodeVariant === 'bar'
      ? 'pointer-events-none absolute right-full top-1/2 mr-1 h-3 w-[2px] -translate-y-1/2 rounded-full bg-[var(--ui-action)] shadow-[0_0_6px_var(--ui-selected-border)]'
      : 'pointer-events-none absolute left-1/2 top-1/2 mt-[9px] h-[2px] w-3 -translate-x-1/2 rounded-full bg-[var(--ui-action)] shadow-[0_0_6px_var(--ui-selected-border)]';

  return (
    <>
      {timelineItems.map((item, index) => {
        const visualState = visualLayout.items[index];
        if (!visualState) {
          return null;
        }
        const isCurrent = index === activeCardIndex;

        return (
          <span
            key={item.cardId}
            data-testid={`dock-marker-wrapper-${index}`}
            className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
            style={{
              ...(isVertical
                ? {
                    top: `${visualState?.centerX ?? 0}px`,
                    left: '50%',
                  }
                : {
                    left: `${visualState?.centerX ?? 0}px`,
                  }),
            }}
          >
            <button
              type="button"
              data-testid={`dock-timeline-marker-${index}`}
              className={[
                'pointer-events-auto relative cursor-pointer rounded-full flex items-center justify-center bg-transparent',
                'transition-transform duration-100 ease-out will-change-transform',
                isCurrent ? CURRENT_HIT : DEFAULT_HIT,
              ].join(' ')}
              style={
                {
                  transform: `translateX(${visualState.translateX}px) translateY(${visualState.translateY}px) scale(${visualState.scale})`,
                  transformOrigin: 'center center',
                  '--dock-node-opacity': String(visualState.opacity),
                  '--dock-node-glow': `${visualState.glowPx}px`,
                  '--dock-node-glow-opacity': String(visualState.glowOpacity),
                } as React.CSSProperties
              }
              onClick={event => {
                event.stopPropagation();
                onSelectMarker(index);
              }}
              aria-label={`Select question ${item.absoluteIndex}`}
            >
              <span
                data-testid={`dock-marker-shape-${index}`}
                className={[
                  'rounded-full ring-2',
                  NODE_STATUS_CLASS[item.status],
                  isCurrent ? currentMarkerShapeClass : markerShapeClass,
                ].join(' ')}
                style={{
                  opacity: 'var(--dock-node-opacity)',
                  boxShadow:
                    visualState.glowPx > 0
                      ? '0 0 0 var(--dock-node-glow) color-mix(in srgb, var(--ui-status-info) calc(var(--dock-node-glow-opacity) * 100%), transparent)'
                      : undefined,
                }}
              />
              {isCurrent ? (
                <span
                  data-testid={`dock-current-indicator-${index}`}
                  className={currentIndicatorClass}
                />
              ) : null}
            </button>
          </span>
        );
      })}
    </>
  );
}
