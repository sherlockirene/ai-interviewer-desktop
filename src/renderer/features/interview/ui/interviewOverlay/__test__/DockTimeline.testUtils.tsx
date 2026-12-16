// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, vi } from 'vitest';
import type { DockTimeline } from '../DockTimeline';

export const mountedRoots: ReturnType<typeof createRoot>[] = [];

export let capturedObserverCallback: IntersectionObserverCallback | null = null;
export let mockObserve: ReturnType<typeof vi.fn>;
export let mockDisconnect: ReturnType<typeof vi.fn>;
export let MockIntersectionObserver: ReturnType<typeof vi.fn>;

export function setupIntersectionObserverMock() {
  mockObserve = vi.fn();
  mockDisconnect = vi.fn();
  capturedObserverCallback = null;
  MockIntersectionObserver = vi.fn().mockImplementation(
    (callback: IntersectionObserverCallback) => {
      capturedObserverCallback = callback;
      return {
        observe: mockObserve,
        disconnect: mockDisconnect,
        unobserve: vi.fn(),
        takeRecords: vi.fn().mockReturnValue([]),
        root: null,
        rootMargin: '',
        thresholds: [],
      };
    }
  );
  window.IntersectionObserver =
    MockIntersectionObserver as unknown as typeof IntersectionObserver;
}

export function fireIntersection(isIntersecting: boolean) {
  if (!capturedObserverCallback) {
    throw new Error('IntersectionObserver not created yet');
  }
  act(() => {
    capturedObserverCallback!(
      [
        {
          isIntersecting,
          target: document.createElement('div'),
        } as unknown as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver
    );
  });
}

export function mockMarkerRects(
  container: HTMLElement,
  rects: Array<{ left: number; right: number }>
) {
  const markers = Array.from(
    container.querySelectorAll('[data-testid^="dock-timeline-marker-"]')
  );

  for (const [index, marker] of markers.entries()) {
    const markerRect = rects[index] ?? { left: 0, right: 0 };
    vi.spyOn(marker, 'getBoundingClientRect').mockReturnValue({
      left: markerRect.left,
      right: markerRect.right,
      top: 0,
      bottom: 20,
      width: markerRect.right - markerRect.left,
      height: 20,
      x: markerRect.left,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
  }
}

export const defaultProps = {
  activeCardIndex: 1,
  cardCount: 3,
  totalCount: 3,
  isSingleCard: false,
  timelineItems: [
    { cardId: 'card-1', status: 'done' as const, absoluteIndex: 1 },
    { cardId: 'card-2', status: 'generating' as const, absoluteIndex: 2 },
    { cardId: 'card-3', status: 'error' as const, absoluteIndex: 3 },
  ],
  onSelectCardIndex: vi.fn(),
  timelineLabel: 'Card timeline',
  timelinePositionLabel: '{current} / {total}',
} satisfies React.ComponentProps<typeof DockTimeline>;

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  window.localStorage.clear();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});
