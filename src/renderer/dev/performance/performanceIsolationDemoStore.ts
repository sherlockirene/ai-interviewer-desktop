// 开发性能 Demo 的确定性模拟流和按变体订阅状态源。

import { createPerformanceDemoMetrics } from './performanceIsolationDemoMetrics';
import type {
  DemoStreamSnapshot,
  DemoVariant,
  PerformanceIsolationDemoRuntime,
  PerformanceIsolationDemoRuntimeOptions,
} from './performanceIsolationDemoTypes';
import { DEMO_VARIANTS } from './performanceIsolationDemoTypes';

export {
  DEMO_REGIONS,
  DEMO_VARIANTS,
} from './performanceIsolationDemoTypes';
export type {
  DemoRegion,
  DemoStreamPhase,
  DemoStreamSnapshot,
  DemoVariant,
  PerformanceDemoMetricsSnapshot,
  PerformanceIsolationDemoRuntime,
  PerformanceIsolationDemoRuntimeOptions,
} from './performanceIsolationDemoTypes';

const DEFAULT_RAW_INTERVAL_MS = 16;
const DEFAULT_DELIVERY_INTERVAL_MS = 80;
const DEFAULT_DURATION_MS = 8000;
const DEFAULT_STREAM_TEXT = (
  '这是同一份模拟回答。它会持续产生高频增量，用于观察父级更新、React.memo 与叶子订阅隔离的差异。' +
  '页面只应按较低频率接收快照，回答内容本身仍然保持完整一致。' +
  '实验结果只说明更新传播路径的差异，真实业务仍需结合浏览器性能面板测量。'
).repeat(4);

const createInitialSnapshot = (): DemoStreamSnapshot => ({
  text: '',
  phase: 'idle',
  rawDeltaCount: 0,
  deliveredSnapshotCount: 0,
});

const clearTimer = (
  timer: ReturnType<typeof setInterval> | ReturnType<typeof setTimeout> | null
): void => {
  if (timer !== null) clearTimeout(timer);
};

export const createPerformanceIsolationDemoRuntime = (
  options: PerformanceIsolationDemoRuntimeOptions = {}
): PerformanceIsolationDemoRuntime => {
  const rawIntervalMs = Math.max(
    1,
    options.rawIntervalMs ?? DEFAULT_RAW_INTERVAL_MS
  );
  const deliveryIntervalMs = Math.max(
    rawIntervalMs,
    options.deliveryIntervalMs ?? DEFAULT_DELIVERY_INTERVAL_MS
  );
  const durationMs = Math.max(
    deliveryIntervalMs,
    options.durationMs ?? DEFAULT_DURATION_MS
  );
  const streamText = options.streamText ?? DEFAULT_STREAM_TEXT;
  const metrics = createPerformanceDemoMetrics();
  const snapshots: Record<DemoVariant, DemoStreamSnapshot> = {
    baseline: createInitialSnapshot(),
    memo: createInitialSnapshot(),
    isolated: createInitialSnapshot(),
  };
  const listeners = new Map<DemoVariant, Set<() => void>>(
    DEMO_VARIANTS.map(variant => [variant, new Set()])
  );
  let rawTimer: ReturnType<typeof setInterval> | null = null;
  let deliveryTimer: ReturnType<typeof setInterval> | null = null;
  let completionTimer: ReturnType<typeof setTimeout> | null = null;
  let phase: DemoStreamSnapshot['phase'] = 'idle';
  let currentText = '';
  let cursor = 0;
  let rawDeltaCount = 0;
  let deliveredSnapshotCount = 0;

  const clearTimers = (): void => {
    clearTimer(rawTimer);
    clearTimer(deliveryTimer);
    clearTimer(completionTimer);
    rawTimer = null;
    deliveryTimer = null;
    completionTimer = null;
  };

  const notifyVariant = (variant: DemoVariant): void => {
    for (const listener of listeners.get(variant) ?? []) {
      listener();
    }
  };

  const notifyAllVariants = (): void => {
    for (const variant of DEMO_VARIANTS) {
      notifyVariant(variant);
    }
  };

  const updateSnapshots = (nextPhase: DemoStreamSnapshot['phase']): void => {
    phase = nextPhase;
    const nextSnapshot: DemoStreamSnapshot = {
      text: currentText,
      phase,
      rawDeltaCount,
      deliveredSnapshotCount,
    };
    for (const variant of DEMO_VARIANTS) {
      snapshots[variant] = nextSnapshot;
    }
    metrics.setStreamState(
      phase,
      rawDeltaCount,
      deliveredSnapshotCount,
      currentText
    );
    notifyAllVariants();
  };

  const deliver = (
    nextPhase: DemoStreamSnapshot['phase'] = 'running'
  ): void => {
    if (nextPhase === 'completed') {
      currentText = streamText;
      cursor = streamText.length;
    }
    deliveredSnapshotCount += 1;
    updateSnapshots(nextPhase);
  };

  const reset = (): void => {
    clearTimers();
    metrics.reset();
    phase = 'idle';
    currentText = '';
    cursor = 0;
    rawDeltaCount = 0;
    deliveredSnapshotCount = 0;
    for (const variant of DEMO_VARIANTS) {
      snapshots[variant] = createInitialSnapshot();
    }
    metrics.setStreamState('idle', 0, 0, '');
    metrics.flush();
    notifyAllVariants();
  };

  const stop = (): void => {
    if (phase !== 'running') return;
    clearTimers();
    updateSnapshots('stopped');
    metrics.flush();
  };

  const start = (): void => {
    if (phase === 'running') return;
    reset();
    updateSnapshots('running');

    const rawTickCount = Math.max(1, Math.ceil(durationMs / rawIntervalMs));
    const chunkSize = Math.max(1, Math.ceil(streamText.length / rawTickCount));
    rawTimer = setInterval(() => {
      if (phase !== 'running' || cursor >= streamText.length) return;
      currentText += streamText.slice(cursor, cursor + chunkSize);
      cursor += chunkSize;
      rawDeltaCount += 1;
    }, rawIntervalMs);
    deliveryTimer = setInterval(() => {
      if (phase !== 'running') return;
      deliver();
    }, deliveryIntervalMs);
    completionTimer = setTimeout(() => {
      if (phase !== 'running') return;
      clearTimers();
      deliver('completed');
      metrics.flush();
    }, durationMs);
  };

  return {
    start,
    stop,
    reset,
    subscribe: (variant, listener) => {
      const variantListeners = listeners.get(variant);
      variantListeners?.add(listener);
      return () => {
        variantListeners?.delete(listener);
      };
    },
    getSnapshot: variant => snapshots[variant],
    subscribeMetrics: metrics.subscribe,
    getMetrics: metrics.getSnapshot,
    recordRender: metrics.recordRender,
    recordMount: metrics.recordMount,
    recordFrame: metrics.recordFrame,
  };
};
