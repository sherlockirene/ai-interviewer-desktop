// useDockTimelineLayoutMetrics derives visible dock geometry and content size.
import * as React from 'react';

const DOCK_TRAILING_LABEL_GAP_PX = 8;

interface UseDockTimelineLayoutMetricsParams {
  cardCount: number;
  contentExtentPx: number;
  contentRef: React.RefObject<HTMLDivElement | null>;
  debugEnabled: boolean;
  hasMore: boolean;
  isVertical: boolean;
  positionLabelRef: React.RefObject<HTMLSpanElement | null>;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  shouldAllowScroll: boolean;
  updateScrollOverflow: () => void;
}

function resolveTrailingPositionReserve({
  visibleRect,
  labelRect,
}: {
  visibleRect: DOMRect;
  labelRect: DOMRect | null;
}): number {
  if (!labelRect || labelRect.width <= 0) {
    return 0;
  }
  if (
    labelRect.right <= visibleRect.left ||
    labelRect.left >= visibleRect.right
  ) {
    return 0;
  }

  return Math.max(
    0,
    visibleRect.right - labelRect.left + DOCK_TRAILING_LABEL_GAP_PX
  );
}

export function useDockTimelineLayoutMetrics({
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
}: UseDockTimelineLayoutMetricsParams) {
  const [layoutMetrics, setLayoutMetrics] = React.useState({
    width: 1,
    contentOffsetX: 0,
    scaleX: 1,
  });

  const resolveLayoutMetrics = React.useCallback(
    (visibleRect: DOMRect) => {
      const scroll = scrollRef.current;
      const visiblePrimarySize = isVertical
        ? visibleRect.height
        : visibleRect.width;
      const clientPrimarySize =
        scroll && (isVertical ? scroll.clientHeight : scroll.clientWidth) > 0
          ? isVertical
            ? scroll.clientHeight
            : scroll.clientWidth
          : visiblePrimarySize;
      const scaleX =
        scroll && clientPrimarySize > 0 && visiblePrimarySize > 0
          ? visiblePrimarySize / clientPrimarySize
          : 1;
      const visibleCssWidth = clientPrimarySize;
      const trailingReserve = isVertical
        ? 0
        : resolveTrailingPositionReserve({
            visibleRect,
            labelRect:
              positionLabelRef.current?.getBoundingClientRect() ?? null,
          }) / scaleX;

      return {
        width: Math.max(1, visibleCssWidth - trailingReserve),
        contentOffsetX: shouldAllowScroll
          ? isVertical
            ? (scrollRef.current?.scrollTop ?? 0)
            : (scrollRef.current?.scrollLeft ?? 0)
          : 0,
        scaleX,
      };
    },
    [isVertical, positionLabelRef, scrollRef, shouldAllowScroll]
  );

  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) {
      return;
    }
    const scrollRect = scrollRef.current?.getBoundingClientRect();
    const width =
      scrollRect && scrollRect.width > 0
        ? resolveLayoutMetrics(scrollRect).width
        : Math.max(1, content.getBoundingClientRect().width);
    setLayoutMetrics({
      width,
      contentOffsetX: shouldAllowScroll
        ? isVertical
          ? (scrollRef.current?.scrollTop ?? 0)
          : (scrollRef.current?.scrollLeft ?? 0)
        : 0,
      scaleX:
        scrollRect &&
        (isVertical
          ? scrollRef.current?.clientHeight
          : scrollRef.current?.clientWidth)
          ? (isVertical ? scrollRect.height : scrollRect.width) /
            (isVertical
              ? scrollRef.current?.clientHeight || 1
              : scrollRef.current?.clientWidth || 1)
          : 1,
    });
    updateScrollOverflow();
  }, [
    cardCount,
    contentExtentPx,
    contentRef,
    hasMore,
    isVertical,
    resolveLayoutMetrics,
    scrollRef,
    shouldAllowScroll,
    updateScrollOverflow,
  ]);

  const contentStyle: React.CSSProperties | undefined = shouldAllowScroll
    ? isVertical
      ? {
          minHeight: hasMore ? 'calc(100% + 80px)' : contentExtentPx,
          ...(debugEnabled
            ? { outline: '1px solid var(--ui-status-warning)' }
            : {}),
        }
      : {
          minWidth: hasMore ? 'calc(100% + 80px)' : contentExtentPx,
          ...(debugEnabled
            ? { outline: '1px solid var(--ui-status-warning)' }
            : {}),
        }
    : debugEnabled
      ? { outline: '1px solid var(--ui-status-warning)' }
      : undefined;

  return {
    contentStyle,
    layoutMetrics,
    resolveLayoutMetrics,
    setLayoutMetrics,
  };
}
