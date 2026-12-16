// 使用固定槽位展示多个 0–100 精确分值的得分环 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import { getScoreColor } from './scoreSemantics';

/** 得分环的单个维度数据。 */
export interface ScoreRingItem {
  /** 跨图表选择保持稳定的维度标识。 */
  id: string;
  /** 向用户展示的维度名称。 */
  label: string;
  /** 0–100 精确分值；模型未返回时为空。 */
  value?: number;
}

/** ScoreRingChart 的展示参数。 */
export interface ScoreRingChartProps {
  /** 当前在中心和图例中强调的有效维度 ID。 */
  activeItemId?: string;
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按固定展示顺序排列的完整维度槽位。 */
  items: ScoreRingItem[];
  /** 点击右侧有效维度按钮后返回稳定维度 ID。 */
  onSelect?: (id: string) => void;
  /** 固定占位高度，或 100% 填满父级分配的画布。 */
  height?: number | string;
}

const SCORE_RING_TEXT = { missing: '缺失' };

/** 使用多个 ECharts 环图紧凑呈现精确分值和缺失槽位。 */
export const ScoreRingChart: React.FC<ScoreRingChartProps> = ({
  activeItemId,
  ariaLabel,
  items,
  onSelect,
  height = 144,
}) => {
  const validItems = items.filter(
    (item): item is ScoreRingItem & { value: number } =>
      typeof item.value === 'number'
  );
  const activeItem =
    validItems.find(item => item.id === activeItemId) ?? validItems[0];
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true },
      graphic: activeItem
        ? [
            {
              type: 'text',
              left: 'center',
              top: '40%',
              style: {
                fill: 'var(--ui-text-secondary)',
                font: '10px sans-serif',
                text: activeItem.label,
                textAlign: 'center',
              },
            },
            {
              type: 'text',
              left: 'center',
              top: '50%',
              style: {
                fill: getScoreColor(activeItem.value),
                font: '500 14px sans-serif',
                text: `${activeItem.value}`,
                textAlign: 'center',
              },
            },
          ]
        : [],
      series: items.map((item, index) => {
        const hasScore = typeof item.value === 'number';
        const score = typeof item.value === 'number' ? item.value : 0;
        const outerRadius = 94 - index * 12.5;
        return {
          type: 'pie',
          animationDuration: 200,
          center: ['50%', '50%'],
          radius: [`${outerRadius - 8.3}%`, `${outerRadius}%`],
          label: { show: false },
          silent: true,
          emphasis: { scale: false },
          data: hasScore
            ? [
                {
                  id: item.id,
                  name: item.label,
                  value: score,
                  itemStyle: {
                    color: getScoreColor(score),
                    opacity: item.id === activeItem?.id ? 1 : 0.72,
                  },
                  emphasis: { itemStyle: { opacity: 1 } },
                },
                {
                  name: `${item.label}剩余`,
                  value: 100 - score,
                  itemStyle: { color: 'var(--ui-surface-raised)' },
                  emphasis: { disabled: true },
                  silent: true,
                  tooltip: { show: false },
                },
              ]
            : [
                {
                  name: `${item.label}${SCORE_RING_TEXT.missing}`,
                  value: 100,
                  itemStyle: {
                    borderColor: 'var(--ui-status-warning)',
                    borderType: 'dashed',
                    borderWidth: 1,
                    color: 'var(--ui-surface-card)',
                  },
                  emphasis: { disabled: true },
                  tooltip: { show: false },
                },
              ],
        };
      }),
      tooltip: { show: false },
    }),
    [activeItem, items]
  );

  const fillsParent = height === '100%';
  return (
    <div
      className={`grid min-w-0 grid-cols-[minmax(8.75rem,1.1fr)_minmax(6.5rem,0.9fr)] items-center gap-2 ${
        fillsParent ? 'h-full min-h-0' : ''
      }`}
    >
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={validItems}
        height={height}
        className={fillsParent ? 'h-full min-h-0' : ''}
        option={option}
      />
      <div className="space-y-1" data-score-ring-legend>
        {items.map(item =>
          typeof item.value === 'number' ? (
            <button
              aria-pressed={item.id === activeItem?.id}
              className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-[length:var(--ui-font-size-10px)] transition-colors hover:bg-[var(--ui-neutral-hover)] ${
                item.id === activeItem?.id
                  ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-text-primary)]'
                  : 'text-[var(--ui-text-secondary)]'
              }`}
              data-score-ring-select={item.id}
              key={item.id}
              onClick={() => onSelect?.(item.id)}
              type="button"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: getScoreColor(item.value) }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <strong className="font-medium tabular-nums text-[var(--ui-text-primary)]">
                {item.value}
              </strong>
            </button>
          ) : (
            <span
              className="flex items-center justify-between gap-2 px-1.5 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]"
              data-score-ring-missing={item.id}
              key={item.id}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full border border-dashed border-[var(--ui-status-warning)]"
                />
                <span className="truncate">{item.label}</span>
              </span>
              <strong className="font-medium">{SCORE_RING_TEXT.missing}</strong>
            </span>
          )
        )}
      </div>
    </div>
  );
};
