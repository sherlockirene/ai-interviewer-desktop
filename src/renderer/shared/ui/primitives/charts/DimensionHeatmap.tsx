// 题目与评分维度交叉比较的紧凑热力图 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type {
  ChartFallbackItem,
  HeatmapAxisItem,
  HeatmapCell,
} from './chartTypes';

/** 把热力图内部数值映射成用户可读分类的稳定语义。 */
export interface HeatmapValueCategory {
  /** 业务层用于绘图的稳定数值编码。 */
  value: number;
  /** 格子、Tooltip 和图例展示的分类名称。 */
  label: string;
  /** 当前分类的稳定语义色。 */
  color: string;
}

/** DimensionHeatmap 的通用展示参数。 */
export interface DimensionHeatmapProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 纵轴标签，通常表示题目。 */
  rows: HeatmapAxisItem[];
  /** 横轴标签，通常表示评分维度。 */
  columns: HeatmapAxisItem[];
  /** 通过行列稳定标识关联的交叉数值。 */
  cells: HeatmapCell[];
  /** 稳定占位高度；未提供时按数据行数计算。 */
  height?: number;
  /** 可选分类语义；提供后不再把内部数值编码直接展示给用户。 */
  valueCategories?: HeatmapValueCategory[];
  /** 当前选中的稳定题目 ID。 */
  activeRowId?: string;
  /** 点击单元格后选择所属题目。 */
  onSelectRow?: (id: string) => void;
}

/** 将通用矩阵数据渲染为热力图，并保留完整文字替代信息。 */
export const DimensionHeatmap: React.FC<DimensionHeatmapProps> = ({
  ariaLabel,
  rows,
  columns,
  cells,
  height,
  valueCategories,
  activeRowId,
  onSelectRow,
}) => {
  const rowIndex = React.useMemo(
    () => new Map(rows.map((item, index) => [item.id, index])),
    [rows]
  );
  const columnIndex = React.useMemo(
    () => new Map(columns.map((item, index) => [item.id, index])),
    [columns]
  );
  const fallbackItems = React.useMemo<ChartFallbackItem[]>(
    () =>
      cells.flatMap(cell => {
        const row = rows.find(item => item.id === cell.rowId);
        const column = columns.find(item => item.id === cell.columnId);
        return row && column
          ? [{ label: `${row.label} · ${column.label}`, value: cell.value }]
          : [];
      }),
    [cells, columns, rows]
  );
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 180,
      aria: { enabled: true, decal: { show: false } },
      grid: { top: 26, right: 8, bottom: 4, left: 72 },
      xAxis: {
        type: 'category',
        position: 'top',
        data: columns.map(item => item.label),
        axisLabel: {
          color: 'var(--ui-text-secondary)',
          fontSize: 9,
          interval: 0,
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: rows.map(item => item.label),
        axisLabel: {
          color: 'var(--ui-text-secondary)',
          fontSize: 9,
          width: 64,
          overflow: 'truncate',
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      visualMap: {
        min: 0,
        max: 100,
        show: false,
        ...(valueCategories
          ? {
              type: 'piecewise',
              dimension: 2,
              pieces: valueCategories.map(category => ({
                value: category.value,
                label: category.label,
                color: category.color,
              })),
            }
          : {
              inRange: {
                color: [
                  'var(--ui-chart-heat-low)',
                  'var(--ui-chart-heat-mid)',
                  'var(--ui-status-info)',
                ],
              },
            }),
      },
      series: [
        {
          type: 'heatmap',
          data: cells.flatMap<
            | number[]
            | {
                id: string;
                value: number[];
                itemStyle: { borderColor: string; borderWidth: number };
              }
          >(cell => {
            const x = columnIndex.get(cell.columnId);
            const y = rowIndex.get(cell.rowId);
            return x === undefined || y === undefined
              ? []
              : activeRowId || onSelectRow
                ? [
                    {
                      id: cell.rowId,
                      value: [x, y, cell.value],
                      itemStyle: {
                        borderColor:
                          cell.rowId === activeRowId
                            ? 'var(--ui-action)'
                            : 'var(--ui-surface-card)',
                        borderWidth: cell.rowId === activeRowId ? 2.5 : 1,
                      },
                    },
                  ]
                : [[x, y, cell.value]];
          }),
          label: {
            show: true,
            color: 'var(--ui-text-primary)',
            fontSize: 9,
            formatter: valueCategories
              ? (params: { value?: number[] }) => {
                  const value = params.value?.[2];
                  return (
                    valueCategories.find(category => category.value === value)
                      ?.label ?? ''
                  );
                }
              : undefined,
          },
          itemStyle: {
            borderColor: 'var(--ui-surface-card)',
            borderWidth: 2,
            borderRadius: 2,
          },
        },
      ],
      tooltip: {
        position: 'top',
        confine: true,
        formatter: valueCategories
          ? (params: { value?: number[] }) => {
              const [x, y, value] = params.value ?? [];
              const row = typeof y === 'number' ? rows[y] : undefined;
              const column = typeof x === 'number' ? columns[x] : undefined;
              const category = valueCategories.find(
                item => item.value === value
              );
              return `${row?.label ?? ''} · ${column?.label ?? ''}<br/>${category?.label ?? ''}`;
            }
          : undefined,
      },
    }),
    [
      cells,
      columnIndex,
      columns,
      rowIndex,
      rows,
      valueCategories,
      activeRowId,
      onSelectRow,
    ]
  );

  return (
    <div>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={fallbackItems}
        height={height ?? Math.max(92, rows.length * 24 + 30)}
        option={option}
        onDataSelect={onSelectRow}
      />
      {valueCategories ? (
        <div
          className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]"
          data-heatmap-category-legend
        >
          {valueCategories.map(category => (
            <span
              className="inline-flex items-center gap-1"
              key={category.value}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-sm"
                style={{ backgroundColor: category.color }}
              />
              {category.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
};
