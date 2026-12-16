// DockTimelineDebugOverlay draws geometry guides for local dock debugging.
import * as React from 'react';
import type { DockDebugSnapshot } from './DockTimelineDebug';

interface DockTimelineDebugOverlayProps {
  displayedDebugSnapshot: DockDebugSnapshot | null;
  contentOffsetX: number;
  layoutWidth: number;
  scaleX: number;
}

export function DockTimelineDebugOverlay({
  displayedDebugSnapshot,
  contentOffsetX,
  layoutWidth,
  scaleX,
}: DockTimelineDebugOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div
        className="absolute top-0 h-full border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)]"
        style={{
          left: `${contentOffsetX}px`,
          width: `${layoutWidth}px`,
        }}
      />
      {displayedDebugSnapshot?.markers.map(marker => (
        <React.Fragment key={marker.index}>
          <div
            className="absolute top-0 h-full border-l border-[var(--ui-status-success-border)]"
            style={{
              left: `${marker.localCenterX}px`,
            }}
          />
          <div
            data-testid={`dock-debug-hit-${marker.index}`}
            className="absolute top-2 h-5 border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)]"
            style={{
              left: `${
                contentOffsetX +
                (
                  marker.hitLeft -
                    (displayedDebugSnapshot.scrollRect?.left ?? 0)
                ) /
                  scaleX
              }px`,
              width: `${(marker.hitRight - marker.hitLeft) / scaleX}px`,
            }}
          />
        </React.Fragment>
      ))}
      {displayedDebugSnapshot?.pointerLayoutX !== null &&
        displayedDebugSnapshot?.pointerLayoutX !== undefined && (
          <div
            className="absolute top-0 h-full border-l border-[var(--ui-border)]"
            style={{
              left: `${displayedDebugSnapshot.pointerLayoutX}px`,
            }}
          />
        )}
    </div>
  );
}
