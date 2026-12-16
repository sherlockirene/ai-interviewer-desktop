// ChartFrame 生命周期、可访问性与降级行为测试。
// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { chartInstance, initChart } = vi.hoisted(() => {
  const instance = {
    dispose: vi.fn(),
    getHeight: vi.fn(() => 218),
    getWidth: vi.fn(() => 500),
    off: vi.fn(),
    on: vi.fn(),
    resize: vi.fn(),
    setOption: vi.fn(),
  };
  return {
    chartInstance: instance,
    initChart: vi.fn(() => instance),
  };
});

vi.mock('echarts/core', () => ({
  init: initChart,
  use: vi.fn(),
}));

import { ChartFrame } from '../ChartFrame';
import { ChartScrollRevealCardContext } from '../ChartScrollRevealCard';

const roots: ReturnType<typeof createRoot>[] = [];
const originalMatchMedia = window.matchMedia;
const originalResizeObserver = globalThis.ResizeObserver;
let resizeCallback: ResizeObserverCallback | null = null;
let animateDescriptor: PropertyDescriptor | undefined;

/** 需要证明在生产缩放下保持逻辑坐标的事件名称。 */
type CoordinateEventName =
  | 'click'
  | 'mousewheel'
  | 'pointermove'
  | 'pointerout'
  | 'wheel';

/** 安装可控的窗口尺寸监听器，用于验证图表只调整尺寸。 */
const installResizeObserver = () => {
  class TestResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      resizeCallback = callback;
    }

    observe() {}

    disconnect() {}

    unobserve() {}
  }

  globalThis.ResizeObserver =
    TestResizeObserver as unknown as typeof ResizeObserver;
};

/** 配置用户是否要求减少非必要动画。 */
const installMotionPreference = (reduced: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
};

/** 挂载图表并返回测试容器。 */
const renderChart = (onDataSelect?: (id: string) => void) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(
      <ChartFrame
        ariaLabel="回答质量五维图"
        option={{ series: [{ type: 'radar' }] }}
        fallbackItems={[
          { label: '切题度', value: 80 },
          { label: '可靠性', value: 75 },
        ]}
        onDataSelect={onDataSelect}
      />
    );
  });
  return { container, root };
};

/**
 * 派发缩放后的浏览器事件并读取共享层写入的逻辑坐标。
 *
 * @param eventName ZRender 在 Electron 中可能注册的原生事件名称。
 * @param scale 图表所在主界面的 CSS 缩放比例。
 */
const readNormalizedCoordinates = (
  eventName: CoordinateEventName,
  scale: number
): { zrX?: number; zrY?: number } => {
  const { container } = renderChart();
  const chart = container.querySelector<HTMLElement>('[data-chart-frame]');
  if (!chart) throw new Error('缺少图表容器');
  const left = 73;
  const top = 41;
  const width = 500 * scale;
  const height = 218 * scale;
  vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
    bottom: top + height,
    height,
    left,
    right: left + width,
    toJSON: () => ({}),
    top,
    width,
    x: left,
    y: top,
  });
  let normalized: { zrX?: number; zrY?: number } = {};
  chart.addEventListener(eventName, event => {
    normalized = event as MouseEvent & { zrX?: number; zrY?: number };
  });

  chart.dispatchEvent(
    new MouseEvent(eventName, {
      bubbles: true,
      clientX: left + 219 * scale,
      clientY: top + 109 * scale,
    })
  );

  return normalized;
};

beforeEach(() => {
  // 此文件专测实例行为；真实逐帧调度由 viewport/scheduler 测试覆盖。
  vi.stubGlobal('requestAnimationFrame', undefined);
  installResizeObserver();
  installMotionPreference(false);
  animateDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'animate'
  );
  chartInstance.dispose.mockReset();
  chartInstance.getHeight.mockReset().mockReturnValue(218);
  chartInstance.getWidth.mockReset().mockReturnValue(500);
  chartInstance.off.mockReset();
  chartInstance.on.mockReset();
  chartInstance.resize.mockReset();
  chartInstance.setOption.mockReset();
  initChart.mockClear();
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  window.matchMedia = originalMatchMedia;
  globalThis.ResizeObserver = originalResizeObserver;
  if (animateDescriptor)
    Object.defineProperty(HTMLElement.prototype, 'animate', animateDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  resizeCallback = null;
  vi.unstubAllGlobals();
});

