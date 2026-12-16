// DockTimelineEdgeFade renders scroll overflow affordances at dock edges.
import type { DockOrientation } from './DockTimelineTypes';

interface DockTimelineEdgeFadeProps {
  edge: 'start' | 'end';
  orientation: DockOrientation;
}

export function DockTimelineEdgeFade({
  edge,
  orientation,
}: DockTimelineEdgeFadeProps) {
  const isVertical = orientation === 'vertical';
  const testId =
    edge === 'start' ? 'dock-edge-fade-start' : 'dock-edge-fade-end';
  const className =
    edge === 'start'
      ? isVertical
        ? 'inset-x-1 top-0 h-6 bg-gradient-to-b from-[var(--ui-surface-card)] via-[color-mix(in_srgb,var(--ui-surface-card)_50%,transparent)] to-transparent backdrop-blur-[1px]'
        : 'inset-y-1 left-0 w-6 bg-gradient-to-r from-[var(--ui-surface-card)] via-[color-mix(in_srgb,var(--ui-surface-card)_50%,transparent)] to-transparent backdrop-blur-[1px]'
      : isVertical
        ? 'inset-x-1 bottom-0 h-6 bg-gradient-to-t from-[var(--ui-surface-card)] via-[color-mix(in_srgb,var(--ui-surface-card)_50%,transparent)] to-transparent backdrop-blur-[1px]'
        : 'inset-y-1 right-0 w-6 bg-gradient-to-l from-[var(--ui-surface-card)] via-[color-mix(in_srgb,var(--ui-surface-card)_50%,transparent)] to-transparent backdrop-blur-[1px]';

  return (
    <div
      data-testid={testId}
      className={['pointer-events-none absolute z-30', className].join(' ')}
    />
  );
}
