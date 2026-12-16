import * as React from 'react';
import type { ReplayLoadStatus } from 'renderer/application/types/InterviewReplayTypes';
import { LoadingIndicator } from 'renderer/shared/ui/LoadingIndicator';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import {
  type DockDebugSnapshot,
  DockTimelineDebugPanel,
  toDebugRect,
} from './dockTimeline/DockTimelineDebug';
import { DockTimelineDebugOverlay } from './dockTimeline/DockTimelineDebugOverlay';
import { DockTimelineEdgeFade } from './dockTimeline/DockTimelineEdgeFade';
import { DockTimelineMarkers } from './dockTimeline/DockTimelineMarkers';
import { DockTimelineTooltip } from './dockTimeline/DockTimelineTooltip';
import type {
  DockNodeVariant,
  DockOrientation,
  DockTimelineItem,
} from './dockTimeline/DockTimelineTypes';
import { useDockTimelineDebugState } from './dockTimeline/useDockTimelineDebugState';
import { useDockTimelineLayoutMetrics } from './dockTimeline/useDockTimelineLayoutMetrics';
import { useDockTimelineScroll } from './dockTimeline/useDockTimelineScroll';
import {
  type DockMarkerRect,
  resolveDockHoverIndex,
} from './dockTimeline/utils/dockHover';
import {
  DOCK_BASE_SLOT_PX,
  DOCK_SAFE_PADDING_PX,
  type DockAlignment,
  computeDockVisualLayout,
} from './dockTimeline/utils/dockLayout';

export type { DockNodeVariant, DockOrientation };

const DOCK_SCROLL_OVERFLOW_TOLERANCE_PX = 2;

export interface DockTimelineTooltipText {
  format: (index: number, preview?: string, item?: DockTimelineItem) => string;
}

export interface DockTimelineProps {
  activeCardIndex: number;
  cardCount: number;
  totalCount: number;
  isSingleCard: boolean;
  timelineItems: DockTimelineItem[];
  onSelectCardIndex: (index: number) => void;
  onLoadMoreCards?: () => void;
  timelineLabel: string;
  timelinePositionLabel: string;
  tooltipText?: DockTimelineTooltipText;
  cardsStatus?: ReplayLoadStatus;
  dockAlignment?: DockAlignment;
  nodeVariant?: DockNodeVariant;
  orientation?: DockOrientation;
  edgeFade?: boolean;
}

