// useDockTimelineScroll owns scroll effects, overflow state, and load-more triggers.
import * as React from 'react';

interface UseDockTimelineScrollParams {
  activeCardIndex: number;
  cardCount: number;
  edgeFade: boolean;
  hasMore: boolean;
  isVertical: boolean;
  onLoadMoreCards?: () => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  sentinelRef: React.RefObject<HTMLDivElement | null>;
  shouldAllowScroll: boolean;
}

const LOAD_MORE_COOLDOWN_MS = 1500;
const SCROLL_OVERFLOW_TOLERANCE_PX = 2;

export function useDockTimelineScroll({
  activeCardIndex,
  cardCount,
  edgeFade,
  hasMore,
  isVertical,
  onLoadMoreCards,
  scrollRef,
  sentinelRef,
  shouldAllowScroll,
}: UseDockTimelineScrollParams) {
  const [scrollOverflow, setScrollOverflow] = React.useState({
    canScrollStart: false,
    canScrollEnd: false,
  });
  const lastLoadMoreTimeRef = React.useRef(0);
  const userScrollVersionRef = React.useRef(0);

  const updateScrollOverflow = React.useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll || !edgeFade || !shouldAllowScroll) {
      setScrollOverflow({ canScrollStart: false, canScrollEnd: false });
      return;
    }

    const scrollOffset = isVertical ? scroll.scrollTop : scroll.scrollLeft;
    const scrollSize = isVertical ? scroll.scrollHeight : scroll.scrollWidth;
    const clientSize = isVertical ? scroll.clientHeight : scroll.clientWidth;
    const maxScroll = Math.max(0, scrollSize - clientSize);
    if (maxScroll <= SCROLL_OVERFLOW_TOLERANCE_PX) {
      setScrollOverflow({ canScrollStart: false, canScrollEnd: false });
      return;
    }
    const nextOverflow = {
      canScrollStart: scrollOffset > SCROLL_OVERFLOW_TOLERANCE_PX,
      canScrollEnd: scrollOffset < maxScroll - SCROLL_OVERFLOW_TOLERANCE_PX,
    };
    setScrollOverflow(prev =>
      prev.canScrollStart === nextOverflow.canScrollStart &&
      prev.canScrollEnd === nextOverflow.canScrollEnd
        ? prev
        : nextOverflow
    );
  }, [edgeFade, isVertical, scrollRef, shouldAllowScroll]);

  const scrollActiveCardIntoView = React.useCallback(() => {
    if (!shouldAllowScroll || !scrollRef.current) {
      return;
    }
    const container = scrollRef.current;
    const activeMarker = container.querySelector(
      `[data-testid="dock-timeline-marker-${activeCardIndex}"]`
    );
    if (!activeMarker) return;
    const markerRect = activeMarker.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const markerCenter = isVertical
      ? markerRect.top + markerRect.height / 2
      : markerRect.left + markerRect.width / 2;
    const containerCenter = isVertical
      ? containerRect.top + containerRect.height / 2
      : containerRect.left + containerRect.width / 2;
    const delta = markerCenter - containerCenter;
    if (isVertical) {
      container.scrollTop += delta;
    } else {
      container.scrollLeft += delta;
    }
    updateScrollOverflow();
  }, [
    activeCardIndex,
    isVertical,
    scrollRef,
    shouldAllowScroll,
    updateScrollOverflow,
  ]);

  // Uses scroll offsets instead of scrollIntoView to avoid scrolling ancestor
  // vertical containers such as main-shell-content-scroll.
  React.useEffect(() => {
    if (!shouldAllowScroll || !scrollRef.current) {
      return;
    }
    const scheduledUserScrollVersion = userScrollVersionRef.current;
    const timer = setTimeout(() => {
      if (userScrollVersionRef.current !== scheduledUserScrollVersion) {
        return;
      }
      scrollActiveCardIntoView();
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, [scrollActiveCardIntoView, scrollRef, shouldAllowScroll]);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        userScrollVersionRef.current += 1;
        if (isVertical) {
          el.scrollTop += e.deltaY * 1.2;
        } else {
          el.scrollLeft += e.deltaY * 1.2;
        }
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isVertical, scrollRef]);

  React.useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollRef.current;
    if (!hasMore || !onLoadMoreCards || !sentinel || !root) return;

    const observer = new IntersectionObserver(
      entries => {
        const entry = entries[0];
        if (
          entry?.isIntersecting &&
          Date.now() - lastLoadMoreTimeRef.current > LOAD_MORE_COOLDOWN_MS
        ) {
          lastLoadMoreTimeRef.current = Date.now();
          onLoadMoreCards();
        }
      },
      { root, threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, onLoadMoreCards, scrollRef, sentinelRef]);

  const handleLoadMoreScroll = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    userScrollVersionRef.current += 1;
    updateScrollOverflow();
    if (!onLoadMoreCards || cardCount === 0) {
      return;
    }
    const distanceToStart = isVertical ? el.scrollTop : el.scrollLeft;
    if (
      distanceToStart < 40 &&
      Date.now() - lastLoadMoreTimeRef.current > LOAD_MORE_COOLDOWN_MS
    ) {
      lastLoadMoreTimeRef.current = Date.now();
      onLoadMoreCards();
    }
  }, [cardCount, isVertical, onLoadMoreCards, scrollRef, updateScrollOverflow]);

  return {
    handleLoadMoreScroll,
    scrollActiveCardIntoView,
    scrollOverflow,
    updateScrollOverflow,
  };
}
