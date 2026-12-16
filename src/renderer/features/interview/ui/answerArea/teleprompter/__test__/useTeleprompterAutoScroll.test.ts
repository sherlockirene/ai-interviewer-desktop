// TDD Tests for useTeleprompterAutoScroll hook
// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import {
  useTeleprompterAutoScroll,
  TELEPROMPTER_AUTO_SCROLL_TEXT,
  type UseTeleprompterAutoScrollReturn,
} from '../useTeleprompterAutoScroll';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

interface RenderOptions {
  autoScroll: boolean;
  scrollSpeed: number;
  contentKey?: string;
}

const renderHookProbe = (options: RenderOptions) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  const mockDiv = document.createElement('div');
  Object.defineProperty(mockDiv, 'scrollTop', {
    value: 0,
    writable: true,
  });
  Object.defineProperty(mockDiv, 'scrollHeight', {
    value: 1000,
    writable: true,
  });
  Object.defineProperty(mockDiv, 'clientHeight', {
    value: 300,
    writable: true,
  });

  const scrollRef = { current: mockDiv as HTMLDivElement };
  const snapshots: UseTeleprompterAutoScrollReturn[] = [];

  function Probe() {
    const state = useTeleprompterAutoScroll({
      scrollRef,
      autoScroll: options.autoScroll,
      scrollSpeed: options.scrollSpeed,
      contentKey: options.contentKey,
    });
    snapshots.push(state);
    return null;
  }

  act(() => {
    root.render(React.createElement(Probe));
  });

  return { snapshots, scrollRef };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.useRealTimers();
});

beforeEach(() => {
  vi.useFakeTimers();
});

describe('useTeleprompterAutoScroll', () => {
  it('returns initial state with autoScroll disabled', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: false,
      scrollSpeed: 5,
    });

    expect(snapshots[0].isPaused).toBe(false);
    expect(snapshots[0].isAtBottom).toBe(false);
  });

  it('returns initial state with autoScroll enabled', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    expect(snapshots[0].isPaused).toBe(false);
    expect(snapshots[0].isAtBottom).toBe(false);
  });

  it('starts auto scrolling when autoScroll is enabled', () => {
    const { snapshots, scrollRef } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    const initialScrollTop = scrollRef.current.scrollTop;

    act(() => {
      vi.advanceTimersByTime(50);
    });

    expect(scrollRef.current.scrollTop).toBeGreaterThan(initialScrollTop);
  });

  it('does not auto scroll when autoScroll is disabled', () => {
    const { snapshots, scrollRef } = renderHookProbe({
      autoScroll: false,
      scrollSpeed: 5,
    });

    const initialScrollTop = scrollRef.current.scrollTop;

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(scrollRef.current.scrollTop).toBe(initialScrollTop);
  });

  it('scrolls faster with higher scrollSpeed', () => {
    const { scrollRef: slowScrollRef } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 1,
    });

    const { scrollRef: fastScrollRef } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 10,
    });

    const slowInitial = slowScrollRef.current.scrollTop;
    const fastInitial = fastScrollRef.current.scrollTop;

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const slowDelta = slowScrollRef.current.scrollTop - slowInitial;
    const fastDelta = fastScrollRef.current.scrollTop - fastInitial;

    expect(fastDelta).toBeGreaterThan(slowDelta);
  });

  it('pauses auto scroll on manual scroll', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    // Simulate manual scroll
    act(() => {
      snapshots[snapshots.length - 1].handleScroll();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(true);
  });

  it('resumes auto scroll after manual scroll pause', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    // Simulate manual scroll
    act(() => {
      snapshots[snapshots.length - 1].handleScroll();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(true);

    // Wait for pause timeout
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(false);
  });

  it('pauses auto scroll on mouse enter', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    act(() => {
      snapshots[snapshots.length - 1].handleMouseEnter();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(true);
  });

  it('resumes auto scroll on mouse leave', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    act(() => {
      snapshots[snapshots.length - 1].handleMouseEnter();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(true);

    act(() => {
      snapshots[snapshots.length - 1].handleMouseLeave();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(false);
  });

  it('detects when scrolled to bottom', () => {
    const { snapshots, scrollRef } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    // Scroll to bottom: scrollTop >= scrollHeight - clientHeight
    scrollRef.current.scrollTop = 700; // 1000 - 300 = 700

    act(() => {
      snapshots[snapshots.length - 1].handleScroll();
    });

    expect(snapshots[snapshots.length - 1].isAtBottom).toBe(true);
  });

  it('does not auto scroll when at bottom', () => {
    const { snapshots, scrollRef } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    // Set to bottom
    scrollRef.current.scrollTop = 700;

    act(() => {
      snapshots[snapshots.length - 1].handleScroll();
    });

    expect(snapshots[snapshots.length - 1].isAtBottom).toBe(true);

    const scrollTopAtBottom = scrollRef.current.scrollTop;

    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Should stay at bottom (not increase further)
    expect(scrollRef.current.scrollTop).toBe(scrollTopAtBottom);
  });

  it('provides status text for UI display', () => {
    expect(typeof TELEPROMPTER_AUTO_SCROLL_TEXT.status).toBe('object');
    expect(TELEPROMPTER_AUTO_SCROLL_TEXT.status.paused).toBeDefined();
    expect(TELEPROMPTER_AUTO_SCROLL_TEXT.status.playing).toBeDefined();
    expect(TELEPROMPTER_AUTO_SCROLL_TEXT.status.completed).toBeDefined();
  });

  it('exposes pause and resume functions', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    expect(typeof snapshots[0].pause).toBe('function');
    expect(typeof snapshots[0].resume).toBe('function');
  });

  it('pause function pauses auto scroll', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    act(() => {
      snapshots[snapshots.length - 1].pause();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(true);
  });

  it('resume function resumes auto scroll', () => {
    const { snapshots } = renderHookProbe({
      autoScroll: true,
      scrollSpeed: 5,
    });

    act(() => {
      snapshots[snapshots.length - 1].pause();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(true);

    act(() => {
      snapshots[snapshots.length - 1].resume();
    });

    expect(snapshots[snapshots.length - 1].isPaused).toBe(false);
  });
});
