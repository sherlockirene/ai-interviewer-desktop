// @vitest-environment jsdom
// 验证真实 ChartFrame 在视口、导航与动画帧之间只执行最新绘图。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const { chart, initialize } = vi.hoisted(() => {
  const chart = {
    dispose: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    resize: vi.fn(),
    setOption: vi.fn(),
    getHeight: () => 100,
    getWidth: () => 200,
  };
  return { chart, initialize: vi.fn(() => chart) };
});
vi.mock('echarts/core', () => ({ init: initialize, use: vi.fn() }));
import { ChartFrame } from '../ChartFrame';
import { ChartViewportScope } from '../ChartViewportScope';

let root: ReturnType<typeof createRoot>, host: HTMLElement;
let observers: {
  callback: IntersectionObserverCallback;
  target?: Element;
  options?: IntersectionObserverInit;
  disconnected: boolean;
}[];
let frames: Map<number, FrameRequestCallback>, nextId: number;
const tick = () => {
  const callbacks = [...frames.values()];
  frames.clear();
  act(() => {
    for (const cb of callbacks) cb(0);
  });
};
const visible = (value: boolean) =>
  act(() => {
    for (const observer of observers) {
      if (!observer.disconnected)
        observer.callback(
          [
            { target: observer.target, isIntersecting: value },
          ] as IntersectionObserverEntry[],
          {} as IntersectionObserver
        );
    }
  });
const intersectWithMargin = (rootMargin: string, value: boolean) =>
  act(() => {
    for (const observer of observers) {
      if (!observer.disconnected && observer.options?.rootMargin === rootMargin)
        observer.callback(
          [{ target: observer.target, isIntersecting: value }] as IntersectionObserverEntry[],
          {} as IntersectionObserver
        );
    }
  });
const prewarm = (value: boolean) =>
  intersectWithMargin('240px 0px', value);
const enterViewport = (value: boolean) =>
  intersectWithMargin('0px', value);
const draw = (score: number, key = 'a', suspended = false) =>
  act(() =>
    root.render(
      <ChartViewportScope navigationKey={key} suspended={suspended}>
        <ChartFrame
          ariaLabel="测试图"
          fallbackItems={[]}
          option={{ series: [{ type: 'bar', data: [score] }] }}
        />
      </ChartViewportScope>
    )
  );
beforeEach(() => {
  observers = [];
  frames = new Map();
  nextId = 0;
  vi.clearAllMocks();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextId, callback);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      record: (typeof observers)[number];
      constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit
      ) {
        this.record = { callback, options, disconnected: false };
        observers.push(this.record);
      }
      observe(target: Element) {
        this.record.target = target;
      }
      disconnect() {
        this.record.disconnected = true;
      }
    }
  );
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('内部滚动容器作为预加载边界，不把窗口外的整轮图表同时激活', () => {
  host.setAttribute('data-chart-viewport-root', '');
  draw(1);
  expect(observers.map(observer => observer.options)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ root: host, rootMargin: '240px 0px' }),
      expect.objectContaining({ root: host, rootMargin: '0px' }),
    ])
  );
});

it('预热区提前初始化，但图表要滚入可视区域才揭示', () => {
  draw(1);
  const frame = host.querySelector<HTMLElement>('[data-chart-frame]');
  expect(frame?.dataset.chartReveal).toBe('pending');

  prewarm(true);
  tick();

  expect(initialize).toHaveBeenCalledOnce();
  expect(frame?.dataset.chartReveal).toBe('pending');

  enterViewport(true);
  tick();
  expect(frame?.dataset.chartReveal).toBe('visible');
});

it('切换会话时重置揭示状态，避免显示上一会话的旧图表', () => {
  draw(1);
  prewarm(true);
  tick();
  enterViewport(true);
  tick();
  const frame = host.querySelector<HTMLElement>('[data-chart-frame]');
  expect(frame?.dataset.chartReveal).toBe('visible');

  draw(2, 'b', true);
  expect(frame?.dataset.chartReveal).toBe('pending');
  tick();
  expect(frame?.dataset.chartReveal).toBe('pending');

  draw(2, 'b');
  prewarm(true);
  tick();
  expect(frame?.dataset.chartReveal).toBe('pending');
  enterViewport(true);
  tick();
  expect(frame?.dataset.chartReveal).toBe('visible');
  expect(chart.setOption.mock.calls.at(-1)?.[0].series[0].data).toEqual([2]);
});

it('同一帧中的连续更新仅绘制最后快照', () => {
  draw(1);
  visible(true);
  draw(2);
  draw(3);
  tick();
  expect(chart.setOption).toHaveBeenCalledOnce();
  expect(chart.setOption.mock.calls.at(-1)?.[0].series[0].data).toEqual([3]);
});

it('离开视口暂停更新，重入只绘制最新数据，不重复创建实例', () => {
  draw(1);
  visible(true);
  expect(initialize).not.toHaveBeenCalled();
  tick();
  expect(initialize).toHaveBeenCalledOnce();
  expect(chart.setOption).toHaveBeenCalledOnce();
  visible(false);
  draw(2);
  draw(3);
  tick();
  expect(chart.setOption).toHaveBeenCalledOnce();
  expect(chart.dispose).not.toHaveBeenCalled();
  visible(true);
  tick();
  expect(initialize).toHaveBeenCalledOnce();
  expect(chart.setOption).toHaveBeenCalledTimes(2);
  expect(chart.setOption.mock.calls.at(-1)?.[0].series[0].data).toEqual([3]);
});

it('会话切换取消旧工作，并重置旧会话的可见状态', () => {
  draw(1);
  visible(true);
  draw(2, 'b', true);
  tick();
  expect(initialize).not.toHaveBeenCalled();
  draw(2, 'b');
  tick();
  expect(initialize).not.toHaveBeenCalled();
  visible(true);
  tick();
  expect(chart.setOption.mock.calls.at(-1)?.[0].series[0].data).toEqual([2]);
});

it('离开视口立即取消尚未执行的更新，卸载后不执行迟到任务', () => {
  draw(1);
  visible(true);
  visible(false);
  tick();
  expect(initialize).not.toHaveBeenCalled();
  visible(true);
  act(() => root.unmount());
  tick();
  expect(initialize).not.toHaveBeenCalled();
});

it('同一 option 无关重渲染不重新读取计算样式或 setOption', () => {
  const option = { series: [{ type: 'bar', data: [1] }] };
  const render = (label: string) =>
    act(() =>
      root.render(
        <ChartFrame ariaLabel={label} option={option} fallbackItems={[]} />
      )
    );
  render('first');
  visible(true);
  tick();
  const spy = vi.spyOn(window, 'getComputedStyle');
  spy.mockClear();
  render('second');
  tick();
  expect(chart.setOption).toHaveBeenCalledOnce();
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});

it('仅数据变化复用已解析主题，避免每次更新都读取计算样式', () => {
  draw(1);
  visible(true);
  tick();
  const spy = vi.spyOn(window, 'getComputedStyle');
  spy.mockClear();
  draw(2);
  tick();
  expect(chart.setOption).toHaveBeenCalledTimes(2);
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});
