// 共享 ECharts 容器：只绘制当前视口的最新快照，保留画布与实例。
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { init } from 'echarts/core';
import { translateI18nText } from 'i18n/proxyText';
import React from 'react';
import { ChartDataFallback } from './ChartDataFallback';
import { ChartScrollRevealCardContext } from './ChartScrollRevealCard';
import { useChartViewportScope } from './ChartViewportScope';
import { scheduleChartFrame } from './chartFrameScheduler';
import { attachChartHostBindings } from './chartHostBindings';
import {
  type ChartScrollRevealBinding,
  attachChartScrollReveal,
} from './chartScrollReveal';
import './chartSetup';
import {
  readChartPalette,
  resolveChartTheme,
  withChartTooltipTheme,
} from './chartTheme';
import type { ChartFallbackItem } from './chartTypes';
import { applyChartTypography, readChartTypography } from './chartTypography';
import { useChartVisibility } from './useChartVisibility';

/** 通用图表参数；不修改业务数据和回调。 */
export interface ChartFrameProps {
  /** 图表可访问说明。 */
  ariaLabel: string;
  /** Primitive 提供的图表配置。 */
  option: EChartsCoreOption;
  /** 等价数值列表，也是失败时的降级展示。 */
  fallbackItems: ChartFallbackItem[];
  /** 固定占位高度或填满父级。 */
  height?: number | string;
  /** 外层样式。 */
  className?: string;
  /** 外层整卡负责显现时关闭内部动画，避免重复运动。 */
  scrollReveal?: boolean;
  /** 被选中数据的稳定 ID。 */
  onDataSelect?: (id: string) => void;
}

/** 持续跟踪减少动态效果偏好。 */
const useReducedMotion = () => {
  const [reduced, setReduced] = React.useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  React.useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    )
      return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return reduced;
};

type Appearance = {
  palette: ReturnType<typeof readChartPalette>;
  typography: ReturnType<typeof readChartTypography>;
  signature: string;
};

