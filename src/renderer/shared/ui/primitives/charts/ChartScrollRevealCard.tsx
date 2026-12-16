// 按真实滚动容器驱动整张图表卡片，并让内部图表保持静止。
import * as React from 'react';
import { useChartViewportScope } from './ChartViewportScope';
import { attachChartScrollReveal } from './chartScrollReveal';

/** 标记内部图表由外层卡片负责显现，避免重复运动。 */
export const ChartScrollRevealCardContext = React.createContext(false);

/** 让宿主卡片跟随实际滚动位置显现，并在导航或偏好变化时清理。 */
export const useChartScrollRevealCard = <T extends HTMLElement>(
  enabled = true
) => {
  const ref = React.useRef<T>(null);
  const { navigationKey } = useChartViewportScope();

  React.useLayoutEffect(() => {
    const card = ref.current;
    if (!enabled || !card || typeof window.matchMedia !== 'function') return;

    const motionPreference = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );
    let binding: ReturnType<typeof attachChartScrollReveal> = null;
    const updateMotion = () => {
      binding?.dispose();
      binding = motionPreference.matches
        ? null
        : attachChartScrollReveal(card, { layoutTarget: true });
    };
    updateMotion();

    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => binding?.refresh())
        : null;
    observer?.observe(card);
    if (card.parentElement) observer?.observe(card.parentElement);
    const scrollRoot = card.closest('[data-chart-viewport-root]');
    if (scrollRoot && scrollRoot !== card && scrollRoot !== card.parentElement)
      observer?.observe(scrollRoot);

    motionPreference.addEventListener?.('change', updateMotion);
    return () => {
      observer?.disconnect();
      motionPreference.removeEventListener?.('change', updateMotion);
      binding?.dispose();
    };
  }, [enabled, navigationKey]);

  return ref;
};
