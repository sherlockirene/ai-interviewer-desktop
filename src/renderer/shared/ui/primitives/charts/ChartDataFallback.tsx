// 图表不可用时显示紧凑、可复制的数值替代内容。
import type React from 'react';
import type { ChartFallbackItem } from './chartTypes';

/** ChartDataFallback 的展示参数。 */
export interface ChartDataFallbackProps {
  /** 与图表一致的可访问名称。 */
  ariaLabel: string;
  /** 需要保留给用户读取的有效数据。 */
  items: ChartFallbackItem[];
  /** 为 true 时仅供辅助技术读取，不占用视觉空间。 */
  visuallyHidden?: boolean;
}

/** 为图表提供等价数值列表；图表失败时也作为可见降级界面。 */
export const ChartDataFallback: React.FC<ChartDataFallbackProps> = ({
  ariaLabel,
  items,
  visuallyHidden = false,
}) => (
  <dl
    aria-label={ariaLabel}
    className={
      visuallyHidden
        ? 'sr-only'
        : 'grid min-w-0 grid-cols-2 gap-x-3 gap-y-1 text-xs text-[var(--ui-text-secondary)]'
    }
    data-chart-alternative={visuallyHidden ? true : undefined}
    data-chart-fallback={visuallyHidden ? undefined : true}
    role={visuallyHidden ? undefined : 'status'}
  >
    {items.map(item => (
      <div className="contents" key={item.label}>
        <dt className="truncate">{item.label}</dt>
        <dd className="text-right tabular-nums text-[var(--ui-text-primary)]">
          {item.value}
        </dd>
      </div>
    ))}
  </dl>
);
