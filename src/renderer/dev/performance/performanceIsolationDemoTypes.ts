// 开发性能 Demo 的共享类型契约。

export const DEMO_VARIANTS = ['baseline', 'memo', 'isolated'] as const;
export type DemoVariant = (typeof DEMO_VARIANTS)[number];

export const DEMO_REGIONS = ['column', 'context', 'replay', 'answer'] as const;
export type DemoRegion = (typeof DEMO_REGIONS)[number];

export type DemoStreamPhase = 'idle' | 'running' | 'completed' | 'stopped';

/** 单个变体看到的模拟流快照。 */
export type DemoStreamSnapshot = {
  /** 中文：当前变体已经收到的完整回答文本。 */
  text: string;
  /** 中文：当前模拟流的生命周期状态。 */
  phase: DemoStreamPhase;
  /** 中文：模拟 Provider 产生的原始增量数量。 */
  rawDeltaCount: number;
  /** 中文：交给页面订阅者的快照数量。 */
  deliveredSnapshotCount: number;
};

/** 单个 Demo 区域的渲染观测值。 */
export type DemoRegionMetrics = {
  /** 中文：组件函数实际执行的次数。 */
  renderCount: number;
  /** 中文：组件挂载的次数。 */
  mountCount: number;
};

/** 同一模式内各区域的渲染观测值。 */
export type DemoVariantMetrics = Record<DemoRegion, DemoRegionMetrics>;

/** Demo 页面展示的聚合观测快照。 */
export type PerformanceDemoMetricsSnapshot = {
  /** 中文：当前模拟流的生命周期状态。 */
  phase: DemoStreamPhase;
  /** 中文：所有变体共享的原始增量数量。 */
  rawDeltaCount: number;
  /** 中文：所有变体共享的页面快照交付数量。 */
  deliveredSnapshotCount: number;
  /** 中文：当前采样帧耗时的第 95 百分位，单位为毫秒。 */
  frameP95Ms: number;
  /** 中文：当前三列输出文本的轻量摘要，用于验证结果一致。 */
  outputHash: string;
  /** 中文：三种变体各区域的渲染和挂载统计。 */
  byVariant: Record<DemoVariant, DemoVariantMetrics>;
};

/** 指标状态源的公开操作。 */
export type PerformanceDemoMetricsController = {
  /** 中文：订阅低频指标快照变化。 */
  subscribe: (listener: () => void) => () => void;
  /** 中文：读取最近一次低频指标快照。 */
  getSnapshot: () => PerformanceDemoMetricsSnapshot;
  /** 中文：清空本轮指标并保留当前组件挂载统计。 */
  reset: () => void;
  /** 中文：更新流状态，通知在时间窗口结束后交付指标。 */
  setStreamState: (
    /** 中文：本轮模拟流的生命周期状态。 */
    phase: DemoStreamPhase,
    /** 中文：模拟 Provider 已产生的原始增量数量。 */
    rawDeltaCount: number,
    /** 中文：已经交给页面订阅者的快照数量。 */
    deliveredSnapshotCount: number,
    /** 中文：当前模拟流累计的完整文本。 */
    text: string
  ) => void;
  /** 中文：记录某个变体区域执行了一次渲染。 */
  recordRender: (
    /** 中文：发生渲染的对照变体。 */
    variant: DemoVariant,
    /** 中文：发生渲染的区域。 */
    region: DemoRegion
  ) => void;
  /** 中文：记录某个变体区域挂载了一次。 */
  recordMount: (
    /** 中文：发生挂载的对照变体。 */
    variant: DemoVariant,
    /** 中文：发生挂载的区域。 */
    region: DemoRegion
  ) => void;
  /** 中文：记录一次浏览器帧耗时。 */
  recordFrame: (
    /** 中文：相邻动画帧之间的间隔，单位为毫秒。 */
    durationMs: number
  ) => void;
  /** 中文：立即交付当前等待中的指标快照。 */
  flush: () => void;
};

/** 创建模拟流的可选参数。 */
export type PerformanceIsolationDemoRuntimeOptions = {
  /** 中文：原始模拟增量之间的时间间隔，单位为毫秒。 */
  rawIntervalMs?: number;
  /** 中文：页面快照交付之间的时间间隔，单位为毫秒。 */
  deliveryIntervalMs?: number;
  /** 中文：本次模拟流的最长持续时间，单位为毫秒。 */
  durationMs?: number;
  /** 中文：模拟流最终要展示的完整文本。 */
  streamText?: string;
};

/** 性能 Demo 状态源的公开操作。 */
export type PerformanceIsolationDemoRuntime = {
  /** 中文：开始一次新的确定性模拟流。 */
  start: () => void;
  /** 中文：停止当前模拟流并交付停止快照。 */
  stop: () => void;
  /** 中文：清理资源并回到初始状态。 */
  reset: () => void;
  /** 中文：订阅指定变体的快照更新。 */
  subscribe: (
    /** 中文：需要订阅的对照变体。 */
    variant: DemoVariant,
    /** 中文：快照发生变化时调用的订阅回调。 */
    listener: () => void
  ) => () => void;
  /** 中文：读取指定变体最近一次快照。 */
  getSnapshot: (
    /** 中文：需要读取的对照变体。 */
    variant: DemoVariant
  ) => DemoStreamSnapshot;
  /** 中文：订阅低频指标面板更新。 */
  subscribeMetrics: (listener: () => void) => () => void;
  /** 中文：读取最近一次低频指标快照。 */
  getMetrics: () => PerformanceDemoMetricsSnapshot;
  /** 中文：记录某个变体区域执行了一次渲染。 */
  recordRender: (
    /** 中文：发生渲染的对照变体。 */
    variant: DemoVariant,
    /** 中文：发生渲染的区域。 */
    region: DemoRegion
  ) => void;
  /** 中文：记录某个变体区域挂载了一次。 */
  recordMount: (
    /** 中文：发生挂载的对照变体。 */
    variant: DemoVariant,
    /** 中文：发生挂载的区域。 */
    region: DemoRegion
  ) => void;
  /** 中文：记录一次浏览器帧耗时。 */
  recordFrame: (
    /** 中文：相邻动画帧之间的间隔，单位为毫秒。 */
    durationMs: number
  ) => void;
};
