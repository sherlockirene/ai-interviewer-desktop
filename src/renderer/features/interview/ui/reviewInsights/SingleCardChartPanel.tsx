import type { ReactNode } from 'react';
// 单卡概览图表共享的标题、说明与内容容器。
import {
  ChartScrollRevealCardContext,
  useChartScrollRevealCard,
} from 'renderer/shared/ui/primitives/charts/ChartScrollRevealCard';

/** SingleCardChartPanel 的展示参数。 */
export interface SingleCardChartPanelProps {
  /** 图表名称。 */
  title: string;
  /** 不依赖 Hover 的图表用途说明；标题已足够自解释时可省略。 */
  description?: string;
  /** 实际图表 Primitive。 */
  children: ReactNode;
  /** 布局需要的附加样式。 */
  className?: string;
  /** 图表内容区需要的附加样式。 */
  contentClassName?: string;
  /** 与标题同排的紧凑关键指标。 */
  headerAccessory?: ReactNode;
}

/** 为单卡图表提供稳定、紧凑且带常驻说明的容器。 */
export const SingleCardChartPanel = ({
  title,
  description,
  children,
  className = '',
  contentClassName = '',
  headerAccessory,
}: SingleCardChartPanelProps) => {
  const revealRef = useChartScrollRevealCard<HTMLElement>();

  return (
    <section
      className={`rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-2 ${className}`}
      data-chart-reveal-card
      data-single-card-chart
      ref={revealRef}
    >
      <ChartScrollRevealCardContext.Provider value={true}>
        <div
          className="flex min-w-0 flex-wrap items-start justify-between gap-3"
          data-chart-panel-header
        >
          <div className="min-w-0">
            <h4 className="text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
              {title}
            </h4>
            {description ? (
              <p
                className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]"
                data-chart-description
              >
                {description}
              </p>
            ) : null}
          </div>
          {headerAccessory}
        </div>
        <div className={`mt-1.5 ${contentClassName}`} data-review-chart-content>
          {children}
        </div>
      </ChartScrollRevealCardContext.Provider>
    </section>
  );
};
