// 开发性能 Demo 的单列对照实验容器。

import { memo, useEffect, useState } from 'react';

import { PerformanceIsolationDemoAnswerRegion } from './PerformanceIsolationDemoAnswerRegion';
import { PerformanceIsolationDemoIsolatedAnswerRegion } from './PerformanceIsolationDemoIsolatedAnswerRegion';
import {
  MemoizedPerformanceIsolationDemoStaticRegion,
  PerformanceIsolationDemoStaticRegion,
} from './PerformanceIsolationDemoStaticRegion';
import { usePerformanceDemoRenderProbe } from './performanceIsolationDemoHooks';
import type {
  DemoVariant,
  PerformanceIsolationDemoRuntime,
} from './performanceIsolationDemoStore';

/** 单列对照实验的页面输入。 */
export interface PerformanceIsolationDemoColumnProps {
  /** 中文：当前列采用的状态更新模式。 */
  variant: DemoVariant;
  /** 中文：独立 Demo 的模拟流和指标状态源。 */
  runtime: PerformanceIsolationDemoRuntime;
}

const VARIANT_TEXT: Record<DemoVariant, { title: string; detail: string }> = {
  baseline: {
    title: '基线：父级高频状态',
    detail: '回答快照进入列容器，静态区域也会跟着执行。',
  },
  memo: {
    title: '仅 memo：静态子树跳过',
    detail: '列容器仍被唤醒，但静态子区域 props 不变。',
  },
  isolated: {
    title: '订阅隔离：只有回答叶子',
    detail: '列容器不订阅高频快照，回答叶子按变体键直接订阅。',
  },
};

export const PerformanceIsolationDemoColumn = memo(
  function PerformanceIsolationDemoColumn({
    variant,
    runtime,
  }: PerformanceIsolationDemoColumnProps) {
    usePerformanceDemoRenderProbe(runtime, variant, 'column');
    const [parentSnapshot, setParentSnapshot] = useState(() =>
      runtime.getSnapshot(variant)
    );

    useEffect(() => {
      if (variant === 'isolated') return;
      return runtime.subscribe(variant, () => {
        setParentSnapshot(runtime.getSnapshot(variant));
      });
    }, [runtime, variant]);

    const copy = VARIANT_TEXT[variant];
    const StaticRegion =
      variant === 'baseline'
        ? PerformanceIsolationDemoStaticRegion
        : MemoizedPerformanceIsolationDemoStaticRegion;

    return (
      <article
        data-testid={`demo-${variant}-column`}
        className="min-w-0 space-y-3 rounded-2xl border border-border/70 bg-background/80 p-3"
      >
        <header className="space-y-1">
          <h2 className="text-sm font-medium text-foreground">{copy.title}</h2>
          <p className="text-xs leading-5 text-muted-foreground">
            {copy.detail}
          </p>
        </header>
        <StaticRegion variant={variant} region="context" runtime={runtime} />
        <StaticRegion variant={variant} region="replay" runtime={runtime} />
        {variant === 'isolated' ? (
          <PerformanceIsolationDemoIsolatedAnswerRegion
            variant={variant}
            runtime={runtime}
          />
        ) : (
          <PerformanceIsolationDemoAnswerRegion
            variant={variant}
            runtime={runtime}
            snapshot={parentSnapshot}
          />
        )}
      </article>
    );
  }
);

PerformanceIsolationDemoColumn.displayName = 'PerformanceIsolationDemoColumn';
