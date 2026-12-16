import type { EChartsCoreOption } from 'echarts/core';
// 面试官岗位能力信号的类别构成环图。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import React from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';

/** 由现有定性岗位信号确定性汇总出的类别计数。 */
export interface InterviewerSignalMixItem {
  id: 'positive' | 'mixed' | 'negative' | 'insufficient';
  label: string;
  value: number;
  color: string;
}

const SIGNAL_MIX_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.assessmentSignals',
  {
    signals: '能力信号',
    total: '总数',
  }
);

/** 以份额而非强弱表达互斥的定性信号类别，避免伪造能力分数。 */
export const InterviewerSignalMixChart = ({
  items,
}: {
  items: InterviewerSignalMixItem[];
}) => {
  const visibleItems = items.filter(item => item.value > 0);
  const total = visibleItems.reduce((sum, item) => sum + item.value, 0);
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 240,
      aria: { enabled: true, decal: { show: false } },
      graphic:
        total > 0
          ? [
              {
                type: 'text',
                left: 'center',
                top: '40%',
                style: {
                  fill: 'var(--ui-text-subtle)',
                  font: '10px sans-serif',
                  text: SIGNAL_MIX_TEXT.total,
                  textAlign: 'center',
                },
              },
              {
                type: 'text',
                left: 'center',
                top: '50%',
                style: {
                  fill: 'var(--ui-text-primary)',
                  font: '600 20px sans-serif',
                  text: `${total}`,
                  textAlign: 'center',
                },
              },
            ]
          : [],
      series: [
        {
          type: 'pie',
          center: ['50%', '50%'],
          radius: ['58%', '80%'],
          minAngleToShowLabel: 4,
          avoidLabelOverlap: true,
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 3,
          },
          itemStyle: {
            borderColor: 'var(--ui-surface-raised)',
            borderWidth: 3,
            borderRadius: 4,
          },
          data: visibleItems.map(item => ({
            name: item.label,
            value: item.value,
            itemStyle: { color: item.color },
          })),
        },
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (params: { name?: string; value?: number }) =>
          `${params.name ?? ''}  ${translateI18nText(
            'interview',
            'reviewInsights.assessmentSignals.signalCount',
            '{{count}} 项',
            { count: params.value ?? 0 }
          )}`,
      },
    }),
    [total, visibleItems]
  );

  return (
    <div
      aria-label={SIGNAL_MIX_TEXT.signals}
      className="interviewer-signal-mix-container min-w-0"
      data-interviewer-signal-mix
    >
      <div data-interviewer-signal-mix-layout>
        <div data-interviewer-signal-mix-chart>
          <ChartFrame
            ariaLabel={SIGNAL_MIX_TEXT.signals}
            fallbackItems={visibleItems.map(item => ({
              label: item.label,
              value: item.value,
            }))}
            height={152}
            option={option}
          />
        </div>
        <div
          className="grid min-w-0 gap-y-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)]"
          data-interviewer-signal-mix-legend
        >
          {items.map(item => (
            <span
              className="inline-flex min-w-0 items-center gap-1.5"
              data-interviewer-signal-mix-item={item.id}
              key={item.id}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate">{item.label}</span>
              <strong className="ml-auto font-medium tabular-nums text-[var(--ui-text-primary)]">
                {item.value}
              </strong>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
