// @vitest-environment jsdom
import { createRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { ResizableSplitter } from '../ResizableSplitter';

// Helper to flush RAF callbacks
function flushRAF() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

describe('ResizableSplitter', () => {
  it('renders with correct base styles', () => {
    const html = renderToString(
      <ResizableSplitter
        leftWidthPercent={70}
        onResize={vi.fn()}
      />
    );
    expect(html).toContain('w-[2px]');
    expect(html).toContain('cursor-col-resize');
    expect(html).toContain('hover:bg-[var(--ui-neutral-hover)]');
  });

  it('renders with correct default width', () => {
    const html = renderToString(
      <ResizableSplitter
        leftWidthPercent={70}
        onResize={vi.fn()}
      />
    );
    expect(html).toContain('data-left-width-percent="70"');
  });

  it('accepts minLeftPercent and maxLeftPercent props', () => {
    const html = renderToString(
      <ResizableSplitter
        leftWidthPercent={60}
        onResize={vi.fn()}
        minLeftPercent={50}
        maxLeftPercent={80}
      />
    );
    expect(html).toBeTruthy();
  });
});

describe('ResizableSplitter - drag behavior', () => {
  function createContainer() {
    const container = document.createElement('div');
    container.style.width = '1000px';
    container.style.height = '400px';
    container.style.display = 'flex';
    document.body.appendChild(container);
    return container;
  }

  function cleanup(container: HTMLElement, root: ReturnType<typeof createRoot>) {
    act(() => root.unmount());
    container.remove();
  }

  it('calls onResize when dragging right', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onResize = vi.fn();

    act(() => {
      root.render(
        <ResizableSplitter
          leftWidthPercent={70}
          onResize={onResize}
          minLeftPercent={50}
          maxLeftPercent={80}
        />
      );
    });

    const splitter = container.querySelector('[data-resizable-splitter]');
    expect(splitter).not.toBeNull();

    // 模拟 mousedown
    act(() => {
      splitter?.dispatchEvent(
        new MouseEvent('mousedown', {
          clientX: 500,
          bubbles: true,
        })
      );
    });

    // 模拟 mousemove (向右拖拽 100px = 10%)
    act(() => {
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: 600,
          bubbles: true,
        })
      );
    });

    // 等待 RAF 执行
    await flushRAF();

    expect(onResize).toHaveBeenCalled();
    const lastCall = onResize.mock.calls[onResize.mock.calls.length - 1];
    expect(lastCall[0]).toBeGreaterThan(70);

    cleanup(container, root);
  });

  it('uses the explicit workspace width instead of a narrow gutter parent', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const measurementRootRef = createRef<HTMLDivElement>();
    const onResize = vi.fn();

    Object.defineProperty(container, 'offsetWidth', {
      configurable: true,
      value: 1_000,
    });

    act(() => {
      root.render(
        <div ref={measurementRootRef}>
          <div style={{ width: '2px' }}>
            <ResizableSplitter
              leftWidthPercent={20}
              maxLeftPercent={40}
              measurementRootRef={measurementRootRef}
              minLeftPercent={15}
              onResize={onResize}
            />
          </div>
        </div>
      );
    });

    const measurementRoot = measurementRootRef.current;
    expect(measurementRoot).not.toBeNull();
    Object.defineProperty(measurementRoot as HTMLDivElement, 'offsetWidth', {
      configurable: true,
      value: 1_000,
    });

    const splitter = container.querySelector('[data-resizable-splitter]');
    act(() => {
      splitter?.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, clientX: 200 })
      );
    });
    act(() => {
      document.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, clientX: 300 })
      );
    });
    await flushRAF();

    expect(onResize).toHaveBeenLastCalledWith(30);
    cleanup(container, root);
  });

  it('respects minLeftPercent boundary', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onResize = vi.fn();

    act(() => {
      root.render(
        <ResizableSplitter
          leftWidthPercent={55}
          onResize={onResize}
          minLeftPercent={50}
          maxLeftPercent={80}
        />
      );
    });

    const splitter = container.querySelector('[data-resizable-splitter]');

    act(() => {
      splitter?.dispatchEvent(
        new MouseEvent('mousedown', {
          clientX: 500,
          bubbles: true,
        })
      );
    });

    // 尝试向左拖拽超过最小值
    act(() => {
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: 300,
          bubbles: true,
        })
      );
    });

    // 等待 RAF 执行
    await flushRAF();

    const calls = onResize.mock.calls;
    const lastValue = calls[calls.length - 1][0];
    expect(lastValue).toBeGreaterThanOrEqual(50);

    cleanup(container, root);
  });

  it('calls onResizeEnd when drag ends', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();

    act(() => {
      root.render(
        <ResizableSplitter
          leftWidthPercent={70}
          onResize={onResize}
          onResizeEnd={onResizeEnd}
        />
      );
    });

    const splitter = container.querySelector('[data-resizable-splitter]');

    act(() => {
      splitter?.dispatchEvent(
        new MouseEvent('mousedown', {
          clientX: 500,
          bubbles: true,
        })
      );
    });

    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    expect(onResizeEnd).toHaveBeenCalled();
    cleanup(container, root);
  });

  it('sets user-select none on body during drag', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <ResizableSplitter leftWidthPercent={70} onResize={vi.fn()} />
      );
    });

    const splitter = container.querySelector('[data-resizable-splitter]');

    act(() => {
      splitter?.dispatchEvent(
        new MouseEvent('mousedown', {
          clientX: 500,
          bubbles: true,
        })
      );
    });

    expect(document.body.style.userSelect).toBe('none');
    expect(document.body.style.cursor).toBe('col-resize');

    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    expect(document.body.style.userSelect).toBe('');
    expect(document.body.style.cursor).toBe('');

    cleanup(container, root);
  });
});
