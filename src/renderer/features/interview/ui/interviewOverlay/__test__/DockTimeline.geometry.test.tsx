// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DockTimeline } from '../DockTimeline';
import {
  defaultProps,
  fireIntersection,
  mockMarkerRects,
  mockObserve,
  MockIntersectionObserver,
  mountedRoots,
  setupIntersectionObserverMock,
} from './DockTimeline.testUtils';

describe('DockTimeline geometry', () => {
  beforeEach(() => {
    setupIntersectionObserverMock();
  });

  it('uses CSS pixel width for dock layout when the scroll rect is visually scaled', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 9 }, (_, index) => ({
      cardId: `card-${index + 1}`,
      status: 'done' as const,
      absoluteIndex: index + 1,
    }));

    act(() => {
      root.render(
        <DockTimeline
          activeCardIndex={8}
          cardCount={9}
          totalCount={9}
          isSingleCard={false}
          timelineItems={items}
          onSelectCardIndex={vi.fn()}
          timelineLabel="Card timeline"
          timelinePositionLabel="{current} / {total}"
        />
      );
    });

    const scroll = container.querySelector('[data-testid="dock-timeline-scroll"]');
    const content = scroll?.firstElementChild;
    const positionLabel = container.querySelector(
      '[data-testid="dock-timeline-position"]'
    );
    const firstMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );

    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
    }
    if (!(positionLabel instanceof HTMLElement)) {
      throw new Error('position label not found');
    }
    if (!(firstMarker instanceof HTMLElement)) {
      throw new Error('first marker not found');
    }

    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 401.3,
      right: 1665.18,
      top: 0,
      bottom: 40,
      width: 1263.88,
      height: 40,
      x: 401.3,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(scroll, 'clientWidth', {
      configurable: true,
      value: 1071,
    });
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: 401.3,
      right: 1665.18,
      top: 0,
      bottom: 40,
      width: 1263.88,
      height: 40,
      x: 401.3,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 1624.78,
      right: 1651.02,
      top: 12,
      bottom: 28,
      width: 26.24,
      height: 16,
      x: 1624.78,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 915, clientY: 20 });
    });

    const firstStyleLeft = Number.parseFloat(
      (firstMarker.parentElement as HTMLElement | null)?.style.left ?? '0'
    );
    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');

    expect(firstStyleLeft).toBeGreaterThan(420);
    expect(firstStyleLeft).toBeLessThan(455);
    const scaleMatch = firstMarker
      .getAttribute('style')
      ?.match(/scale\(([^)]+)\)/);
    expect(Number(scaleMatch?.[1] ?? 0)).toBeGreaterThan(2.09);
    expect(tooltip?.textContent).toContain('Q1');
  });


  it('centers dock nodes inside the visible track area before the trailing position label', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const scroll = container.querySelector('[data-testid="dock-timeline-scroll"]');
    const content = scroll?.firstElementChild;
    const positionLabel = container.querySelector(
      '[data-testid="dock-timeline-position"]'
    );

    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
    }
    if (!(positionLabel instanceof HTMLElement)) {
      throw new Error('position label not found');
    }

    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 300,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 300,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 244,
      right: 292,
      top: 12,
      bottom: 28,
      width: 48,
      height: 16,
      x: 244,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 118, clientY: 20 });
    });

    const centerMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    const centerStyleLeft = Number.parseFloat(
      (centerMarker?.parentElement as HTMLElement | null)?.style.left ?? '0'
    );

    expect(Math.abs(centerStyleLeft - 118)).toBeLessThan(2);
  });


  it('keeps hover hit testing aligned with the scrolled content coordinate', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const items = Array.from({ length: 9 }, (_, index) => ({
      cardId: `card-${index + 1}`,
      status: 'done' as const,
      absoluteIndex: index + 1,
      questionPreview: `Question ${index + 1}`,
    }));

    act(() => {
      root.render(
        <DockTimeline
          activeCardIndex={0}
          cardCount={9}
          totalCount={20}
          isSingleCard={false}
          timelineItems={items}
          onSelectCardIndex={vi.fn()}
          onLoadMoreCards={vi.fn()}
          timelineLabel="Card timeline"
          timelinePositionLabel="{current} / {total}"
        />
      );
    });

    const scroll = container.querySelector('[data-testid="dock-timeline-scroll"]');
    const content = scroll?.firstElementChild;
    const positionLabel = container.querySelector(
      '[data-testid="dock-timeline-position"]'
    );

    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
    }
    if (!(positionLabel instanceof HTMLElement)) {
      throw new Error('position label not found');
    }

    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 300,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: -80,
      right: 300,
      top: 0,
      bottom: 40,
      width: 380,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 320,
      right: 360,
      top: 12,
      bottom: 28,
      width: 40,
      height: 16,
      x: 320,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    scroll.scrollLeft = 80;

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 70, clientY: 20 });
    });

    const hoveredMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-4"]'
    );
    const hoveredStyleLeft = Number.parseFloat(
      (hoveredMarker?.parentElement as HTMLElement | null)?.style.left ?? '0'
    );
    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');

    expect(Math.abs(hoveredStyleLeft - 150)).toBeLessThan(8);
    expect(hoveredMarker?.getAttribute('style')).toContain('scale(2.1)');
    expect(tooltip?.textContent).toContain('Q5');
  });


  it('selects the scrolled visible node when clicking after hasMore hover', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const items = Array.from({ length: 9 }, (_, index) => ({
      cardId: `card-${index + 1}`,
      status: 'done' as const,
      absoluteIndex: index + 1,
    }));

    act(() => {
      root.render(
        <DockTimeline
          activeCardIndex={0}
          cardCount={9}
          totalCount={20}
          isSingleCard={false}
          timelineItems={items}
          onSelectCardIndex={onSelectCardIndex}
          onLoadMoreCards={vi.fn()}
          timelineLabel="Card timeline"
          timelinePositionLabel="{current} / {total}"
        />
      );
    });

    const scroll = container.querySelector('[data-testid="dock-timeline-scroll"]');
    const content = scroll?.firstElementChild;
    const positionLabel = container.querySelector(
      '[data-testid="dock-timeline-position"]'
    );

    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
    }
    if (!(positionLabel instanceof HTMLElement)) {
      throw new Error('position label not found');
    }

    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 300,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: -80,
      right: 300,
      top: 0,
      bottom: 40,
      width: 380,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 320,
      right: 360,
      top: 12,
      bottom: 28,
      width: 40,
      height: 16,
      x: 320,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    scroll.scrollLeft = 80;

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 70, clientY: 20 });
      fireEvent.click(scroll);
    });

    expect(onSelectCardIndex).toHaveBeenCalledWith(4);
  });

});