/** 保留实例，但暂停屏外更新；每帧只消费最新可见数据。 */
export const ChartFrame: React.FC<ChartFrameProps> = ({
  ariaLabel,
  option,
  fallbackItems,
  height = 120,
  className = '',
  scrollReveal = true,
  onDataSelect,
}) => {
  const hostRef = React.useRef<HTMLDivElement>(null);
  const scope = useChartViewportScope();
  const cardRevealManaged = React.useContext(ChartScrollRevealCardContext);
  const { prewarmed, hasEnteredViewport } = useChartVisibility(
    hostRef,
    scope.navigationKey
  );
  const enabled = prewarmed && !scope.suspended;
  const reducedMotion = useReducedMotion();
  const scrollRevealRef = React.useRef<ChartScrollRevealBinding | null>(null);
  React.useLayoutEffect(() => {
    const host = hostRef.current;
    if (host) host.dataset.chartReveal = 'pending';
    return () => {
      scrollRevealRef.current?.dispose();
      scrollRevealRef.current = null;
    };
  }, [scope.navigationKey, reducedMotion, scrollReveal, cardRevealManaged]);
  const instanceRef = React.useRef<ECharts | null>(null);
  const cleanupRef = React.useRef<(() => void) | null>(null);
  const bindingsRef = React.useRef<{
    selectable: boolean;
    detach: () => void;
  } | null>(null);
  const appearanceRef = React.useRef<Appearance | null>(null);
  const appliedRef = React.useRef<{
    option: EChartsCoreOption;
    signature: string;
    reducedMotion: boolean;
  } | null>(null);
  const resizeRef = React.useRef(false);
  const scheduleRef = React.useRef<() => void>(() => {});
  const cancelRef = React.useRef<() => void>(() => {});
  const latest = React.useRef({
    enabled,
    onDataSelect,
    navigationKey: scope.navigationKey,
  });
  latest.current = {
    enabled,
    onDataSelect,
    navigationKey: scope.navigationKey,
  };
  const [failed, setFailed] = React.useState(false);
  const selectable = Boolean(onDataSelect);

  React.useEffect(
    () => () => {
      cancelRef.current();
      cleanupRef.current?.();
    },
    []
  );

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host || !enabled || failed) return;
    const navigationKey = scope.navigationKey;
    let active = true;
    const draw = () => {
      if (
        !active ||
        !host.isConnected ||
        !latest.current.enabled ||
        latest.current.navigationKey !== navigationKey
      )
        return;
      try {
        let instance = instanceRef.current;
        if (!instance) {
          // 唯一初始化入口；宿主绑定仍使用 passive，不接管外层滚动。
          const created = init(host, undefined, { renderer: 'svg' });
          instance = created;
          instanceRef.current = created;
          appliedRef.current = null;
          cleanupRef.current = () => {
            if (instanceRef.current !== created) return;
            instanceRef.current = null;
            appliedRef.current = null;
            bindingsRef.current?.detach();
            bindingsRef.current = null;
            scrollRevealRef.current?.dispose();
            scrollRevealRef.current = null;
            created.dispose();
          };
        }
        if (bindingsRef.current?.selectable !== selectable) {
          bindingsRef.current?.detach();
          const detach = attachChartHostBindings(
            host,
            instance,
            selectable ? id => latest.current.onDataSelect?.(id) : undefined,
            () => {
              resizeRef.current = true;
              if (latest.current.enabled) scheduleRef.current();
            }
          );
          bindingsRef.current = { selectable, detach };
        }
        if (!appearanceRef.current) {
          const palette = readChartPalette(host);
          const typography = readChartTypography(host);
          appearanceRef.current = {
            palette,
            typography,
            signature: JSON.stringify({ palette, typography }),
          };
        }
        const appearance = appearanceRef.current;
        const applied = appliedRef.current;
        if (
          !applied ||
          applied.option !== option ||
          applied.signature !== appearance.signature ||
          applied.reducedMotion !== reducedMotion
        ) {
          const themed = resolveChartTheme(
            withChartTooltipTheme(option),
            appearance.palette
          );
          const typographic = applyChartTypography(
            themed,
            appearance.typography
          );
          instance.setOption(
            reducedMotion ? { ...typographic, animation: false } : typographic,
            { notMerge: true }
          );
          appliedRef.current = {
            option,
            signature: appearance.signature,
            reducedMotion,
          };
        }
        if (resizeRef.current) {
          resizeRef.current = false;
          instance.resize();
        }
        if (cardRevealManaged) {
          scrollRevealRef.current?.dispose();
          scrollRevealRef.current = null;
        } else if (!reducedMotion && scrollReveal) {
          if (scrollRevealRef.current) scrollRevealRef.current.refresh();
          else scrollRevealRef.current = attachChartScrollReveal(host);
        }
        if (hasEnteredViewport) host.dataset.chartReveal = 'visible';
      } catch {
        cleanupRef.current?.();
        setFailed(true);
      }
    };
    const schedule = () => {
      if (!active || !latest.current.enabled) return;
      cancelRef.current();
      cancelRef.current = scheduleChartFrame(host, draw);
    };
    scheduleRef.current = schedule;
    schedule();
    return () => {
      active = false;
      cancelRef.current();
    };
  }, [
    enabled,
    failed,
    hasEnteredViewport,
    option,
    reducedMotion,
    scope.navigationKey,
    scrollReveal,
    cardRevealManaged,
    selectable,
  ]);

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host || failed) return;
    const observer = new MutationObserver(() => {
      appearanceRef.current = null;
      if (latest.current.enabled) scheduleRef.current();
    });
    for (
      let ancestor: HTMLElement | null = host;
      ancestor;
      ancestor = ancestor.parentElement
    ) {
      observer.observe(ancestor, {
        attributes: true,
        attributeFilter: [
          'class',
          'style',
          'data-theme-mode',
          'data-theme-accent',
          'data-ui-theme',
        ],
      });
    }
    return () => observer.disconnect();
  }, [failed]);

  if (failed)
    return <ChartDataFallback ariaLabel={ariaLabel} items={fallbackItems} />;
  return (
    <div className={`relative min-w-0 ${className}`} style={{ height }}>
      <div
        aria-label={ariaLabel}
        className="h-full min-w-0 outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]"
        data-chart-frame
        data-chart-reveal="pending"
        ref={hostRef}
        role="img"
        style={
          scrollReveal && !cardRevealManaged
            ? undefined
            : { opacity: 1, transform: 'none' }
        }
      />
      <ChartDataFallback
        ariaLabel={`${ariaLabel}${translateI18nText(
          'common',
          'charts.dataSuffix',
          ' data'
        )}`}
        items={fallbackItems}
        visuallyHidden
      />
    </div>
  );
};
