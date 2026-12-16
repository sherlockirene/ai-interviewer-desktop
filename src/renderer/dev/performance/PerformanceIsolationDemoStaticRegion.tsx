// 开发性能 Demo 的静态简历、岗位和复盘展示区域。

import { memo } from 'react';

import { usePerformanceDemoRenderProbe } from './performanceIsolationDemoHooks';
import type {
  DemoVariant,
  PerformanceIsolationDemoRuntime,
} from './performanceIsolationDemoStore';

type DemoStaticRegion = 'context' | 'replay';

/** 静态实验区域的页面输入。 */
export interface PerformanceIsolationDemoStaticRegionProps {
  /** 中文：当前对照实验的变体名称。 */
  variant: DemoVariant;
  /** 中文：用于指标归类的静态区域名称。 */
  region: DemoStaticRegion;
  /** 中文：独立 Demo 的模拟流和指标状态源。 */
  runtime: PerformanceIsolationDemoRuntime;
}

const STATIC_REGION_TEXT: Record<
  DemoStaticRegion,
  { title: string; description: string }
> = {
  context: {
    title: '简历 / 岗位上下文',
    description: '这块内容代表不应被 QA 流式增量唤醒的上下文区域。',
  },
  replay: {
    title: '复盘静态区域',
    description: '这块内容代表不应被回答文本变化重新计算的复盘区域。',
  },
};

const STATIC_ROWS = [
  '候选人具备完整的项目背景与岗位相关经历。',
  '展示区域包含摘要、关键点、标签和操作入口。',
  '这些节点在实验期间不会依赖流式回答文本。',
  '如果父级被唤醒，普通组件仍会执行自己的函数。',
  '如果 props 保持稳定，memo 组件可以跳过自己的计算。',
  '状态订阅隔离则让父级本身不必收到高频更新。',
  '真实业务页面还需要额外测量布局和绘制成本。',
  '本区域故意保留足够节点，方便观察差异。',
];
const STATIC_LABEL = 'static';

export function PerformanceIsolationDemoStaticRegion({
  variant,
  region,
  runtime,
}: PerformanceIsolationDemoStaticRegionProps) {
  usePerformanceDemoRenderProbe(runtime, variant, region);
  const copy = STATIC_REGION_TEXT[region];

  return (
    <section
      data-testid={`demo-${variant}-${region}-region`}
      className="space-y-2 rounded-xl border border-border/60 bg-card/70 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground">{copy.title}</h3>
        <span className="text-xs uppercase tracking-wide text-muted-foreground">
          {STATIC_LABEL}
        </span>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        {copy.description}
      </p>
      <div className="space-y-1">
        {STATIC_ROWS.map(row => (
          <p key={row} className="text-xs leading-5 text-foreground/80">
            {row}
          </p>
        ))}
      </div>
    </section>
  );
}

/** 仅当静态区域 props 不变时跳过自身渲染的对照版本。 */
export const MemoizedPerformanceIsolationDemoStaticRegion = memo(
  PerformanceIsolationDemoStaticRegion
);
