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

describe('DockTimeline debug', () => {
  it('does not render dock debug controls by default', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    expect(
      container.querySelector('[data-testid="dock-debug-panel"]')
    ).toBeNull();
  });


  it('renders copyable frozen dock debug data when enabled', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    });
    window.localStorage.setItem('dock-debug', '1');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const nineNodeProps = {
      ...defaultProps,
      activeCardIndex: 8,
      cardCount: 9,
      totalCount: 9,
      timelineItems: Array.from({ length: 9 }, (_, index) => ({
        cardId: `card-${index + 1}`,
        status: 'done' as const,
        absoluteIndex: index + 1,
      })),
    };

    act(() => {
      root.render(<DockTimeline {...nineNodeProps} />);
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
      left: 10,
      right: 310,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(scroll, 'clientWidth', {
      configurable: true,
      value: 300,
    });
    Object.defineProperty(scroll, 'scrollWidth', {
      configurable: true,
      value: 760,
    });
    scroll.style.overflowX = 'auto';
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: -70,
      right: 310,
      top: 0,
      bottom: 40,
      width: 380,
      height: 40,
      x: -70,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 260,
      right: 300,
      top: 12,
      bottom: 28,
      width: 40,
      height: 16,
      x: 260,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);
    scroll.scrollLeft = 80;

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 80, clientY: 20 });
    });

    const panel = container.querySelector('[data-testid="dock-debug-panel"]');
    expect(panel?.textContent).toContain('resolvedIndex');
    expect(panel?.textContent).toContain('scrollLeft: 80');
    expect(panel?.textContent).toContain('scroll.clientWidth: 300');
    expect(panel?.textContent).toContain('scroll.scrollWidth: 760');
    expect(panel?.textContent).toContain('scroll.overflowX: auto');
    expect(panel?.textContent).toContain('contentRect.left: -70');
    expect(panel?.textContent).toContain('sentinelRect.left: null');
    expect(panel?.textContent).toContain('positionLabel.text: 9 / 9');
    expect(panel?.textContent).toContain('positionLabelRect.left: 260');
    expect(panel?.textContent).toContain('localCenter');
    expect(panel?.textContent).toContain('clientCenter');
    expect(panel?.textContent).toContain('domCenter');
    expect(panel?.textContent).toContain('domDelta');

    const copyButton = container.querySelector(
      '[data-testid="dock-debug-copy"]'
    );
    if (!(copyButton instanceof HTMLElement)) {
      throw new Error('copy button not found');
    }

    act(() => {
      fireEvent.click(copyButton);
      fireEvent.mouseMove(scroll, { clientX: 180, clientY: 20 });
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0]?.[0] ?? '';
    expect(copiedText).toContain('pointer.clientX: 80');
    expect(copiedText).toContain('scrollLeft: 80');
    expect(copiedText).toContain('scroll.scrollWidth: 760');
    expect(copiedText).toContain('positionLabel.text: 9 / 9');
    expect(copiedText).not.toContain('pointer.clientX: 180');
  });


  it('draws debug hit boxes in local CSS pixels when the scroll rect is visually scaled', () => {
    window.localStorage.setItem('dock-debug', '1');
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

    if (!(scroll instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('timeline layout elements not found');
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
      fireEvent.mouseMove(scroll, { clientX: 912, clientY: 20 });
    });

    const firstHitBox = container.querySelector(
      '[data-testid="dock-debug-hit-0"]'
    );
    if (!(firstHitBox instanceof HTMLElement)) {
      throw new Error('first debug hit box not found');
    }

    const hitBoxLeft = Number.parseFloat(firstHitBox.style.left);
    const hitBoxWidth = Number.parseFloat(firstHitBox.style.width);
    expect(hitBoxLeft).toBeGreaterThan(420);
    expect(hitBoxLeft).toBeLessThan(435);
    expect(hitBoxWidth).toBeGreaterThan(19);
    expect(hitBoxWidth).toBeLessThan(21);
  });


  it('freezes dock debug data before copying while the mouse keeps moving', () => {
    window.localStorage.setItem('dock-debug', '1');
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
      left: 10,
      right: 310,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      right: 310,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 260,
      right: 300,
      top: 12,
      bottom: 28,
      width: 40,
      height: 16,
      x: 260,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 80, clientY: 20 });
    });

    const freezeButton = container.querySelector(
      '[data-testid="dock-debug-freeze"]'
    );
    if (!(freezeButton instanceof HTMLElement)) {
      throw new Error('freeze button not found');
    }

    act(() => {
      fireEvent.click(freezeButton);
      fireEvent.mouseMove(scroll, { clientX: 180, clientY: 20 });
    });

    const panel = container.querySelector('[data-testid="dock-debug-panel"]');
    expect(panel?.textContent).toContain('mode: frozen');
    expect(panel?.textContent).toContain('pointer.clientX: 80');
    expect(panel?.textContent).not.toContain('pointer.clientX: 180');
  });


  it('documents Shift key debug shortcuts in the dock debug panel', () => {
    window.localStorage.setItem('dock-debug', '1');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<DockTimeline {...defaultProps} />);
    });

    const panel = container.querySelector('[data-testid="dock-debug-panel"]');
    expect(panel?.textContent).toContain('Shift+D');
    expect(panel?.textContent).toContain('Freeze');
    expect(panel?.textContent).toContain('Shift+C');
    expect(panel?.textContent).toContain('Copy');
  });


  it('freezes and copies dock debug data from Shift key shortcuts without moving the pointer', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    });
    window.localStorage.setItem('dock-debug', '1');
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
      left: 10,
      right: 310,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      right: 310,
      top: 0,
      bottom: 40,
      width: 300,
      height: 40,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(positionLabel, 'getBoundingClientRect').mockReturnValue({
      left: 260,
      right: 300,
      top: 12,
      bottom: 28,
      width: 40,
      height: 16,
      x: 260,
      y: 12,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(scroll, { clientX: 80, clientY: 20 });
      fireEvent.keyDown(window, { key: 'D', shiftKey: true });
      fireEvent.mouseMove(scroll, { clientX: 180, clientY: 20 });
      fireEvent.keyDown(window, { key: 'C', shiftKey: true });
    });

    const panel = container.querySelector('[data-testid="dock-debug-panel"]');
    expect(panel?.textContent).toContain('mode: frozen');
    expect(panel?.textContent).toContain('pointer.clientX: 80');
    expect(panel?.textContent).not.toContain('pointer.clientX: 180');
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0]?.[0] ?? '';
    expect(copiedText).toContain('mode: frozen');
    expect(copiedText).toContain('pointer.clientX: 80');
    expect(copiedText).not.toContain('pointer.clientX: 180');
  });
});
