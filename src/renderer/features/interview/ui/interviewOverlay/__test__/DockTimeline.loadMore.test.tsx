// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DockTimeline } from '../DockTimeline';
import {
  defaultProps,
  fireIntersection,
  mockObserve,
  MockIntersectionObserver,
  mountedRoots,
  setupIntersectionObserverMock,
} from './DockTimeline.testUtils';

describe('DockTimeline load more', () => {
  describe('loadMore with IntersectionObserver', () => {
    beforeEach(() => {
      setupIntersectionObserverMock();
    });

    const manyItems = Array.from({ length: 25 }, (_, i) => ({
      cardId: `card-${i}`,
      absoluteIndex: i + 51,
      status: 'done' as const,
    }));

    it('renders a sentinel element when hasMore (totalCount > cardCount)', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={24}
            cardCount={25}
            totalCount={100}
            isSingleCard={false}
            timelineItems={manyItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
          />
        );
      });

      const sentinel = container.querySelector(
        '[data-testid="dock-timeline-sentinel"]'
      );
      expect(sentinel).not.toBeNull();
    });

    it('does NOT render sentinel when totalCount equals cardCount', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={24}
            cardCount={25}
            totalCount={25}
            isSingleCard={false}
            timelineItems={manyItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
          />
        );
      });

      const sentinel = container.querySelector(
        '[data-testid="dock-timeline-sentinel"]'
      );
      expect(sentinel).toBeNull();
    });

    it('creates IntersectionObserver observing the sentinel when hasMore', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={24}
            cardCount={25}
            totalCount={100}
            isSingleCard={false}
            timelineItems={manyItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
          />
        );
      });

      expect(MockIntersectionObserver).toHaveBeenCalled();
      expect(mockObserve).toHaveBeenCalled();
      const observedElement = mockObserve.mock.calls[0]?.[0];
      expect(observedElement).not.toBeNull();
      expect(
        observedElement?.getAttribute?.('data-testid')
      ).toBe('dock-timeline-sentinel');
    });

    it('calls onLoadMoreCards when sentinel becomes visible', () => {
      const onLoadMoreCards = vi.fn();
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={24}
            cardCount={25}
            totalCount={100}
            isSingleCard={false}
            timelineItems={manyItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={onLoadMoreCards}
          />
        );
      });

      fireIntersection(true);

      expect(onLoadMoreCards).toHaveBeenCalledTimes(1);
    });

    it('does NOT call onLoadMoreCards when sentinel is not intersecting', () => {
      const onLoadMoreCards = vi.fn();
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={24}
            cardCount={25}
            totalCount={100}
            isSingleCard={false}
            timelineItems={manyItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={onLoadMoreCards}
          />
        );
      });

      fireIntersection(false);

      expect(onLoadMoreCards).not.toHaveBeenCalled();
    });

    it('rate-limits loadMore calls via time guard (cooldown)', () => {
      const onLoadMoreCards = vi.fn();
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={24}
            cardCount={25}
            totalCount={100}
            isSingleCard={false}
            timelineItems={manyItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={onLoadMoreCards}
          />
        );
      });

      // First intersection — should trigger
      fireIntersection(true);
      expect(onLoadMoreCards).toHaveBeenCalledTimes(1);

      // Immediate second intersection — should be rate-limited
      fireIntersection(true);
      expect(onLoadMoreCards).toHaveBeenCalledTimes(1);
    });

    it('enables overflow-x-auto when hasMore even if cardCount <= 20', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      const fewItems = Array.from({ length: 5 }, (_, i) => ({
        cardId: `card-${i}`,
        absoluteIndex: i + 1,
        status: 'done' as const,
      }));

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={0}
            cardCount={5}
            totalCount={50}
            isSingleCard={false}
            timelineItems={fewItems}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
          />
        );
      });

      const scrollContainer = container.querySelector(
        '[data-testid="dock-timeline-scroll"]'
      );
      const scrollCls = scrollContainer?.getAttribute('class') ?? '';
      expect(scrollCls).toContain('overflow-x-auto');
    });

    it('does NOT enable overflow-x-auto when !hasMore and cardCount <= 20', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={0}
            cardCount={5}
            totalCount={5}
            isSingleCard={false}
            timelineItems={[
              { cardId: 'c1', absoluteIndex: 1, status: 'done' as const },
              { cardId: 'c2', absoluteIndex: 2, status: 'done' as const },
              { cardId: 'c3', absoluteIndex: 3, status: 'done' as const },
              { cardId: 'c4', absoluteIndex: 4, status: 'done' as const },
              { cardId: 'c5', absoluteIndex: 5, status: 'done' as const },
            ]}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
          />
        );
      });

      const scrollContainer = container.querySelector(
        '[data-testid="dock-timeline-scroll"]'
      );
      const scrollCls = scrollContainer?.getAttribute('class') ?? '';
      expect(scrollCls).not.toContain('overflow-x-auto');
      expect(scrollCls).toContain('overflow-x-hidden');
    });
  });



  describe('loadingMore shimmer positioning', () => {
    it('renders shimmer placeholder before nodes in DOM order (not absolute overlay)', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      const items = Array.from({ length: 5 }, (_, i) => ({
        cardId: `card-${i}`,
        absoluteIndex: i + 1,
        status: 'done' as const,
      }));

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={0}
            cardCount={5}
            totalCount={50}
            isSingleCard={false}
            timelineItems={items}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
            cardsStatus="loadingMore"
          />
        );
      });

      // The node row container uses absolute marker positioning.
      const nodeRow = container.querySelector(
        '.pointer-events-none.relative.h-full'
      );
      expect(nodeRow).not.toBeNull();

      // The node row's direct children: shimmer wrapper + 5 marker spans
      const allNodeChildren = Array.from(nodeRow?.children ?? []);
      expect(allNodeChildren.length).toBe(6); // 1 shimmer + 5 nodes

      // First child is the shimmer wrapper (contains circles)
      const shimmerWrapper = allNodeChildren[0];
      const shimmerCircles = shimmerWrapper?.querySelectorAll('[class*="rounded-full"][class*="ui-surface-raised"]') ?? [];
      expect(shimmerCircles.length).toBeGreaterThanOrEqual(5);

      // Second child is the first timeline marker
      const firstMarker = allNodeChildren[1]?.querySelector('[data-testid="dock-timeline-marker-0"]')
        ?? (allNodeChildren[1]?.getAttribute('data-testid') === 'dock-timeline-marker-0' ? allNodeChildren[1] : null);
      expect(firstMarker).not.toBeNull();
    });

    it('does not render shimmer when cardsStatus is not loadingMore', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <DockTimeline
            activeCardIndex={0}
            cardCount={5}
            totalCount={50}
            isSingleCard={false}
            timelineItems={Array.from({ length: 5 }, (_, i) => ({
              cardId: `card-${i}`,
              absoluteIndex: i + 1,
              status: 'done' as const,
            }))}
            onSelectCardIndex={vi.fn()}
            timelineLabel="Card timeline"
            timelinePositionLabel="{current} / {total}"
            onLoadMoreCards={vi.fn()}
            cardsStatus="ready"
          />
        );
      });

      const shimmerCircles = container.querySelectorAll('.rounded-full.bg-zinc-700');
      expect(shimmerCircles).toHaveLength(0);
    });
  });

});
