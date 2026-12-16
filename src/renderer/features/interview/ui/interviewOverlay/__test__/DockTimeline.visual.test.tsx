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

describe('DockTimeline visual', () => {
  it('renders all nodes with correct status colors', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const markers = container.querySelectorAll(
      '[data-testid^="dock-timeline-marker"]'
    );
    expect(markers).toHaveLength(3);

    // Status colors are on the inner dot span, not the transparent button hit area
    const getDotClass = (el: Element) =>
      el.querySelector('span')?.getAttribute('class') ?? '';
    expect(getDotClass(markers[0])).toContain('bg-[var(--ui-status-success)]');
    expect(getDotClass(markers[1])).toContain('bg-[var(--ui-status-info)]');
    expect(getDotClass(markers[2])).toContain('bg-[var(--ui-status-error)]');
  });

  it('keeps current and inactive dots at the same baseline size', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const currentMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    if (!currentMarker) {
      throw new Error('current marker not found');
    }
    const cls = currentMarker.getAttribute('class') ?? '';
    expect(cls).toContain('h-6');

    const dotClasses = Array.from(
      container.querySelectorAll('[data-testid^="dock-marker-shape-"]')
    ).map(dot => dot.getAttribute('class') ?? '');

    expect(dotClasses).toHaveLength(3);
    for (const dotCls of dotClasses) {
      expect(dotCls).toContain('h-2');
      expect(dotCls).toContain('w-2');
      expect(dotCls).not.toContain('h-3');
      expect(dotCls).not.toContain('w-3');
    }
    expect(dotClasses[1]).toContain('bg-[var(--ui-status-info)]');
    expect(
      container.querySelector('[data-testid="dock-current-indicator-1"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="dock-current-indicator-0"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="dock-current-indicator-2"]')
    ).toBeNull();
  });


  it('renders bar markers when nodeVariant is bar', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} nodeVariant="bar" />);
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    const node = marker?.querySelector('[data-testid="dock-marker-shape-0"]');

    expect(node?.getAttribute('class')).toContain('h-3');
    expect(node?.getAttribute('class')).toContain('w-1');
    expect(node?.getAttribute('class')).not.toContain('h-2');
    expect(node?.getAttribute('class')).not.toContain('w-2');
  });


  it('renders horizontal bar markers in vertical orientation', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          nodeVariant="bar"
          orientation="vertical"
        />
      );
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    const node = marker?.querySelector('[data-testid="dock-marker-shape-0"]');

    expect(node?.getAttribute('class')).toContain('h-1');
    expect(node?.getAttribute('class')).toContain('w-3');
    expect(node?.getAttribute('class')).not.toContain('h-3');
    expect(node?.getAttribute('class')).not.toContain('w-1');
  });


  it('uses a vertical current indicator on the left side for vertical bar markers', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          nodeVariant="bar"
          orientation="vertical"
        />
      );
    });

    const indicator = container.querySelector(
      '[data-testid="dock-current-indicator-1"]'
    );
    const indicatorClass = indicator?.getAttribute('class') ?? '';

    expect(indicator).toBeTruthy();
    expect(indicatorClass).toContain('h-3');
    expect(indicatorClass).toContain('w-[2px]');
    expect(indicatorClass).toContain('right-full');
    expect(indicatorClass).toContain('mr-1');
    expect(indicatorClass).not.toContain('mt-[9px]');
    expect(indicatorClass).not.toContain('w-3');

    const currentMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(currentMarker?.contains(indicator)).toBe(true);
  });


  it('keeps the vertical current indicator inside the magnified marker transform', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          nodeVariant="bar"
          orientation="vertical"
        />
      );
    });

    const scroll = container.querySelector('[data-testid="dock-timeline-scroll"]');
    const content = scroll?.firstElementChild;
    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
    }

    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 48,
      top: 100,
      bottom: 400,
      width: 48,
      height: 300,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(scroll, 'clientHeight', {
      configurable: true,
      value: 300,
    });
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 48,
      top: 100,
      bottom: 400,
      width: 48,
      height: 300,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 24, clientY: 250 });
    });

    const indicator = container.querySelector(
      '[data-testid="dock-current-indicator-1"]'
    ) as HTMLElement | null;
    const currentMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );

    expect(currentMarker?.getAttribute('style')).toContain('scale(');
    expect(currentMarker?.contains(indicator)).toBe(true);
    expect(indicator?.getAttribute('style') ?? '').not.toContain(
      '--dock-current-indicator-offset'
    );
  });


  it('renders dot markers by default', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    const node = marker?.querySelector('[data-testid="dock-marker-shape-0"]');

    expect(node?.getAttribute('class')).toContain('h-2');
    expect(node?.getAttribute('class')).toContain('w-2');
  });


  it('keeps accessible marker labels without native title previews', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          timelineItems={[
            {
              cardId: '1',
              status: 'done' as const,
              absoluteIndex: 1,
              questionPreview: 'What is React?',
            },
            {
              cardId: '2',
              status: 'generating' as const,
              absoluteIndex: 2,
              questionPreview: 'Explain hooks',
            },
            {
              cardId: '3',
              status: 'error' as const,
              absoluteIndex: 3,
              questionPreview: 'What is SSR?',
            },
          ]}
        />
      );
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(marker?.getAttribute('aria-label')).toBe('Select question 2');
    expect(marker?.getAttribute('title')).toBeNull();
  });


  it('restores default scale on mouse leave', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const innerDiv = container.querySelector('[data-testid="dock-timeline-scroll"]');
    if (!innerDiv) {
      throw new Error('scroll container not found');
    }

    vi.spyOn(innerDiv, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 56,
    } as DOMRect);
    mockMarkerRects(container, [
      { left: 110, right: 130 },
      { left: 140, right: 160 },
      { left: 170, right: 190 },
    ]);

    // Hover using fireEvent
    act(() => {
      fireEvent.mouseMove(innerDiv, { clientX: 150, clientY: 16 });
    });

    // Verify hover applied scale
    const markerBefore = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(markerBefore?.getAttribute('style')).toContain('scale(2.1)');

    // Leave using fireEvent
    act(() => {
      fireEvent.mouseLeave(innerDiv);
    });

    // After leave, scale should be 1.0
    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(marker?.getAttribute('style')).toContain('scale(1)');
  });


  it('uses an absolute layout row for dock geometry', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const nodeRow = container.querySelector('.pointer-events-none.relative.h-full');
    expect(nodeRow).not.toBeNull();
    const className = nodeRow?.getAttribute('class') ?? '';
    expect(className).toContain('relative');
    expect(className).not.toContain('justify-start');
  });


  it('does not render card number label below the current node', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    // Active node should stay on axis without extra bottom label.
    const label = container.querySelector('[data-testid="dock-timeline-card-label"]');
    expect(label).toBeNull();
  });


  it('uses a short ease-out transform transition for continuous dock motion', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    const className = marker?.getAttribute('class') ?? '';

    expect(className).toContain('duration-100');
    expect(className).toContain('ease-out');
    expect(className).not.toContain('ease-linear');
  });


  it('does not expose native title tooltips on markers', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );

    expect(marker?.getAttribute('title')).toBeNull();
  });

});
