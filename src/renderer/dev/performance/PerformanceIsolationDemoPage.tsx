// 开发环境的 AI 高频渲染隔离对照实验页面。

import { useEffect, useState } from 'react';

import { PerformanceIsolationDemoColumn } from './PerformanceIsolationDemoColumn';
import { PerformanceIsolationDemoMetricValue } from './PerformanceIsolationDemoMetricValue';
import { usePerformanceDemoMetrics } from './performanceIsolationDemoHooks';
import {
  DEMO_REGIONS,
  DEMO_VARIANTS,
  createPerformanceIsolationDemoRuntime,
} from './performanceIsolationDemoStore';
import type {
  DemoRegion,
  DemoStreamPhase,
  DemoVariant,
  PerformanceIsolationDemoRuntime,
} from './performanceIsolationDemoStore';

/** 性能 Demo 页面可注入的外部运行时，方便自动化测试复用确定性时钟。 */
export interface PerformanceIsolationDemoPageProps {
  /** 中文：可选的独立模拟流状态源；未传入时页面自行创建。 */
  runtime?: PerformanceIsolationDemoRuntime;
}

const PHASE_TEXT: Record<DemoStreamPhase, string> = {
  idle: '未开始',
  running: '运行中',
  completed: '已完成',
  stopped: '已停止',
};

const PAGE_COPY = {
  eyebrow: 'Development performance experiment',
  title: 'AI 渲染隔离对照实验',
  description:
    '三列消费同一份模拟流。只改变高频状态的放置位置和静态子树是否使用 memo，用来观察 React 更新传播；帧耗时不能单独证明真实业务的 CSS 布局或绘制原因。',
  start: '开始模拟流',
  stop: '停止',
  reset: '重置',
  phase: '状态',
  rawDelta: '原始增量',
  delivered: '页面交付',
  outputHash: '输出摘要',
  frameP95: '帧耗时 P95',
  outputContract: '三列输出',
  outputContractValue: '应保持一致',
  metricsCaption: '区域渲染 / 挂载计数',
  metricsNote:
    '开发环境可能启用 StrictMode，因此 mount 计数可能大于 1；重点比较模拟流期间的 render 变化。',
  mode: '模式',
  render: 'render',
  mount: 'mount',
} as const;

const REGION_TEXT: Record<DemoRegion, string> = {
  column: '列容器',
  context: '上下文',
  replay: '复盘',
  answer: '回答',
};

const VARIANT_TEXT: Record<DemoVariant, string> = {
  baseline: '基线',
  memo: '仅 memo',
  isolated: '订阅隔离',
};

const frameDuration = (previous: number | null, current: number): number =>
  previous === null ? 0 : current - previous;

