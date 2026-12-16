// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DockTimeline } from '../DockTimeline';
import { defaultProps, mountedRoots } from './DockTimeline.testUtils';

describe('DockTimeline scroll position', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not let pending active-card auto scroll override user scroll', () => {
    vi.useFakeTimers();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 30 }, (_, index) => ({
      cardId: `card-${index}`,
      absoluteIndex: index + 1,
      status: 'done' as const,
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={29}
          cardCount={30}
          totalCount={30}
          timelineItems={items}
        />
      );
    });

    const scroll = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLElement | null;
    const activeMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-29"]'
    ) as HTMLElement | null;
    if (!scroll || !activeMarker) {
      throw new Error('dock scroll elements not found');
    }

    Object.defineProperty(scroll, 'scrollLeft', {
      configurable: true,
      writable: true,
      value: 180,
    });
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 120,
      top: 0,
      bottom: 40,
      width: 120,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(activeMarker, 'getBoundingClientRect').mockReturnValue({
      left: 900,
      right: 920,
      top: 0,
      bottom: 20,
      width: 20,
      height: 20,
      x: 900,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.scroll(scroll);
      vi.advanceTimersByTime(250);
    });

    expect(scroll.scrollLeft).toBe(180);
  });

  it('does not offset marker DOM positions by scrollLeft after pointer movement', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 40 }, (_, index) => ({
      cardId: `card-${index}`,
      absoluteIndex: index + 1,
      status: 'done' as const,
    }));

    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
      function getClientWidth(this: HTMLElement) {
        return this.getAttribute('data-testid') === 'dock-timeline-scroll'
          ? 573
          : 0;
      }
    );
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(
      function getScrollWidth(this: HTMLElement) {
        return this.getAttribute('data-testid') === 'dock-timeline-scroll'
          ? 840
          : 0;
      }
    );
    vi.spyOn(
      HTMLElement.prototype,
      'getBoundingClientRect'
    ).mockImplementation(function getRect(this: HTMLElement) {
      if (this.getAttribute('data-testid') === 'dock-timeline-position') {
        return {
          left: 871.04,
          right: 912.99,
          top: 12,
          bottom: 28,
          width: 41.95,
          height: 16,
          x: 871.04,
          y: 12,
          toJSON: () => ({}),
        } as DOMRect;
      }
      if (this.getAttribute('data-testid') === 'dock-timeline-scroll') {
        return {
          left: 251.48,
          right: 927.14,
          top: 0,
          bottom: 40,
          width: 675.66,
          height: 40,
          x: 251.48,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return {
        left: 246.98,
        right: 1209.86,
        top: 0,
        bottom: 40,
        width: 962.88,
        height: 40,
        x: 246.98,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={39}
          cardCount={40}
          totalCount={40}
          timelineItems={items}
        />
      );
    });

    const scroll = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLElement | null;
    const firstWrapper = container.querySelector(
      '[data-testid="dock-marker-wrapper-0"]'
    ) as HTMLElement | null;
    if (!scroll || !firstWrapper) {
      throw new Error('dock scroll elements not found');
    }

    Object.defineProperty(scroll, 'scrollLeft', {
      configurable: true,
      writable: true,
      value: 958.05,
    });

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 675, clientY: 20 });
    });

    const firstStyleLeft = Number.parseFloat(firstWrapper.style.left);
    expect(firstStyleLeft).toBeLessThan(40);
  });

  it('recenters the active card when the pointer leaves the dock', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 40 }, (_, index) => ({
      cardId: `card-${index}`,
      absoluteIndex: index + 1,
      status: 'done' as const,
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={39}
          cardCount={40}
          totalCount={40}
          timelineItems={items}
        />
      );
    });

    const scroll = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLElement | null;
    const activeMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-39"]'
    ) as HTMLElement | null;
    if (!scroll || !activeMarker) {
      throw new Error('dock scroll elements not found');
    }

    Object.defineProperty(scroll, 'scrollLeft', {
      configurable: true,
      writable: true,
      value: 120,
    });
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 120,
      top: 0,
      bottom: 40,
      width: 120,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(activeMarker, 'getBoundingClientRect').mockReturnValue({
      left: 900,
      right: 920,
      top: 0,
      bottom: 20,
      width: 20,
      height: 20,
      x: 900,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseLeave(scroll);
    });

    expect(scroll.scrollLeft).toBe(970);
  });
});
