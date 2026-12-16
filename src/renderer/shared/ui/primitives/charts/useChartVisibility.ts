// 图表画布保留布局，只在接近可视区域时分配 ECharts 资源。
import { type RefObject, useLayoutEffect, useState } from 'react';

interface ChartVisibilityState {
  key?: string | null;
  prewarmed: boolean;
  hasEnteredViewport: boolean;
}

/** 分别跟踪预热范围与真实可视区；导航变化时旧会话的相交结果立即失效。 */
export const useChartVisibility = (
  host: RefObject<HTMLDivElement | null>,
  navigationKey?: string | null
) => {
  const fallback = typeof IntersectionObserver === 'undefined';
  const [state, setState] = useState(
    () =>
      ({
        key: navigationKey,
        prewarmed: fallback,
        hasEnteredViewport: fallback,
      }) satisfies ChartVisibilityState
  );
  useLayoutEffect(() => {
    if (fallback || !host.current) return;
    let active = true;
    const root = host.current.closest('[data-chart-viewport-root]');
    const update = (
      field: 'prewarmed' | 'hasEnteredViewport',
      value: boolean
    ) =>
      setState(previous => {
        const current =
          previous.key === navigationKey
            ? previous
            : {
                key: navigationKey,
                prewarmed: false,
                hasEnteredViewport: false,
              };
        return current[field] === value
          ? current
          : { ...current, [field]: value };
      });
    const prewarmObserver = new IntersectionObserver(
      entries => {
        if (!active) return;
        update(
          'prewarmed',
          entries.some(entry => entry.isIntersecting)
        );
      },
      {
        root,
        rootMargin: '240px 0px',
      }
    );
    const viewportObserver = new IntersectionObserver(
      entries => {
        if (!active) return;
        if (entries.some(entry => entry.isIntersecting))
          update('hasEnteredViewport', true);
      },
      { root, rootMargin: '0px' }
    );
    prewarmObserver.observe(host.current);
    viewportObserver.observe(host.current);
    return () => {
      active = false;
      prewarmObserver.disconnect();
      viewportObserver.disconnect();
    };
  }, [host, navigationKey, fallback]);
  return state.key === navigationKey
    ? {
        prewarmed: state.prewarmed,
        hasEnteredViewport: state.hasEnteredViewport,
      }
    : { prewarmed: fallback, hasEnteredViewport: fallback };
};
