/**
 * AI 页面渲染生命周期诊断。
 *
 * 该模块不保存 React 状态，只在开发环境内存储计数，并通过 DevTools 暴露读取入口。
 * 生产环境仍保留同一调用形状，但所有方法都是空操作，避免改变业务运行语义。
 */

/** 单个组件的渲染与生命周期计数。 */
export type AiRenderLifecycleMetric = {
  /** 中文：组件函数实际执行的渲染次数。 */
  renderCount: number;
  /** 中文：组件副作用建立的挂载次数。 */
  mountCount: number;
  /** 中文：组件副作用清理的卸载次数。 */
  unmountCount: number;
};

/** 开发渲染诊断的创建参数。 */
export type AiRenderLifecycleDiagnosticsOptions = {
  /** 中文：是否允许记录计数；生产构建传入 false。 */
  enabled: boolean;
};

/** 可从 DevTools 读取的渲染生命周期诊断接口。 */
export type AiRenderLifecycleDiagnostics = {
  /** 中文：记录指定组件的一次函数渲染。 */
  recordRender: (componentName: string) => void;
  /** 中文：记录指定组件的一次挂载。 */
  recordMount: (componentName: string) => void;
  /** 中文：记录指定组件的一次卸载。 */
  recordUnmount: (componentName: string) => void;
  /** 中文：读取按组件名称排序的计数快照。 */
  getSnapshot: () => Readonly<Record<string, AiRenderLifecycleMetric>>;
  /** 中文：清空当前计数，不影响已经挂载的组件。 */
  reset: () => void;
  /** 中文：将当前快照输出到 DevTools 控制台。 */
  log: () => void;
};

const createEmptyMetric = (): AiRenderLifecycleMetric => ({
  renderCount: 0,
  mountCount: 0,
  unmountCount: 0,
});

const cloneMetric = (
  metric: AiRenderLifecycleMetric
): AiRenderLifecycleMetric => ({
  /** 中文：复制渲染次数，避免调用方修改内部计数。 */
  renderCount: metric.renderCount,
  /** 中文：复制挂载次数，避免调用方修改内部计数。 */
  mountCount: metric.mountCount,
  /** 中文：复制卸载次数，避免调用方修改内部计数。 */
  unmountCount: metric.unmountCount,
});

/** 创建可启停的渲染生命周期计数器。 */
export const createAiRenderLifecycleDiagnostics = (
  options: AiRenderLifecycleDiagnosticsOptions
): AiRenderLifecycleDiagnostics => {
  const metrics = new Map<string, AiRenderLifecycleMetric>();

  const update = (
    componentName: string,
    field: keyof AiRenderLifecycleMetric
  ): void => {
    if (!options.enabled || componentName.trim() === '') return;
    const metric = metrics.get(componentName) ?? createEmptyMetric();
    metric[field] += 1;
    metrics.set(componentName, metric);
  };

  const getSnapshot = (): Readonly<Record<string, AiRenderLifecycleMetric>> => {
    const snapshot: Record<string, AiRenderLifecycleMetric> = {};
    for (const componentName of [...metrics.keys()].sort()) {
      const metric = metrics.get(componentName);
      if (metric) snapshot[componentName] = cloneMetric(metric);
    }
    return snapshot;
  };

  return {
    recordRender: componentName => update(componentName, 'renderCount'),
    recordMount: componentName => update(componentName, 'mountCount'),
    recordUnmount: componentName => update(componentName, 'unmountCount'),
    getSnapshot,
    reset: () => {
      metrics.clear();
    },
    log: () => {
      if (!options.enabled || typeof console === 'undefined') return;
      console.info(
        '[ai-render-diagnostics] 使用 getSnapshot() 获取当前渲染、挂载、卸载计数。'
      );
      console.table(getSnapshot());
    },
  };
};

const runtimeDiagnostics = createAiRenderLifecycleDiagnostics({
  /** 中文：只有 Vite 开发构建允许收集真实页面计数。 */
  enabled: import.meta.env.DEV,
});

/**
 * 读取当前运行环境的诊断接口。
 * 生产构建返回 undefined，组件调用可以安全地保持空操作。
 */
export const getAiRenderLifecycleDiagnostics = ():
  | AiRenderLifecycleDiagnostics
  | undefined => (import.meta.env.DEV ? runtimeDiagnostics : undefined);

declare global {
  interface Window {
    /** 中文：仅开发环境提供的 AI 页面渲染诊断入口。 */
    __AI_RENDER_DIAGNOSTICS__?: AiRenderLifecycleDiagnostics;
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__AI_RENDER_DIAGNOSTICS__ = runtimeDiagnostics;
}
