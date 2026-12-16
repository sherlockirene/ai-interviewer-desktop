// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PerformanceIsolationDemoPage } from '../PerformanceIsolationDemoPage';
import { createPerformanceIsolationDemoRuntime } from '../performanceIsolationDemoStore';

const readCount = (container: HTMLElement, testId: string): number => {
  const element = container.querySelector(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`Missing metric ${testId}`);
  return Number(element.textContent);
};

describe('PerformanceIsolationDemoPage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('在应用根节点禁止页面溢出时提供独立的纵向滚动容器', () => {
    vi.useFakeTimers();
    const runtime = createPerformanceIsolationDemoRuntime();
    const { container } = render(<PerformanceIsolationDemoPage runtime={runtime} />);
    const page = container.querySelector(
      '[data-testid="performance-isolation-demo"]'
    );

    expect(page?.className).toContain('h-screen');
    expect(page?.className).toContain('overflow-y-auto');
    expect(page?.className).not.toContain('min-h-screen');

    act(() => {
      runtime.reset();
    });
  });

  it('三种模式展示相同回答，但静态区域的更新次数不同', async () => {
    vi.useFakeTimers();
    const runtime = createPerformanceIsolationDemoRuntime({
      /** 中文：测试用原始增量间隔。 */
      rawIntervalMs: 5,
      /** 中文：测试用页面交付间隔。 */
      deliveryIntervalMs: 20,
      /** 中文：测试用模拟流持续时间。 */
      durationMs: 100,
    });
    const { container } = render(<PerformanceIsolationDemoPage runtime={runtime} />);

    const initialBaselineContext = readCount(
      container,
      'demo-baseline-context-render-count'
    );
    const initialMemoContext = readCount(
      container,
      'demo-memo-context-render-count'
    );
    const initialIsolatedContext = readCount(
      container,
      'demo-isolated-context-render-count'
    );
    const initialIsolatedColumn = readCount(
      container,
      'demo-isolated-column-render-count'
    );

    fireEvent.click(container.querySelector('[data-testid="demo-start"]')!);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    const baselineText =
      container.querySelector('[data-testid="demo-baseline-answer-text"]')
        ?.textContent;
    const memoText =
      container.querySelector('[data-testid="demo-memo-answer-text"]')?.textContent;
    const isolatedText =
      container.querySelector('[data-testid="demo-isolated-answer-text"]')
        ?.textContent;

    expect(baselineText).toBeTruthy();
    expect(memoText).toBe(baselineText);
    expect(isolatedText).toBe(baselineText);
    expect(
      readCount(container, 'demo-baseline-context-render-count')
    ).toBeGreaterThan(initialBaselineContext);
    expect(
      readCount(container, 'demo-memo-context-render-count')
    ).toBe(initialMemoContext);
    expect(
      readCount(container, 'demo-isolated-context-render-count')
    ).toBe(initialIsolatedContext);
    expect(
      readCount(container, 'demo-isolated-column-render-count')
    ).toBe(initialIsolatedColumn);
    expect(
      readCount(container, 'demo-baseline-column-render-count')
    ).toBeGreaterThan(initialIsolatedColumn);
    expect(readCount(container, 'demo-memo-column-render-count')).toBeGreaterThan(
      initialIsolatedColumn
    );
    expect(
      readCount(container, 'demo-baseline-answer-render-count')
    ).toBeGreaterThan(1);
    expect(
      readCount(container, 'demo-isolated-answer-render-count')
    ).toBeGreaterThan(1);
    expect(
      readCount(container, 'demo-memo-answer-render-count')
    ).toBeGreaterThan(1);
    expect(
      readCount(container, 'demo-raw-delta-count')
    ).toBeGreaterThan(readCount(container, 'demo-delivered-snapshot-count'));
  });

  it('停止和重置后页面仍可重新启动模拟流', async () => {
    vi.useFakeTimers();
    const runtime = createPerformanceIsolationDemoRuntime({
      /** 中文：测试用原始增量间隔。 */
      rawIntervalMs: 5,
      /** 中文：测试用页面交付间隔。 */
      deliveryIntervalMs: 20,
      /** 中文：测试用模拟流持续时间。 */
      durationMs: 500,
    });
    const { container } = render(<PerformanceIsolationDemoPage runtime={runtime} />);

    fireEvent.click(container.querySelector('[data-testid="demo-start"]')!);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    fireEvent.click(container.querySelector('[data-testid="demo-stop"]')!);
    expect(
      container.querySelector('[data-testid="demo-phase"]')?.textContent
    ).toContain('已停止');

    fireEvent.click(container.querySelector('[data-testid="demo-reset"]')!);
    expect(
      container.querySelector('[data-testid="demo-phase"]')?.textContent
    ).toContain('未开始');
    fireEvent.click(container.querySelector('[data-testid="demo-start"]')!);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    expect(
      container.querySelector('[data-testid="demo-phase"]')?.textContent
    ).toContain('已完成');
  });
});
