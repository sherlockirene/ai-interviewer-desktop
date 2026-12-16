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

describe('DockTimeline overflow', () => {
  const mockHorizontalViewport = ({
    clientWidth,
    rectWidth,
    scrollWidth = clientWidth,
  }: {
    clientWidth: number;
    rectWidth: number;
    scrollWidth?: number;
  }) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
      function getClientWidth(this: HTMLElement) {
        return this.getAttribute('data-testid') === 'dock-timeline-scroll'
          ? clientWidth
          : 0;
      }
    );
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(
      function getScrollWidth(this: HTMLElement) {
        return this.getAttribute('data-testid') === 'dock-timeline-scroll'
          ? scrollWidth
          : 0;
      }
    );
    vi.spyOn(
      HTMLElement.prototype,
      'getBoundingClientRect'
    ).mockImplementation(function getRect(this: HTMLElement) {
      if (this.getAttribute('data-testid') === 'dock-timeline-position') {
        return {
          left: rectWidth - 40,
          right: rectWidth - 14,
          top: 12,
          bottom: 28,
          width: 26,
          height: 16,
          x: rectWidth - 40,
          y: 12,
          toJSON: () => ({}),
        } as DOMRect;
      }

      return {
        left: 0,
        right: rectWidth,
        top: 0,
        bottom: 40,
        width: rectWidth,
        height: 40,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });
  };

  it('enables horizontal scroll when actual node width exceeds visible width', () => {
    mockHorizontalViewport({
      clientWidth: 120,
      rectWidth: 120,
      scrollWidth: 600,
    });
    // jsdom doesn't support scrollIntoView
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const manyItems = Array.from({ length: 25 }, (_, i) => ({
      cardId: `card-${i}`,
      absoluteIndex: i + 1,
      status:
        i < 12
          ? ('done' as const)
          : i === 12
            ? ('generating' as const)
            : ('idle' as const),
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={12}
          cardCount={25}
          timelineItems={manyItems}
        />
      );
    });

    // Outer container should exist
    const outer = container.querySelector('[data-testid="dock-timeline"]');
    expect(outer).not.toBeNull();

    // Inner scroll container should have overflow-x-auto
    const scrollContainer = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    );
    expect(scrollContainer).not.toBeNull();
    const scrollCls = scrollContainer?.getAttribute('class') ?? '';
    expect(scrollCls).toContain('overflow-x-auto');
    expect(scrollCls).toContain('[scrollbar-width:none]');
  });

  it('does not enable horizontal scroll only because many nodes exist when their actual width fits', () => {
    mockHorizontalViewport({
      clientWidth: 1261,
      rectWidth: 1487.89,
      scrollWidth: 1261,
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 38 }, (_, index) => ({
      cardId: `card-${index}`,
      absoluteIndex: index + 1,
      status: 'done' as const,
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={37}
          cardCount={38}
          totalCount={38}
          timelineItems={items}
        />
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    );
    const scrollCls = scrollContainer?.getAttribute('class') ?? '';

    expect(scrollCls).toContain('overflow-x-hidden');
    expect(scrollCls).not.toContain('overflow-x-auto');
    expect(
      container.querySelector('[data-testid="dock-edge-fade-start"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="dock-edge-fade-end"]')
    ).toBeNull();
  });

  it('enables horizontal scroll and edge fade when few nodes do not fit the actual visible width', () => {
    mockHorizontalViewport({
      clientWidth: 120,
      rectWidth: 120,
      scrollWidth: 260,
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 10 }, (_, index) => ({
      cardId: `card-${index}`,
      absoluteIndex: index + 1,
      status: 'done' as const,
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={4}
          cardCount={10}
          totalCount={10}
          timelineItems={items}
        />
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    );
    const scrollCls = scrollContainer?.getAttribute('class') ?? '';

    expect(scrollCls).toContain('overflow-x-auto');
    expect(scrollCls).not.toContain('overflow-x-hidden');

    act(() => {
      fireEvent.scroll(scrollContainer as Element);
    });

    expect(
      container.querySelector('[data-testid="dock-edge-fade-end"]')
    ).not.toBeNull();
    const endFade = container.querySelector(
      '[data-testid="dock-edge-fade-end"]'
    );
    const endFadeClass = endFade?.getAttribute('class') ?? '';
    expect(endFadeClass).toContain('w-6');
    expect(endFadeClass).toContain('via-[color-mix(in_srgb,var(--ui-surface-card)_50%,transparent)]');
    expect(endFadeClass).not.toContain('from-zinc-950/95');
  });



  it('shows edge fades based on horizontal scroll overflow', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const manyItems = Array.from({ length: 25 }, (_, i) => ({
      cardId: `card-${i}`,
      absoluteIndex: i + 1,
      status: 'done' as const,
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={12}
          cardCount={25}
          totalCount={25}
          timelineItems={manyItems}
        />
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLElement | null;
    if (!scrollContainer) {
      throw new Error('scroll container not found');
    }
    Object.defineProperty(scrollContainer, 'clientWidth', {
      configurable: true,
      value: 120,
    });
    Object.defineProperty(scrollContainer, 'scrollWidth', {
      configurable: true,
      value: 360,
    });
    Object.defineProperty(scrollContainer, 'scrollLeft', {
      configurable: true,
      writable: true,
      value: 0,
    });

    act(() => {
      fireEvent.scroll(scrollContainer);
    });

    expect(
      container.querySelector('[data-testid="dock-edge-fade-start"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="dock-edge-fade-end"]')
    ).not.toBeNull();

    scrollContainer.scrollLeft = 100;
    act(() => {
      fireEvent.scroll(scrollContainer);
    });

    expect(
      container.querySelector('[data-testid="dock-edge-fade-start"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="dock-edge-fade-end"]')
    ).not.toBeNull();

    scrollContainer.scrollLeft = 240;
    act(() => {
      fireEvent.scroll(scrollContainer);
    });

    expect(
      container.querySelector('[data-testid="dock-edge-fade-start"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="dock-edge-fade-end"]')
    ).toBeNull();
  });



  it('supports vertical orientation using top positioning', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const manyItems = Array.from({ length: 25 }, (_, i) => ({
      cardId: `card-${i}`,
      absoluteIndex: i + 1,
      status: 'done' as const,
    }));

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          activeCardIndex={12}
          cardCount={25}
          totalCount={25}
          timelineItems={manyItems}
          orientation="vertical"
        />
      );
    });

    const rootEl = container.querySelector('[data-testid="dock-timeline"]');
    const markerWrapper = container.querySelector(
      '[data-testid="dock-marker-wrapper-0"]'
    ) as HTMLElement | null;
    const scrollContainer = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    );

    expect(rootEl?.getAttribute('data-orientation')).toBe('vertical');
    expect(scrollContainer?.getAttribute('class')).toContain('overflow-y-auto');
    expect(markerWrapper?.style.top).not.toBe('');
    expect(markerWrapper?.style.left).toBe('50%');
  });


});
