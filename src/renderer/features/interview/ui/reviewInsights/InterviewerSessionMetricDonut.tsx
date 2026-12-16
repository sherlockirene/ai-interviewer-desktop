// 同一评分摘要里的环图共用直径、圆角、环宽和中心排版。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts';
import type {
  ChartFallbackItem,
  ChartValueItem,
} from 'renderer/shared/ui/primitives/charts';

/** 环图右侧用于解释中心读数的紧凑指标。 */
export interface InterviewerSessionMetricDonutStat {
  /** 指标语义。 */
  label: string;
  /** 当前报告中的真实数量或比例。 */
  value: string | number;
  /** 与图中分段对应的语义色。 */
  color?: string;
}

/** 把不同摘要指标收敛到同一环图视觉规格。 */
export const InterviewerSessionMetricDonut = ({
  ariaLabel,
  centerLabel,
  centerValue,
  fallbackItems,
  items,
  stats,
}: {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 环心主读数下方的单位或语义。 */
  centerLabel: string;
  /** 环心主读数。 */
  centerValue: string;
  /** 图表故障时的完整数据替代文本。 */
  fallbackItems: ChartFallbackItem[];
  /** 环图分段，值必须来自当前报告。 */
  items: ChartValueItem[];
  /** 紧贴环图的计数图例。 */
  stats: InterviewerSessionMetricDonutStat[];
}) => {
  const total = items.reduce((sum, item) => sum + Math.max(item.value, 0), 0);
  const seriesItems = total > 0 ? items : [];
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true, decal: { show: false } },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '36%',
          style: {
            fill: 'var(--ui-text-primary)',
            fontSize: 18,
            fontWeight: 600,
            text: centerValue,
            textAlign: 'center',
          },
        },
        {
          type: 'text',
          left: 'center',
          top: '56%',
          style: {
            fill: 'var(--ui-text-subtle)',
            fontSize: 9,
            text: centerLabel,
            textAlign: 'center',
          },
        },
      ],
      series: [
        {
          type: 'pie',
          center: ['50%', '50%'],
          radius: ['66%', '84%'],
          startAngle: 90,
          clockwise: true,
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: false, focus: 'none' },
          itemStyle: {
            borderColor: 'var(--ui-surface-raised)',
            borderWidth: 3,
            borderRadius: 4,
          },
          data:
            seriesItems.length > 0
              ? seriesItems.map(item => ({
                  id: item.id,
                  name: item.label,
                  value: item.value,
                  itemStyle: { color: item.color },
                }))
              : [
                  {
                    name: ariaLabel,
                    value: 1,
                    itemStyle: { color: 'var(--ui-control-track)' },
                  },
                ],
        },
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: '{b}：{c}',
      },
    }),
    [ariaLabel, centerLabel, centerValue, seriesItems]
  );

  return (
    <div data-session-density-ring>
      <ChartFrame
        ariaLabel={ariaLabel}
        className="w-[108px] shrink-0"
        fallbackItems={fallbackItems}
        height={108}
        option={option}
      />
      <div data-session-density-ring-stats>
        {stats.map(stat => (
          <div
            className="flex min-w-0 items-center justify-between gap-2 text-[length:var(--ui-font-size-9px)]"
            key={stat.label}
          >
            <span className="flex min-w-0 items-center gap-1.5 text-[var(--ui-text-secondary)]">
              {stat.color ? (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: stat.color }}
                />
              ) : null}
              <span className="truncate">{stat.label}</span>
            </span>
            <strong className="shrink-0 font-medium tabular-nums text-[var(--ui-text-primary)]">
              {stat.value}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
};