describe('ChartFrame', () => {
  it('外层卡片负责显现时图表画布保持静止，不创建第二个动画', () => {
    const scrollRoot = document.createElement('main');
    scrollRoot.dataset.chartViewportRoot = '';
    Object.defineProperties(scrollRoot, {
      clientHeight: { configurable: true, value: 400 },
      offsetHeight: { configurable: true, value: 400 },
      scrollHeight: { configurable: true, value: 1200 },
    });
    const container = document.createElement('div');
    scrollRoot.append(container);
    document.body.append(scrollRoot);

    const animate = vi.fn(function () {
      return {
        cancel: vi.fn(),
        currentTime: 0,
        pause: vi.fn(),
      } as unknown as Animation;
    });
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value: animate,
    });

    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <ChartScrollRevealCardContext.Provider value={true}>
          <ChartFrame
            ariaLabel="整卡显现图表"
            option={{ series: [] }}
            fallbackItems={[]}
          />
        </ChartScrollRevealCardContext.Provider>
      )
    );

    const chart = container.querySelector<HTMLElement>('[data-chart-frame]');
    expect(chart?.style.opacity).toBe('1');
    expect(chart?.style.transform).toBe('none');
    expect(animate).not.toHaveBeenCalled();
  });

  it('整卡负责显现时可关闭内部动画，仍绘制图表且保持完全可见', () => {
    const { container, root } = renderChart();
    act(() =>
      root.render(
        <ChartFrame
          ariaLabel="整卡图表"
          option={{ series: [] }}
          fallbackItems={[]}
          scrollReveal={false}
        />
      )
    );
    const chart = container.querySelector<HTMLElement>('[data-chart-frame]');
    expect(chart?.style.opacity).toBe('1');
    expect(chart?.style.transform).toBe('none');
    expect(chart?.hasAttribute('data-chart-scroll-driven')).toBe(false);
    expect(chartInstance.setOption).toHaveBeenCalled();
  });
  it('严格模式重建实例后仍为新实例应用完整配置', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StrictMode><ChartFrame ariaLabel="严格模式" option={{ series: [] }} fallbackItems={[]} /></StrictMode>));
    expect(initChart).toHaveBeenCalledTimes(2);
    expect(chartInstance.setOption).toHaveBeenCalledTimes(2);
  });
  it('屏外图表不初始化，接近视口后才初始化并配置，离开视口不重复创建', () => {
    const observers: {
      callback: IntersectionObserverCallback;
      options?: IntersectionObserverInit;
    }[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        observers.push({ callback, options });
      }
      observe() {}
      disconnect = disconnect;
    });
    try {
      renderChart();
      expect(initChart).not.toHaveBeenCalled();
      expect(chartInstance.setOption).not.toHaveBeenCalled();
      act(() => {
        const warmupObserver = observers.find(
          observer => observer.options?.rootMargin === '240px 0px'
        );
        warmupObserver?.callback(
          [{ isIntersecting: true }] as IntersectionObserverEntry[],
          {} as IntersectionObserver
        );
      });
      expect(initChart).toHaveBeenCalledTimes(1);
      expect(chartInstance.setOption).toHaveBeenCalledTimes(1);
      expect(disconnect).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('使用 SVG renderer 创建实例并在卸载时释放', () => {
    const { container } = renderChart();
    const chart = container.querySelector('[data-chart-frame]');

    expect(initChart).toHaveBeenCalledWith(chart, undefined, {
      renderer: 'svg',
    });
    expect(chartInstance.setOption).toHaveBeenCalledOnce();

    act(() => roots.at(-1)?.unmount());
    roots.pop();
    expect(chartInstance.dispose).toHaveBeenCalledOnce();
  });

  it.each(['wheel', 'mousewheel'] as const)(
    '%s 坐标校正监听使用 passive 选项，不阻塞页面滚动',
    eventName => {
      const addEventListener = vi.spyOn(
        HTMLElement.prototype,
        'addEventListener'
      );
      const { container } = renderChart();
      const chart = container.querySelector('[data-chart-frame]');
      const registrationIndex = addEventListener.mock.contexts.findIndex(
        (context, index) =>
          context === chart &&
          addEventListener.mock.calls[index]?.[0] === eventName
      );
      const registration = addEventListener.mock.calls[registrationIndex];

      try {
        expect(registration?.[2]).toEqual({ capture: true, passive: true });
      } finally {
        addEventListener.mockRestore();
      }
    }
  );

  it('卸载时先解绑图表事件，再销毁 ECharts 实例', () => {
    const cleanupOrder: string[] = [];
    chartInstance.off.mockImplementation(() => cleanupOrder.push('off'));
    chartInstance.dispose.mockImplementation(() =>
      cleanupOrder.push('dispose')
    );
    const { root } = renderChart(vi.fn());

    act(() => root.unmount());
    roots.pop();

    expect(cleanupOrder.indexOf('off')).toBeGreaterThanOrEqual(0);
    expect(cleanupOrder.indexOf('off')).toBeLessThan(
      cleanupOrder.indexOf('dispose')
    );
  });

  it('更新图表失败时通过卸载清理资源，且只销毁一次', () => {
    const cleanupOrder: string[] = [];
    chartInstance.off.mockImplementation(() => cleanupOrder.push('off'));
    chartInstance.dispose.mockImplementation(() =>
      cleanupOrder.push('dispose')
    );
    chartInstance.setOption.mockImplementationOnce(() => {
      throw new Error('invalid chart option');
    });

    const { container } = renderChart(vi.fn());

    expect(container.querySelector('[data-chart-fallback]')).not.toBeNull();
    expect(cleanupOrder).toEqual(['off', 'dispose']);
    expect(chartInstance.dispose).toHaveBeenCalledOnce();
  });

  it('提供图表语义和等价数据文本', () => {
    const { container } = renderChart();
    const chart = container.querySelector('[data-chart-frame]');
    const alternative = container.querySelector('[data-chart-alternative]');

    expect(chart?.getAttribute('role')).toBe('img');
    expect(chart?.getAttribute('aria-label')).toBe('回答质量五维图');
    expect(chart?.getAttribute('tabindex')).toBeNull();
    expect(alternative?.textContent).toContain('切题度80');
    expect(alternative?.textContent).toContain('可靠性75');
  });

  it('雷达轴名称点击不含 data 时仍返回稳定维度 ID', () => {
    const onDataSelect = vi.fn();
    renderChart(onDataSelect);
    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];

    clickHandler?.({ componentType: 'radar', name: 'reliability' });

    expect(onDataSelect).toHaveBeenCalledWith('reliability');
  });

  it('雷达数据端点点击不会把 series 名称当成维度 ID', () => {
    const onDataSelect = vi.fn();
    renderChart(onDataSelect);
    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];

    clickHandler?.({
      componentType: 'series',
      data: { value: [80, 75] },
      name: '当前回答',
    });

    expect(onDataSelect).not.toHaveBeenCalled();
  });

  it('尺寸变化时只调用 resize，不重放 setOption', () => {
    renderChart();
    chartInstance.setOption.mockClear();

    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });

    expect(chartInstance.resize).toHaveBeenCalledOnce();
    expect(chartInstance.setOption).not.toHaveBeenCalled();
  });

  it.each([1, 1.02, 1.12, 1.18])(
    'CSS 缩放比例 %s 下把非零偏移的可视坐标校正为逻辑坐标',
    scale => {
      const normalized = readNormalizedCoordinates('pointermove', scale);

      expect(normalized.zrX).toBeCloseTo(219);
      expect(normalized.zrY).toBeCloseTo(109);
    }
  );

  it.each<CoordinateEventName>([
    'click',
    'pointermove',
    'pointerout',
    'wheel',
    'mousewheel',
  ])('CSS 缩放时校正 ZRender 的 %s 事件坐标', eventName => {
    const normalized = readNormalizedCoordinates(eventName, 1.18);

    expect(normalized.zrX).toBeCloseTo(219);
    expect(normalized.zrY).toBeCloseTo(109);
  });

  it('更新数据时复用已有实例，避免重新播放入场动画', () => {
    const { root } = renderChart();
    initChart.mockClear();
    chartInstance.setOption.mockClear();

    act(() => {
      root.render(
        <ChartFrame
          ariaLabel="回答质量五维图"
          option={{ series: [{ type: 'radar', data: [[90]] }] }}
          fallbackItems={[{ label: '切题度', value: 90 }]}
        />
      );
    });

    expect(initChart).not.toHaveBeenCalled();
    expect(chartInstance.setOption).toHaveBeenCalledOnce();
  });

  it('用户要求减少动态效果时关闭图表动画', () => {
    installMotionPreference(true);
    renderChart();

    expect(chartInstance.setOption).toHaveBeenCalledWith(
      expect.objectContaining({ animation: false }),
      expect.anything()
    );
  });

  it('图表初始化失败时显示紧凑数值 fallback', () => {
    initChart.mockImplementationOnce(() => {
      throw new Error('renderer unavailable');
    });

    const { container } = renderChart();
    const fallback = container.querySelector('[data-chart-fallback]');

    expect(fallback?.textContent).toContain('切题度');
    expect(fallback?.textContent).toContain('80');
    expect(fallback?.getAttribute('role')).toBe('status');
  });
});
