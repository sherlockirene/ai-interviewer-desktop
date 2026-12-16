// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ImageViewport } from '../ImageViewport';

const mountedRoots: ReturnType<typeof createRoot>[] = [];
let resizeCallback: ResizeObserverCallback | null = null;
const originalResizeObserver = globalThis.ResizeObserver;
const text = {
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  originalSize: 'Original size',
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  globalThis.ResizeObserver = originalResizeObserver;
  resizeCallback = null;
});

function installResizeObserver() {
  class TestResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      resizeCallback = callback;
    }

    observe() {}

    unobserve() {}

    disconnect() {}
  }
  globalThis.ResizeObserver =
    TestResizeObserver as unknown as typeof ResizeObserver;
}

function createPointerEvent(
  type: string,
  input: { clientX: number; clientY: number; pointerId: number }
): MouseEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: input.clientX,
    clientY: input.clientY,
  });
  Object.defineProperty(event, 'pointerId', { value: input.pointerId });
  return event;
}

function renderViewport(
  imageSize = { width: 2000, height: 1000 },
  viewportSize = { width: 1000, height: 700 }
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(
      <ImageViewport
        source="data:image/png;base64,abc"
        alt="Image 1"
        imageKey="image-1"
        text={text}
        onLoadError={vi.fn()}
      />
    );
  });
  const viewport = container.querySelector(
    '[data-testid="image-lightbox-viewport"]'
  ) as HTMLDivElement;
  const image = container.querySelector('img') as HTMLImageElement;
  Object.defineProperties(viewport, {
    clientWidth: { configurable: true, value: viewportSize.width },
    clientHeight: { configurable: true, value: viewportSize.height },
    scrollWidth: { configurable: true, value: imageSize.width },
    scrollHeight: { configurable: true, value: imageSize.height },
  });
  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: imageSize.width },
    naturalHeight: { configurable: true, value: imageSize.height },
  });
  act(() => image.dispatchEvent(new Event('load')));
  return { container, viewport, image };
}

describe('ImageViewport', () => {
  it('fits a large image inside the viewport', () => {
    const { container, image } = renderViewport();

    expect(container.textContent).toContain('50%');
    expect(image.style.width).toBe('1000px');
    expect(image.style.height).toBe('500px');
  });

  it('supports fixed zoom steps and restoring original size', () => {
    const { container } = renderViewport();
    const zoomIn = container.querySelector(
      '[data-testid="image-lightbox-zoom-in"]'
    ) as HTMLButtonElement;
    const original = container.querySelector(
      '[data-testid="image-lightbox-original"]'
    ) as HTMLButtonElement;

    act(() => zoomIn.click());
    expect(container.textContent).toContain('75%');
    act(() => original.click());
    expect(container.textContent).toContain('100%');
  });

  it('does not enlarge a deeply fitted image when zooming out', () => {
    const { container } = renderViewport({ width: 10000, height: 5000 });
    const zoomOut = container.querySelector(
      '[data-testid="image-lightbox-zoom-out"]'
    ) as HTMLButtonElement;

    expect(container.textContent).toContain('10%');
    expect(zoomOut.disabled).toBe(true);
    act(() => zoomOut.click());
    expect(container.textContent).toContain('10%');
  });

  it('updates scroll position while dragging an overflowing image', () => {
    const { viewport } = renderViewport();
    viewport.scrollLeft = 300;
    viewport.scrollTop = 200;

    act(() => {
      viewport.dispatchEvent(
        createPointerEvent('pointerdown', {
          pointerId: 1,
          clientX: 400,
          clientY: 300,
        })
      );
      viewport.dispatchEvent(
        createPointerEvent('pointermove', {
          pointerId: 1,
          clientX: 350,
          clientY: 250,
        })
      );
    });

    expect(viewport.scrollLeft).toBe(350);
    expect(viewport.scrollTop).toBe(250);
  });

  it('recalculates fit scale when the viewport size changes', () => {
    installResizeObserver();
    const { container, viewport } = renderViewport();
    Object.defineProperties(viewport, {
      clientWidth: { configurable: true, value: 500 },
      clientHeight: { configurable: true, value: 700 },
    });

    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });

    expect(container.textContent).toContain('25%');
  });

  it('keeps a manual scale when the viewport size changes', () => {
    installResizeObserver();
    const { container, viewport } = renderViewport();
    const zoomIn = container.querySelector(
      '[data-testid="image-lightbox-zoom-in"]'
    ) as HTMLButtonElement;
    act(() => zoomIn.click());
    Object.defineProperties(viewport, {
      clientWidth: { configurable: true, value: 500 },
      clientHeight: { configurable: true, value: 700 },
    });

    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });

    expect(container.textContent).toContain('75%');
  });
});
