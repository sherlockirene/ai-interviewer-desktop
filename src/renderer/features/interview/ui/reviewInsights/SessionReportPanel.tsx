import type { ReactNode } from 'react';
// 整轮复盘与评分报告使用的紧凑图表容器。
import {
  ChartScrollRevealCardContext,
  useChartScrollRevealCard,
} from 'renderer/shared/ui/primitives/charts/ChartScrollRevealCard';

/** SessionReportPanel 的展示参数。 */
export interface SessionReportPanelProps {
  /** 图表或结论卡名称。 */
  title: string;
  /** 不依赖 Hover 的用途和统计边界说明。 */
  description: string;
  /** 图表、结论或交互内容。 */
  children: ReactNode;
  /** 响应式网格需要的附加样式。 */
  className?: string;
  /** 与标题同排的紧凑指标。 */
  accessory?: ReactNode;
}

/** 为整轮报告提供稳定、紧凑且带常驻说明的容器。 */
export const SessionReportPanel = ({
  title,
  description,
  children,
  className = '',
  accessory,
}: SessionReportPanelProps) => {
  const revealRef = useChartScrollRevealCard<HTMLElement>();

  return (
    <section
      className={`min-w-0 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3 ${className}`}
      data-chart-reveal-card
      data-session-report-panel
      ref={revealRef}
    >
      <ChartScrollRevealCardContext.Provider value>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-xs font-medium text-[var(--ui-text-primary)]">
              {title}
            </h4>
            <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
              {description}
            </p>
          </div>
          {accessory ? <div className="shrink-0">{accessory}</div> : null}
        </div>
        <div className="mt-2">{children}</div>
      </ChartScrollRevealCardContext.Provider>
    </section>
  );
};
