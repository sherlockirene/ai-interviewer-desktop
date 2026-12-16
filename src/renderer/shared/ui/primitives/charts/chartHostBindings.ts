// 图表 DOM 事件与尺寸绑定，保持滚轮透传和 CSS 缩放坐标语义。
import type { ECharts } from 'echarts/core';

const EVENTS = [
  'click',
  'contextmenu',
  'dblclick',
  'mousedown',
  'mousemove',
  'mousewheel',
  'mouseup',
  'pointerdown',
  'pointermove',
  'pointerout',
  'pointerup',
  'wheel',
] as const;
const OPTIONS = { capture: true, passive: true } as const;

/** 绑定一次实例生命周期的宿主行为，返回解绑入口。 */
export const attachChartHostBindings = (
  host: HTMLDivElement,
  instance: ECharts,
  onSelect: ((id: string) => void) | undefined,
  onResize: () => void
) => {
  const normalize = (event: Event) => {
    const mouse = event as MouseEvent;
    const bounds = host.getBoundingClientRect();
    const width = instance.getWidth();
    const height = instance.getHeight();
    if (bounds.width <= 0 || bounds.height <= 0 || width <= 0 || height <= 0)
      return;
    Object.defineProperties(mouse, {
      zrX: {
        configurable: true,
        value: ((mouse.clientX - bounds.left) * width) / bounds.width,
      },
      zrY: {
        configurable: true,
        value: ((mouse.clientY - bounds.top) * height) / bounds.height,
      },
    });
  };
  const click = (params: unknown) => {
    if (!params || typeof params !== 'object') return;
    if ('data' in params) {
      const data = params.data;
      if (data && typeof data === 'object' && 'id' in data) {
        if (typeof data.id === 'string') onSelect?.(data.id);
        return;
      }
    }
    if (
      'componentType' in params &&
      params.componentType === 'radar' &&
      'name' in params &&
      typeof params.name === 'string'
    )
      onSelect?.(params.name);
  };
  if (onSelect) instance.on('click', click);
  for (const event of EVENTS) host.addEventListener(event, normalize, OPTIONS);
  const observer =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(onResize);
  observer?.observe(host);
  return () => {
    if (onSelect) instance.off('click', click);
    observer?.disconnect();
    for (const event of EVENTS)
      host.removeEventListener(event, normalize, OPTIONS);
  };
};
