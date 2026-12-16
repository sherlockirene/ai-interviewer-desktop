// 开发性能 Demo 中直接订阅指定变体状态的回答叶子区域。

import {
  usePerformanceDemoRenderProbe,
  usePerformanceDemoSnapshot,
} from './performanceIsolationDemoHooks';
import type {
  DemoVariant,
  PerformanceIsolationDemoRuntime,
} from './performanceIsolationDemoStore';

/** 叶子订阅模式回答区域的页面输入。 */
export interface PerformanceIsolationDemoIsolatedAnswerRegionProps {
  /** 中文：当前对照实验的变体名称。 */
  variant: DemoVariant;
  /** 中文：独立 Demo 的模拟流和指标状态源。 */
  runtime: PerformanceIsolationDemoRuntime;
}

const ANSWER_TITLE = '流式回答叶子区域';
const EMPTY_ANSWER_TEXT = '等待模拟流开始';

export function PerformanceIsolationDemoIsolatedAnswerRegion({
  variant,
  runtime,
}: PerformanceIsolationDemoIsolatedAnswerRegionProps) {
  const snapshot = usePerformanceDemoSnapshot(runtime, variant);
  usePerformanceDemoRenderProbe(runtime, variant, 'answer');

  return (
    <section
      data-testid={`demo-${variant}-answer-region`}
      className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground">{ANSWER_TITLE}</h3>
        <span
          data-testid={`demo-${variant}-answer-phase`}
          className="text-xs text-muted-foreground"
        >
          {snapshot.phase}
        </span>
      </div>
      <p
        data-testid={`demo-${variant}-answer-text`}
        className="min-h-20 whitespace-pre-wrap text-xs leading-5 text-foreground/90"
      >
        {snapshot.text || EMPTY_ANSWER_TEXT}
      </p>
    </section>
  );
}
