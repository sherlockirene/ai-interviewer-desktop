// 整卡显现实验：外层保持布局，内层背景、标题与图表同步运动。
import * as React from 'react';
import { useChartViewportScope } from '../shared/ui/primitives/charts/ChartViewportScope';
import { attachChartScrollReveal } from '../shared/ui/primitives/charts/chartScrollReveal';

interface ScrollRevealCardProps {
  children: React.ReactNode;
  className?: string;
}

/** 复用正式时间轴；预览确认后再推广到正式卡片容器。 */
export function ScrollRevealCard({
  children,
  className,
}: ScrollRevealCardProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const scope = useChartViewportScope();
  React.useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    let binding: ReturnType<typeof attachChartScrollReveal> = null;
    const update = () => {
      binding?.dispose();
      binding = query.matches ? null : attachChartScrollReveal(card);
    };
    update();
    const observer = new ResizeObserver(() => binding?.refresh());
    observer.observe(card.parentElement ?? card);
    const source = card.closest('[data-chart-viewport-root]');
    if (source) observer.observe(source);
    query.addEventListener('change', update);
    return () => {
      observer.disconnect();
      query.removeEventListener('change', update);
      binding?.dispose();
    };
  }, [scope.navigationKey]);
  return (
    <div data-reveal-track>
      <div ref={ref} data-reveal-card className={className}>
        {children}
      </div>
    </div>
  );
}
