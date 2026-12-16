// 开发性能 Demo 的 React 订阅和渲染计数辅助 Hook。

import { useEffect, useSyncExternalStore } from 'react';

import type {
  DemoRegion,
  DemoStreamSnapshot,
  DemoVariant,
  PerformanceDemoMetricsSnapshot,
  PerformanceIsolationDemoRuntime,
} from './performanceIsolationDemoStore';

/** 记录一个 Demo 区域的函数执行和首次挂载。 */
export const usePerformanceDemoRenderProbe = (
  runtime: PerformanceIsolationDemoRuntime,
  variant: DemoVariant,
  region: DemoRegion
): void => {
  runtime.recordRender(variant, region);
  useEffect(() => {
    runtime.recordMount(variant, region);
  }, [region, runtime, variant]);
};

/** 让指标面板以低频快照方式订阅，不干扰三种实验列。 */
export const usePerformanceDemoMetrics = (
  runtime: PerformanceIsolationDemoRuntime
): PerformanceDemoMetricsSnapshot =>
  useSyncExternalStore(
    runtime.subscribeMetrics,
    runtime.getMetrics,
    runtime.getMetrics
  );

/** 只订阅指定变体，模拟回答叶子组件的精确状态订阅。 */
export const usePerformanceDemoSnapshot = (
  runtime: PerformanceIsolationDemoRuntime,
  variant: DemoVariant
): DemoStreamSnapshot =>
  useSyncExternalStore(
    listener => runtime.subscribe(variant, listener),
    () => runtime.getSnapshot(variant),
    () => runtime.getSnapshot(variant)
  );
