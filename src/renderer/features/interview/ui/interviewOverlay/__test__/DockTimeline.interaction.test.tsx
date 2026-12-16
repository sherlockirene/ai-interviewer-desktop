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

describe('DockTimeline interaction', () => {
  it('calls onSelectCardIndex with correct index on click', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline {...defaultProps} onSelectCardIndex={onSelectCardIndex} />
      );
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    if (!marker) {
      throw new Error('marker not found');
    }
    act(() => {
      (marker as HTMLElement).click();
    });

    expect(onSelectCardIndex).toHaveBeenCalledWith(0);
  });


  it('uses the current hover index when marker overlap sends the click to a neighboring button', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const items = Array.from({ length: 4 }, (_, index) => ({
      cardId: `card-${index + 1}`,
      status: 'done' as const,
      absoluteIndex: index + 1,
    }));

    act(() => {
      root.render(
        <DockTimeline
          activeCardIndex={1}
          cardCount={4}
          totalCount={4}
          isSingleCard={false}
          timelineItems={items}
          onSelectCardIndex={onSelectCardIndex}
          timelineLabel="Card timeline"
          timelinePositionLabel="{current} / {total}"
        />
      );
    });

    const scroll = container.querySelector('[data-testid="dock-timeline-scroll"]');
    const content = scroll?.firstElementChild;
    const secondMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    const positionLabel = container.querySelector(
      '[data-testid="dock-timeline-position"]'
    );

    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
    }
    if (!(secondMarker instanceof HTMLElement)) {
      throw new Error('second marker not found');
    }
    if (!(positionLabel instanceof HTMLElement)) {
      throw new Error('position label not found');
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
      left: 1625.13,
      right: 1651.02,
      top: 12,
      bottom: 28,
      width: 25.89,
      height: 16,
      x: 1625.13,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 984, clientY: 20 });
      fireEvent.click(secondMarker);
    });

    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');
    expect(tooltip?.textContent).toContain('Q1');
    expect(onSelectCardIndex).toHaveBeenCalledWith(0);
    expect(onSelectCardIndex).not.toHaveBeenCalledWith(1);
  });


  it('keeps right-side empty track inert for a short left-aligned list', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline {...defaultProps} onSelectCardIndex={onSelectCardIndex} />
      );
    });

    const scroll = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLElement | null;
    if (!scroll) {
      throw new Error('scroll container not found');
    }

    mockMarkerRects(container, [
      { left: 10, right: 30 },
      { left: 44, right: 64 },
      { left: 78, right: 98 },
    ]);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 220, clientY: 20 });
    });

    expect(
      document.querySelector('[data-testid="dock-timeline-tooltip"]')
    ).toBeNull();
    expect(
      container
        .querySelector('[data-testid="dock-timeline-marker-2"]')
        ?.getAttribute('style') ?? ''
    ).toContain('scale(1)');

    act(() => {
      fireEvent.click(scroll);
    });
    expect(onSelectCardIndex).not.toHaveBeenCalled();
  });


  it('uses the resolved hover index for tooltip and track click', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          onSelectCardIndex={onSelectCardIndex}
          timelineItems={[
            {
              cardId: '1',
              status: 'done' as const,
              absoluteIndex: 1,
              questionPreview: 'First question',
            },
            {
              cardId: '2',
              status: 'generating' as const,
              absoluteIndex: 2,
              questionPreview: 'Second question',
            },
            {
              cardId: '3',
              status: 'error' as const,
              absoluteIndex: 3,
              questionPreview: 'Third question',
            },
          ]}
        />
      );
    });

    const scroll = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLElement | null;
    if (!scroll) {
      throw new Error('scroll container not found');
    }
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 56,
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 150, clientY: 20 });
    });

    const tooltip = document.querySelector(
      '[data-testid="dock-timeline-tooltip"]'
    );
    expect(tooltip?.textContent ?? '').toContain('Second question');
    expect(
      container
        .querySelector('[data-testid="dock-timeline-marker-1"]')
        ?.getAttribute('style') ?? ''
    ).toContain('scale(2.1)');

    act(() => {
      fireEvent.click(scroll);
    });
    expect(onSelectCardIndex).toHaveBeenCalledWith(1);
  });


  it('disables interaction for single card', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          cardCount={1}
          isSingleCard
          timelineItems={[{ cardId: 'card-1', status: 'done' as const, absoluteIndex: 1 }]}
          onSelectCardIndex={onSelectCardIndex}
        />
      );
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    if (!marker) {
      throw new Error('marker not found');
    }
    act(() => {
      (marker as HTMLElement).click();
    });

    expect(onSelectCardIndex).not.toHaveBeenCalled();
  });


  it('applies dock magnification scale on hover for nearby nodes', () => {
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

    act(() => {
      innerDiv.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: 150,
          clientY: 16,
          bubbles: true,
        })
      );
    });

    const hovered = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(hovered?.getAttribute('style')).toContain('scale(2.1)');

    const nearby = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    const nearbyStyle = nearby?.getAttribute('style') ?? '';
    expect(nearbyStyle).toContain('scale(1.');
    expect(nearbyStyle).not.toContain('scale(1);');
    expect(nearbyStyle).toContain('--dock-node-glow-opacity:');
  });


  it('shows tooltip with question preview on hover', () => {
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

    act(() => {
      innerDiv.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: 150,
          clientY: 16,
          bubbles: true,
        })
      );
    });

    const tooltip = document.querySelector(
      '[data-testid="dock-timeline-tooltip"]'
    );
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent ?? '').toContain('Q2');
    expect(tooltip?.textContent ?? '').toContain('Explain hooks');
  });


  it('uses external tooltipText formatter when provided', () => {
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
          tooltipText={{
            format: (index, preview) => `Custom Q${index + 1}: ${preview ?? 'N/A'}`,
          }}
        />
      );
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

    act(() => {
      fireEvent.mouseMove(innerDiv, { clientX: 150, clientY: 24 });
    });

    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');
    expect(tooltip?.textContent).toContain('Custom Q2');
    expect(tooltip?.textContent).toContain('Explain hooks');
  });

  it('passes the resolved item to external tooltipText formatter', () => {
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
              cardId: '3',
              status: 'done' as const,
              absoluteIndex: 3,
              questionPreview: 'Newest card',
            },
            {
              cardId: '2',
              status: 'done' as const,
              absoluteIndex: 2,
              questionPreview: 'Middle card',
            },
            {
              cardId: '1',
              status: 'done' as const,
              absoluteIndex: 1,
              questionPreview: 'Oldest card',
            },
          ]}
          tooltipText={{
            format: (index, preview, item) =>
              `Focus card ${item?.absoluteIndex ?? index + 1}: ${preview ?? 'N/A'}`,
          }}
        />
      );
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

    act(() => {
      fireEvent.mouseMove(innerDiv, { clientX: 120, clientY: 24 });
    });

    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');
    expect(tooltip?.textContent).toContain('Focus card 3');
    expect(tooltip?.textContent).toContain('Newest card');
  });

});
