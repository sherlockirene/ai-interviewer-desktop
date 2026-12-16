// 开发性能 Demo 的低频指标状态源。

import type {
  DemoRegion,
  DemoVariant,
  DemoVariantMetrics,
  PerformanceDemoMetricsController,
  PerformanceDemoMetricsSnapshot,
} from './performanceIsolationDemoTypes';
import { DEMO_REGIONS, DEMO_VARIANTS } from './performanceIsolationDemoTypes';

const METRICS_NOTIFY_INTERVAL_MS = 100;

const createInitialVariantMetrics = (): DemoVariantMetrics => ({
  column: { renderCount: 0, mountCount: 0 },
  context: { renderCount: 0, mountCount: 0 },
  replay: { renderCount: 0, mountCount: 0 },
  answer: { renderCount: 0, mountCount: 0 },
});

const createInitialMetrics = (): PerformanceDemoMetricsSnapshot => ({
  phase: 'idle',
  rawDeltaCount: 0,
  deliveredSnapshotCount: 0,
  frameP95Ms: 0,
  outputHash: '0',
  byVariant: {
    baseline: createInitialVariantMetrics(),
    memo: createInitialVariantMetrics(),
    isolated: createInitialVariantMetrics(),
  },
});

const percentile95 = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil(sorted.length * 0.95) - 1
  );
  return Math.round((sorted[index] ?? 0) * 100) / 100;
};

const hashText = (text: string): string => {
  let hash = 0;
  for (const char of text) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash.toString(16);
};

const cloneVariantMetrics = (
  metrics: DemoVariantMetrics
): DemoVariantMetrics => ({
  column: { ...metrics.column },
  context: { ...metrics.context },
  replay: { ...metrics.replay },
  answer: { ...metrics.answer },
});

export const createPerformanceDemoMetrics =
  (): PerformanceDemoMetricsController => {
    const metrics = createInitialMetrics();
    const frameDurations: number[] = [];
    const listeners = new Set<() => void>();
    let snapshot = metrics;
    let phase = metrics.phase;
    let rawDeltaCount = 0;
    let deliveredSnapshotCount = 0;
    let currentText = '';
    let notificationTimer: ReturnType<typeof setTimeout> | null = null;

    const buildSnapshot = (): PerformanceDemoMetricsSnapshot => ({
      phase,
      rawDeltaCount,
      deliveredSnapshotCount,
      frameP95Ms: percentile95(frameDurations),
      outputHash: hashText(currentText),
      byVariant: {
        baseline: cloneVariantMetrics(metrics.byVariant.baseline),
        memo: cloneVariantMetrics(metrics.byVariant.memo),
        isolated: cloneVariantMetrics(metrics.byVariant.isolated),
      },
    });

    const flush = (): void => {
      notificationTimer = null;
      snapshot = buildSnapshot();
      for (const listener of listeners) {
        listener();
      }
    };

    const scheduleNotification = (): void => {
      if (notificationTimer) return;
      notificationTimer = setTimeout(flush, METRICS_NOTIFY_INTERVAL_MS);
    };

    return {
      subscribe: listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getSnapshot: () => snapshot,
      reset: () => {
        if (notificationTimer) clearTimeout(notificationTimer);
        notificationTimer = null;
        phase = 'idle';
        rawDeltaCount = 0;
        deliveredSnapshotCount = 0;
        currentText = '';
        frameDurations.length = 0;
        const initial = createInitialMetrics();
        for (const variant of DEMO_VARIANTS) {
          for (const region of DEMO_REGIONS) {
            metrics.byVariant[variant][region] = {
              /** 中文：新一轮清零渲染次数，但保留页面实例的挂载计数。 */
              renderCount: initial.byVariant[variant][region].renderCount,
              mountCount: metrics.byVariant[variant][region].mountCount,
            };
          }
        }
        snapshot = buildSnapshot();
        for (const listener of listeners) {
          listener();
        }
      },
      setStreamState: (
        nextPhase,
        nextRawDeltaCount,
        nextDeliveredSnapshotCount,
        text
      ) => {
        phase = nextPhase;
        rawDeltaCount = nextRawDeltaCount;
        deliveredSnapshotCount = nextDeliveredSnapshotCount;
        currentText = text;
        scheduleNotification();
      },
      recordRender: (variant: DemoVariant, region: DemoRegion) => {
        metrics.byVariant[variant][region].renderCount += 1;
        scheduleNotification();
      },
      recordMount: (variant: DemoVariant, region: DemoRegion) => {
        metrics.byVariant[variant][region].mountCount += 1;
        scheduleNotification();
      },
      recordFrame: durationMs => {
        if (
          phase !== 'running' ||
          !Number.isFinite(durationMs) ||
          durationMs <= 0
        ) {
          return;
        }
        frameDurations.push(durationMs);
        if (frameDurations.length > 300) frameDurations.shift();
        scheduleNotification();
      },
      flush,
    };
  };