export function DockTimeline({
  activeCardIndex,
  cardCount,
  totalCount,
  isSingleCard,
  timelineItems,
  onSelectCardIndex,
  onLoadMoreCards,
  timelineLabel,
  timelinePositionLabel,
  tooltipText,
  cardsStatus,
  dockAlignment = 'center',
  nodeVariant = 'dot',
  orientation = 'horizontal',
  edgeFade = true,
}: DockTimelineProps) {
  const isVertical = orientation === 'vertical';
  const [hoverState, setHoverState] = React.useState<{
    resolvedIndex: number | null;
    pointerX: number | null;
  }>({
    resolvedIndex: null,
    pointerX: null,
  });
  const hoverStateRef = React.useRef(hoverState);
  const [tooltipState, setTooltipState] = React.useState<{
    visible: boolean;
    text: string;
    x: number;
    y: number;
  }>({
    visible: false,
    text: '',
    x: 0,
    y: 0,
  });
  const {
    copiedDebugText,
    debugEnabled,
    displayedDebugSnapshot,
    frozenDebugSnapshot,
    handleClearFrozenDebugSnapshot,
    handleCopyDebugSnapshot,
    handleFreezeDebugSnapshot,
    setLiveDebugSnapshot,
  } = useDockTimelineDebugState();
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const positionLabelRef = React.useRef<HTMLSpanElement>(null);
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  const timelineItemsRef = React.useRef(timelineItems);
  React.useLayoutEffect(() => {
    timelineItemsRef.current = timelineItems;
  });

  const hasMore = totalCount > cardCount;
  const contentExtentPx =
    cardCount * DOCK_BASE_SLOT_PX + DOCK_SAFE_PADDING_PX * 2;
  const [shouldAllowScroll, setShouldAllowScroll] = React.useState(hasMore);

  const {
    handleLoadMoreScroll,
    scrollActiveCardIntoView,
    scrollOverflow,
    updateScrollOverflow,
  } = useDockTimelineScroll({
    activeCardIndex,
    cardCount,
    edgeFade,
    hasMore,
    isVertical,
    onLoadMoreCards,
    scrollRef,
    sentinelRef,
    shouldAllowScroll,
  });

  const {
    contentStyle,
    layoutMetrics,
    resolveLayoutMetrics,
    setLayoutMetrics,
  } = useDockTimelineLayoutMetrics({
    cardCount,
    contentExtentPx,
    contentRef,
    debugEnabled,
    hasMore,
    isVertical,
    positionLabelRef,
    scrollRef,
    shouldAllowScroll,
    updateScrollOverflow,
  });

  React.useLayoutEffect(() => {
    const needsGeometryScroll =
      layoutMetrics.width > 1 &&
      contentExtentPx > layoutMetrics.width + DOCK_SCROLL_OVERFLOW_TOLERANCE_PX;
    const nextShouldAllowScroll = hasMore || needsGeometryScroll;
    setShouldAllowScroll(prev =>
      prev === nextShouldAllowScroll ? prev : nextShouldAllowScroll
    );
  }, [contentExtentPx, hasMore, layoutMetrics.width]);

  const collectBaselineMarkerRects = React.useCallback(
    (
      visibleRect: DOMRect,
      visibleLayoutWidth: number,
      scaleX: number,
      contentOffsetX: number
    ): DockMarkerRect[] => {
      const layout = computeDockVisualLayout({
        itemCount: cardCount,
        pointerX: null,
        resolvedIndex: null,
        viewportWidth: visibleLayoutWidth,
        alignment: dockAlignment,
      });

      const visibleStart = isVertical ? visibleRect.top : visibleRect.left;
      return layout.items.map(item => ({
        left:
          visibleStart +
          (item.centerX - contentOffsetX - layout.baseSlotPx / 2) * scaleX,
        right:
          visibleStart +
          (item.centerX - contentOffsetX + layout.baseSlotPx / 2) * scaleX,
        width: layout.baseSlotPx * scaleX,
      }));
    },
    [cardCount, dockAlignment, isVertical]
  );

  const handleMouseMove = React.useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (
        !scrollRef.current ||
        !contentRef.current ||
        isSingleCard ||
        cardCount === 0
      ) {
        return;
      }
      const measuredContentRect = contentRef.current.getBoundingClientRect();
      const scrollRect = scrollRef.current.getBoundingClientRect();
      const visibleRect =
        scrollRect.width > 0 ? scrollRect : measuredContentRect;
      const nextLayoutMetrics = resolveLayoutMetrics(visibleRect);
      setLayoutMetrics(prev =>
        prev.width === nextLayoutMetrics.width &&
        prev.contentOffsetX === nextLayoutMetrics.contentOffsetX &&
        prev.scaleX === nextLayoutMetrics.scaleX
          ? prev
          : nextLayoutMetrics
      );
      const markerRects = collectBaselineMarkerRects(
        visibleRect,
        nextLayoutMetrics.width,
        nextLayoutMetrics.scaleX,
        nextLayoutMetrics.contentOffsetX
      );
      const resolvedIndex = resolveDockHoverIndex({
        pointerX: isVertical ? e.clientY : e.clientX,
        markerRects,
      });
      const visibleStart = isVertical ? visibleRect.top : visibleRect.left;
      const pointerX =
        ((isVertical ? e.clientY : e.clientX) - visibleStart) /
          nextLayoutMetrics.scaleX +
        nextLayoutMetrics.contentOffsetX;
      const nextHoverState = {
        resolvedIndex,
        pointerX: resolvedIndex === null ? null : pointerX,
      };
      if (debugEnabled) {
        const nextVisualLayout = computeDockVisualLayout({
          itemCount: timelineItemsRef.current.length,
          pointerX: nextHoverState.pointerX,
          resolvedIndex: nextHoverState.resolvedIndex,
          viewportWidth: nextLayoutMetrics.width,
          alignment: dockAlignment,
        });
        const overflowX = window.getComputedStyle(scrollRef.current).overflowX;
        const positionLabelRect =
          positionLabelRef.current?.getBoundingClientRect() ?? null;
        const sentinelRect =
          sentinelRef.current?.getBoundingClientRect() ?? null;
        const nextDebugSnapshot: DockDebugSnapshot = {
          mode: 'live',
          cardCount,
          totalCount,
          hasMore,
          activeCardIndex,
          resolvedIndex,
          pointerClientX: e.clientX,
          pointerLayoutX: nextHoverState.pointerX,
          scrollLeft: scrollRef.current.scrollLeft,
          scrollClientWidth: scrollRef.current.clientWidth,
          scrollScrollWidth: scrollRef.current.scrollWidth,
          scrollOverflowX: overflowX,
          layoutWidth: nextLayoutMetrics.width,
          contentOffsetX: nextLayoutMetrics.contentOffsetX,
          scrollRect: toDebugRect(scrollRect),
          contentRect: toDebugRect(measuredContentRect),
          sentinelRect: toDebugRect(sentinelRect),
          positionLabelText: positionLabelRef.current?.textContent ?? '',
          positionLabelRect: toDebugRect(positionLabelRect),
          markers: nextVisualLayout.items.map((item, index) => {
            const marker = scrollRef.current?.querySelector(
              `[data-testid="dock-timeline-marker-${index}"]`
            );
            const markerRect =
              marker instanceof HTMLElement
                ? marker.getBoundingClientRect()
                : null;
            const clientCenterX =
              visibleStart +
              (item.centerX - nextLayoutMetrics.contentOffsetX) *
                nextLayoutMetrics.scaleX;
            const domCenterX = markerRect
              ? markerRect.left + markerRect.width / 2
              : null;
            return {
              index,
              localCenterX: item.centerX,
              clientCenterX,
              domCenterX,
              domDeltaX:
                domCenterX === null ? null : domCenterX - clientCenterX,
              scale: item.scale,
              hitLeft: markerRects[index]?.left ?? 0,
              hitRight: markerRects[index]?.right ?? 0,
            };
          }),
        };
        setLiveDebugSnapshot(nextDebugSnapshot);
      }
      hoverStateRef.current = nextHoverState;
      setHoverState(prev =>
        prev.resolvedIndex === nextHoverState.resolvedIndex &&
        prev.pointerX === nextHoverState.pointerX
          ? prev
          : nextHoverState
      );

      if (resolvedIndex === null) {
        setTooltipState(prev => ({ ...prev, visible: false }));
        return;
      }

      const item = timelineItemsRef.current[resolvedIndex];
      if (item) {
        setTooltipState({
          visible: true,
          text: tooltipText
            ? tooltipText.format(resolvedIndex, item.questionPreview, item)
            : `Q${item.absoluteIndex}${item.questionPreview ? ` · ${item.questionPreview}` : ''}`,
          x: e.clientX,
          y: e.clientY,
        });
      }
    },
    [
      cardCount,
      collectBaselineMarkerRects,
      debugEnabled,
      dockAlignment,
      hasMore,
      isVertical,
      isSingleCard,
      resolveLayoutMetrics,
      setLiveDebugSnapshot,
      tooltipText,
      totalCount,
      activeCardIndex,
    ]
  );

  const handleMouseLeave = React.useCallback(() => {
    const emptyHoverState = { resolvedIndex: null, pointerX: null };
    hoverStateRef.current = emptyHoverState;
    setHoverState(emptyHoverState);
    setTooltipState(prev => ({ ...prev, visible: false }));
    scrollActiveCardIntoView();
  }, [scrollActiveCardIntoView]);

  const selectCardIndex = React.useCallback(
    (index: number | null) => {
      if (isSingleCard || index === null) {
        return;
      }
      onSelectCardIndex(index);
    },
    [isSingleCard, onSelectCardIndex]
  );

  const handleTrackClick = React.useCallback(() => {
    selectCardIndex(hoverStateRef.current.resolvedIndex);
  }, [selectCardIndex]);

  const isEmpty = cardCount === 0;
  const activeAbsoluteIndex = isEmpty
    ? 0
    : (timelineItems[activeCardIndex]?.absoluteIndex ?? activeCardIndex + 1);
  const displayTotal = totalCount > 0 ? totalCount : cardCount;
  const visualLayout = computeDockVisualLayout({
    itemCount: timelineItems.length,
    pointerX: hoverState.pointerX,
    resolvedIndex: hoverState.resolvedIndex,
    viewportWidth: layoutMetrics.width,
    alignment: dockAlignment,
  });
  const scrollClassName = [
    'h-full overflow-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    isVertical
      ? shouldAllowScroll
        ? 'overflow-y-auto overflow-x-hidden'
        : 'overflow-y-hidden overflow-x-hidden'
      : shouldAllowScroll
        ? 'overflow-x-auto overflow-y-hidden'
        : 'overflow-x-hidden overflow-y-hidden',
  ].join(' ');
  const progressPercent = `${
    (activeCardIndex / Math.max(cardCount - 1, 1)) * 100
  }%`;

  return (
    <div
      data-testid="dock-timeline"
      data-orientation={orientation}
      className={[
        'relative',
        isVertical
          ? 'h-2/3 min-h-64 max-h-full w-12 shrink-0 px-1 py-1'
          : 'mb-1 h-10 shrink-0 px-1',
      ].join(' ')}
      style={
        debugEnabled
          ? { outline: '1px solid var(--ui-status-error)' }
          : undefined
      }
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Marker buttons keep native keyboard selection; this container only reconciles overlapped pointer clicks. */}
      <div
        ref={scrollRef}
        data-testid="dock-timeline-scroll"
        className={scrollClassName}
        style={
          debugEnabled
            ? { outline: '1px solid var(--ui-status-warning)' }
            : undefined
        }
        onScroll={handleLoadMoreScroll}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleTrackClick}
        aria-label={timelineLabel}
      >
        <div ref={contentRef} className="h-full relative" style={contentStyle}>
          {debugEnabled && (
            <DockTimelineDebugOverlay
              contentOffsetX={layoutMetrics.contentOffsetX}
              displayedDebugSnapshot={displayedDebugSnapshot}
              layoutWidth={layoutMetrics.width}
              scaleX={layoutMetrics.scaleX}
            />
          )}
          {hasMore && (
            <div
              ref={sentinelRef}
              data-testid="dock-timeline-sentinel"
              className="absolute left-0 top-0 w-[1px] h-full pointer-events-none"
            />
          )}
          <div
            data-testid="card-timeline-track"
            className={[
              'pointer-events-none absolute rounded-full bg-[var(--ui-surface-raised)]',
              isVertical
                ? 'inset-y-1 left-1/2 w-[2px] -translate-x-1/2'
                : 'inset-x-1 top-1/2 h-[2px] -translate-y-1/2',
            ].join(' ')}
          />
          <div
            className={[
              'pointer-events-none absolute rounded-full bg-[var(--ui-surface-raised)]',
              isVertical
                ? 'left-1/2 top-1 w-[2px] -translate-x-1/2'
                : 'left-1 top-1/2 h-[2px] -translate-y-1/2',
            ].join(' ')}
            style={{
              [isVertical ? 'height' : 'width']: progressPercent,
            }}
          />
          <div className="pointer-events-none relative h-full">
            {cardsStatus === 'loadingMore' && (
              <LoadingIndicator
                variant="shimmer"
                size="sm"
                count={5}
                shape="circle"
                orientation="horizontal"
              />
            )}
            <DockTimelineMarkers
              activeCardIndex={activeCardIndex}
              isVertical={isVertical}
              nodeVariant={nodeVariant}
              onSelectMarker={index => {
                selectCardIndex(hoverStateRef.current.resolvedIndex ?? index);
              }}
              timelineItems={timelineItems}
              visualLayout={visualLayout}
            />
          </div>
          <DockTimelineTooltip
            visible={tooltipState.visible}
            text={tooltipState.text}
            x={tooltipState.x}
            y={tooltipState.y}
          />
        </div>
      </div>
      {edgeFade && shouldAllowScroll && scrollOverflow.canScrollStart ? (
        <DockTimelineEdgeFade edge="start" orientation={orientation} />
      ) : null}
      {edgeFade && shouldAllowScroll && scrollOverflow.canScrollEnd ? (
        <DockTimelineEdgeFade edge="end" orientation={orientation} />
      ) : null}
      {debugEnabled && (
        <DockTimelineDebugPanel
          copiedDebugText={copiedDebugText}
          displayedDebugSnapshot={displayedDebugSnapshot}
          frozenDebugSnapshot={frozenDebugSnapshot}
          onClearFrozenDebugSnapshot={handleClearFrozenDebugSnapshot}
          onCopyDebugSnapshot={handleCopyDebugSnapshot}
          onFreezeDebugSnapshot={handleFreezeDebugSnapshot}
        />
      )}
      {/* Position text: pinned to the right edge, outside the scroll area */}
      <span
        ref={positionLabelRef}
        data-testid="dock-timeline-position"
        className={[
          'pointer-events-none absolute whitespace-nowrap text-[length:var(--ui-font-size-10px)] font-medium',
          isVertical
            ? 'left-1/2 -top-5 -translate-x-1/2'
            : 'right-4 top-1/2 -translate-y-1/2',
          UI_SURFACE.textSecondary,
        ].join(' ')}
      >
        {timelinePositionLabel
          .replace('{current}', String(activeAbsoluteIndex))
          .replace('{total}', String(displayTotal))}
      </span>
    </div>
  );
}
