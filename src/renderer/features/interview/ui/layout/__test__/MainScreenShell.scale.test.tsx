// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MainScreenShell } from '../MainScreenShell';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

describe('MainScreenShell startup scale', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    Reflect.deleteProperty(window, 'App');
    document.body.innerHTML = '';
  });

  it('computes ui scale once at startup and keeps it stable after resize', async () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1920,
    });
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      writable: true,
      value: 2,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MainScreenShell
          isReplayListCollapsed={false}
          sidebar={<div>sidebar</div>}
          content={<div>content</div>}
          statusBar={<div>status</div>}
          pendingQuestion={null}
          dialogs={null}
          quickControls={null}
          notifications={null}
        />
      );
      await Promise.resolve();
    });

    const shell = container.querySelector('main');
    expect(container.querySelector('[data-testid="main-shell-status-bar"]')?.className).toContain('status-bar-layer');
    if (!shell) {
      throw new Error('Main shell not found');
    }
    const initialZoom = shell.style.zoom;
    const initialZoomValue = Number.parseFloat(initialZoom);
    expect(initialZoomValue).toBeGreaterThan(1);
    expect(shell.style.width).toContain('vw');
    expect(shell.style.height).toContain('vh');

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 2560,
    });
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      writable: true,
      value: 1,
    });
    await act(async () => {
      root.render(
        <MainScreenShell
          isReplayListCollapsed={false}
          sidebar={<div>sidebar</div>}
          content={<div>content</div>}
          statusBar={<div>status</div>}
          pendingQuestion={null}
          dialogs={null}
          quickControls={null}
          notifications={null}
        />
      );
      await Promise.resolve();
    });

    expect(shell.style.zoom).toBe(initialZoom);
    expect(shell.style.width).toBe(
      `${Number((100 / initialZoomValue).toFixed(2))}vw`
    );
    expect(shell.style.height).toBe(
      `${Number((100 / initialZoomValue).toFixed(2))}vh`
    );
  });

  it('Windows frameless content fits the remaining window height below the titlebar', async () => {
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { runtime: { platform: 'win32' } },
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MainScreenShell
          isReplayListCollapsed={false}
          sidebar={<div>sidebar</div>}
          content={<div>content</div>}
          statusBar={<div>status</div>}
          pendingQuestion={null}
          dialogs={null}
          quickControls={null}
          notifications={null}
        />
      );
      await Promise.resolve();
    });

    const shell = container.querySelector('main');
    expect(shell?.className).toContain('h-full');
    expect(shell?.className).toContain('w-full');
    expect(shell?.style.width).toBe('100%');
    expect(shell?.style.height).toBe('100%');
    expect(shell?.style.zoom).not.toBe('');
    expect(container.querySelector('.absolute.inset-x-0.top-0.h-6')).toBeNull();
  });

  it('keeps content area as the outer scroll container', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MainScreenShell
          isReplayListCollapsed={false}
          sidebar={<div>sidebar</div>}
          content={<div>content</div>}
          statusBar={<div>status</div>}
          pendingQuestion={null}
          dialogs={null}
          quickControls={null}
          notifications={null}
        />
      );
      await Promise.resolve();
    });

    const contentArea = container.querySelector(
      '[data-testid="main-shell-content-scroll"]'
    );
    expect(contentArea).not.toBeNull();
    expect(contentArea?.className).toContain('overflow-y-auto');
    expect(contentArea?.className).toContain('main-content-fade-scroll');
  });

  it('tracks the floating composer height and updates the content clearance', async () => {
    let notify: ResizeObserverCallback | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { notify = callback; }
      observe() {}
      disconnect = disconnect;
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    try {
      await act(async () => {
        root.render(<MainScreenShell navigationKey="session-1" isReplayListCollapsed={false} sidebar={null} content={<div>正文</div>} statusBar={null} pendingQuestion={<div>输入</div>} dialogs={null} quickControls={null} notifications={null} />);
      });
      const lane = container.querySelector('[data-testid="main-shell-pending-lane"]') as HTMLElement;
      const column = lane.parentElement as HTMLElement;
      expect(column.dataset.hasSession).toBe('true');
      Object.defineProperty(lane, 'offsetHeight', { configurable: true, value: 180 });
      act(() => notify?.([], {} as ResizeObserver));
      expect(column.style.getPropertyValue('--pending-composer-height')).toBe('180px');
    } finally {
      act(() => root.unmount());
      mountedRoots.pop();
      expect(disconnect).toHaveBeenCalled();
      vi.unstubAllGlobals();
    }
  });

  it('marks shell while focus mode layout is active', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MainScreenShell
          isReplayListCollapsed={true}
          isFocusModeActive={true}
          sidebar={<div>sidebar</div>}
          content={<div>content</div>}
          statusBar={<div>status</div>}
          pendingQuestion={null}
          dialogs={null}
          quickControls={null}
          notifications={null}
        />
      );
      await Promise.resolve();
    });

    const shell = container.querySelector('[data-testid="main-screen-shell"]');
    expect(shell).not.toBeNull();
    expect(shell?.getAttribute('data-focus-mode')).toBe('true');
  });

  it('keeps pending question in bottom flow lane instead of fixed overlay', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MainScreenShell
          isReplayListCollapsed={false}
          sidebar={<div>sidebar</div>}
          content={<div>content</div>}
          statusBar={<div>status</div>}
          pendingQuestion={<div data-testid="pending-mock">pending</div>}
          dialogs={null}
          quickControls={null}
          notifications={null}
        />
      );
      await Promise.resolve();
    });

    const pendingLane = container.querySelector(
      '[data-testid="main-shell-pending-lane"]'
    ) as HTMLElement | null;
    expect(pendingLane).not.toBeNull();
    expect(pendingLane?.className).toContain('shrink-0');
    expect(pendingLane?.className).toContain('main-pending-fade-lane');
    expect(pendingLane?.className).not.toContain('pt-2');
    expect(pendingLane?.className).not.toContain('fixed');
    expect(pendingLane?.className).toContain('main-composer-lane');
    expect(pendingLane?.className).toContain('[scrollbar-gutter:stable]');
    expect(
      container
        .querySelector('[data-testid="main-shell-content-scroll"]')
        ?.className
    ).toContain('[scrollbar-gutter:stable]');
    expect(pendingLane?.querySelector('[data-testid="pending-mock"]')).not.toBeNull();
  });
});
