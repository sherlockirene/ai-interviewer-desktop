// 验证正式报告面板按整卡滚动进度显现，并尊重减少动态效果偏好。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartViewportScope } from 'renderer/shared/ui/primitives/charts/ChartViewportScope';
import { SessionReportPanel } from '../SessionReportPanel';

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
let animate: ReturnType<typeof vi.fn>;
let animation: Animation;
let resizeObserverDescriptor: PropertyDescriptor | undefined;
let matchMediaDescriptor: PropertyDescriptor | undefined;
let animateDescriptor: PropertyDescriptor | undefined;
let requestAnimationFrameDescriptor: PropertyDescriptor | undefined;
let cancelAnimationFrameDescriptor: PropertyDescriptor | undefined;
let reducedMotionPreference = false;

const renderPanel = (reducedMotion: boolean) => {
  reducedMotionPreference = reducedMotion;
  host = document.createElement('main');
  host.dataset.chartViewportRoot = '';
  Object.defineProperties(host, {
    clientHeight: { configurable: true, value: 600 },
    offsetHeight: { configurable: true, value: 600 },
    scrollHeight: { configurable: true, value: 1800 },
    scrollTop: { configurable: true, value: 0, writable: true },
  });
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({
    bottom: 600,
    height: 600,
    left: 0,
    right: 900,
    toJSON: () => ({}),
    top: 0,
    width: 900,
    x: 0,
    y: 0,
  });
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root.render(
      <ChartViewportScope navigationKey="session-a" suspended={false}>
        <SessionReportPanel description="说明" title="图表卡片">
          <div>图表内容</div>
        </SessionReportPanel>
      </ChartViewportScope>
    )
  );
  return host.querySelector<HTMLElement>('[data-session-report-panel]');
};

beforeEach(() => {
  reducedMotionPreference = false;
  resizeObserverDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'ResizeObserver'
  );
  matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  requestAnimationFrameDescriptor = Object.getOwnPropertyDescriptor(
    window,
    'requestAnimationFrame'
  );
  cancelAnimationFrameDescriptor = Object.getOwnPropertyDescriptor(
    window,
    'cancelAnimationFrame'
  );
  animateDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'animate'
  );
  class TestResizeObserver {
    observe() {}
    disconnect() {}
  }
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: TestResizeObserver,
  });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reducedMotionPreference,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  animation = {
    cancel: vi.fn(),
    currentTime: 0,
    pause: vi.fn(),
  } as unknown as Animation;
  animate = vi.fn(function (this: HTMLElement) {
    return animation;
  });
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value: animate,
  });
  window.requestAnimationFrame = vi.fn(() => 1);
  window.cancelAnimationFrame = vi.fn();
});

afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  if (resizeObserverDescriptor)
    Object.defineProperty(
      globalThis,
      'ResizeObserver',
      resizeObserverDescriptor
    );
  else Reflect.deleteProperty(globalThis, 'ResizeObserver');
  if (matchMediaDescriptor)
    Object.defineProperty(window, 'matchMedia', matchMediaDescriptor);
  else Reflect.deleteProperty(window, 'matchMedia');
  if (requestAnimationFrameDescriptor)
    Object.defineProperty(
      window,
      'requestAnimationFrame',
      requestAnimationFrameDescriptor
    );
  else Reflect.deleteProperty(window, 'requestAnimationFrame');
  if (cancelAnimationFrameDescriptor)
    Object.defineProperty(
      window,
      'cancelAnimationFrame',
      cancelAnimationFrameDescriptor
    );
  else Reflect.deleteProperty(window, 'cancelAnimationFrame');
  if (animateDescriptor)
    Object.defineProperty(HTMLElement.prototype, 'animate', animateDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});

describe('SessionReportPanel scroll reveal', () => {
  it('把整张正式报告卡作为唯一显现目标', () => {
    const panel = renderPanel(false);

    expect(panel?.hasAttribute('data-chart-reveal-card')).toBe(true);
    expect(animate).toHaveBeenCalledOnce();
    expect(animate.mock.instances[0]).toBe(panel);
    expect(panel?.hasAttribute('data-chart-scroll-driven')).toBe(true);
  });

  it('启用减少动态效果时保持静态且不创建动画', () => {
    const panel = renderPanel(true);

    expect(panel?.hasAttribute('data-chart-reveal-card')).toBe(true);
    expect(animate).not.toHaveBeenCalled();
    expect(panel?.hasAttribute('data-chart-scroll-driven')).toBe(false);
  });
});
