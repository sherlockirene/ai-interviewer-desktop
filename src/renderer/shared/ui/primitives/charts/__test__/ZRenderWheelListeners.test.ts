// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

use([SVGRenderer]);

/** 被测图表容器，用于确认 ZRender 的原生事件注册范围。 */
let chartHost: HTMLDivElement | null = null;
/** 被测 ECharts 实例，用于在测试结束时释放 ZRender 监听器。 */
let chartInstance: ReturnType<typeof init> | null = null;

/** ZRender 在图表子树注册的滚轮监听记录。 */
interface WheelListenerRegistration {
  /** 监听器订阅的浏览器原生事件名。 */
  eventName: 'wheel' | 'mousewheel';
  /** 监听器是否允许取消浏览器默认滚动。 */
  options: AddEventListenerOptions | boolean | undefined;
  /** ZRender 实际绑定事件的图表 DOM 节点。 */
  target: EventTarget;
}

afterEach(() => {
  chartInstance?.dispose();
  chartInstance = null;
  chartHost?.remove();
  chartHost = null;
});

describe('ZRender wheel listeners', () => {
  it('以 passive 监听 wheel/mousewheel，同时仍向图表交付滚轮事件', () => {
    const host = document.createElement('div');
    chartHost = host;
    host.style.width = '500px';
    host.style.height = '300px';
    document.body.appendChild(host);

    const addEventListener = vi.spyOn(
      EventTarget.prototype,
      'addEventListener'
    );
    chartInstance = init(host, undefined, {
      height: 300,
      renderer: 'svg',
      width: 500,
    });

    const wheelRegistrations: WheelListenerRegistration[] =
      addEventListener.mock.calls.flatMap((call, index) => {
        const target = addEventListener.mock.contexts[index];
        const eventName = call[0];
        if (
          (eventName !== 'wheel' && eventName !== 'mousewheel') ||
          !(target instanceof Node) ||
          (target !== host && !host.contains(target))
        ) {
          return [];
        }
        return [
          {
            eventName,
            options: call[2] as WheelListenerRegistration['options'],
            target,
          },
        ];
      });
    addEventListener.mockRestore();

    expect(wheelRegistrations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          eventName: 'wheel',
          options: { passive: true },
        }),
        expect.objectContaining({
          eventName: 'mousewheel',
          options: { passive: true },
        }),
      ])
    );

    const wheelHandler = vi.fn();
    chartInstance.getZr().on('mousewheel', wheelHandler);
    const wheelTarget = wheelRegistrations.find(
      registration => registration.eventName === 'wheel'
    )?.target;
    expect(wheelTarget).toBeDefined();
    wheelTarget?.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, deltaY: 100 })
    );

    expect(wheelHandler).toHaveBeenCalledOnce();
  });
});