export function PerformanceIsolationDemoPage({
  runtime,
}: PerformanceIsolationDemoPageProps) {
  const [demoRuntime] = useState(
    () => runtime ?? createPerformanceIsolationDemoRuntime()
  );
  const metrics = usePerformanceDemoMetrics(demoRuntime);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.requestAnimationFrame) {
      return;
    }
    let active = true;
    let previousFrameAt: number | null = null;
    let frameId = 0;
    const sampleFrame = (currentFrameAt: number): void => {
      if (!active) return;
      const durationMs = frameDuration(previousFrameAt, currentFrameAt);
      previousFrameAt = currentFrameAt;
      if (durationMs > 0) demoRuntime.recordFrame(durationMs);
      frameId = window.requestAnimationFrame(sampleFrame);
    };
    frameId = window.requestAnimationFrame(sampleFrame);
    return () => {
      active = false;
      window.cancelAnimationFrame(frameId);
      demoRuntime.reset();
    };
  }, [demoRuntime]);

  const renderCount = (variant: DemoVariant, region: DemoRegion): number =>
    metrics.byVariant[variant][region].renderCount;
  const mountCount = (variant: DemoVariant, region: DemoRegion): number =>
    metrics.byVariant[variant][region].mountCount;

  return (
    <main
      data-testid="performance-isolation-demo"
      className="h-screen overflow-y-auto bg-background px-4 py-6 text-foreground"
    >
      <div className="mx-auto w-full max-w-[1500px] space-y-5">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {PAGE_COPY.eyebrow}
          </p>
          <h1 className="text-xl font-semibold">{PAGE_COPY.title}</h1>
          <p className="max-w-4xl text-sm leading-6 text-muted-foreground">
            {PAGE_COPY.description}
          </p>
        </header>

        <section className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card/70 p-3">
          <button
            type="button"
            data-testid="demo-start"
            className="rounded-md border border-primary/40 bg-primary/15 px-3 py-2 text-sm text-foreground"
            onClick={demoRuntime.start}
          >
            {PAGE_COPY.start}
          </button>
          <button
            type="button"
            data-testid="demo-stop"
            className="rounded-md border border-border px-3 py-2 text-sm text-foreground"
            onClick={demoRuntime.stop}
          >
            {PAGE_COPY.stop}
          </button>
          <button
            type="button"
            data-testid="demo-reset"
            className="rounded-md border border-border px-3 py-2 text-sm text-foreground"
            onClick={demoRuntime.reset}
          >
            {PAGE_COPY.reset}
          </button>
          <span
            data-testid="demo-phase"
            aria-live="polite"
            className="ml-auto text-sm text-muted-foreground"
          >
            {PAGE_COPY.phase}：{PHASE_TEXT[metrics.phase] ?? metrics.phase}
          </span>
        </section>

        <section className="grid gap-3 rounded-xl border border-border/70 bg-card/50 p-3 sm:grid-cols-2 lg:grid-cols-5">
          <PerformanceIsolationDemoMetricValue
            label={PAGE_COPY.rawDelta}
            value={metrics.rawDeltaCount}
            testId="demo-raw-delta-count"
          />
          <PerformanceIsolationDemoMetricValue
            label={PAGE_COPY.delivered}
            value={metrics.deliveredSnapshotCount}
            testId="demo-delivered-snapshot-count"
          />
          <PerformanceIsolationDemoMetricValue
            label={PAGE_COPY.outputHash}
            value={metrics.outputHash}
            testId="demo-output-hash"
          />
          <PerformanceIsolationDemoMetricValue
            label={PAGE_COPY.frameP95}
            value={`${metrics.frameP95Ms} ms`}
            testId="demo-frame-p95"
          />
          <PerformanceIsolationDemoMetricValue
            label={PAGE_COPY.outputContract}
            value={PAGE_COPY.outputContractValue}
            testId="demo-output-contract"
          />
        </section>

        <section className="overflow-x-auto rounded-xl border border-border/70 bg-card/50 p-3">
          <table className="w-full min-w-[760px] text-left text-xs">
            <caption className="mb-2 text-left text-sm font-medium text-foreground">
              {PAGE_COPY.metricsCaption}
            </caption>
            <thead className="text-muted-foreground">
              <tr>
                <th className="px-2 py-1 font-normal">{PAGE_COPY.mode}</th>
                {DEMO_REGIONS.map(region => (
                  <th key={region} className="px-2 py-1 font-normal">
                    {REGION_TEXT[region]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DEMO_VARIANTS.map(variant => (
                <tr key={variant} className="border-t border-border/50">
                  <th className="px-2 py-2 font-medium text-foreground">
                    {VARIANT_TEXT[variant]}
                  </th>
                  {DEMO_REGIONS.map(region => (
                    <td
                      key={region}
                      className="px-2 py-2 text-muted-foreground"
                    >
                      <span
                        data-testid={`demo-${variant}-${region}-render-count`}
                        className="tabular-nums text-foreground"
                      >
                        {renderCount(variant, region)}
                      </span>{' '}
                      {PAGE_COPY.render} /
                      <span
                        data-testid={`demo-${variant}-${region}-mount-count`}
                        className="ml-1 tabular-nums text-foreground"
                      >
                        {mountCount(variant, region)}
                      </span>{' '}
                      {PAGE_COPY.mount}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {PAGE_COPY.metricsNote}
          </p>
        </section>

        <section className="grid items-start gap-4 lg:grid-cols-3">
          {DEMO_VARIANTS.map(variant => (
            <PerformanceIsolationDemoColumn
              key={variant}
              variant={variant}
              runtime={demoRuntime}
            />
          ))}
        </section>
      </div>
    </main>
  );
}
