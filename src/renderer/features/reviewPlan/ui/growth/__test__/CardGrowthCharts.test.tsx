// 卡片成长摘要图表只编码真实练习、AI 复盘和 FSRS 排期事实。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChartFrameProps } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import { CardGrowthActivityChart } from '../CardGrowthActivityChart';
import { CardGrowthCoverageChart } from '../CardGrowthCoverageChart';
import { CardGrowthLatestScoreChart } from '../CardGrowthLatestScoreChart';

const chartFrame = vi.hoisted(() => vi.fn());

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: (props: ChartFrameProps) => {
    chartFrame(props);
    return React.createElement('div', {
      'aria-label': props.ariaLabel,
      'data-chart-frame': true,
    });
  },
}));

const roots: ReturnType<typeof createRoot>[] = [];

const render = (element: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
  chartFrame.mockReset();
});

describe('CardGrowthActivityChart', () => {
	it('用日历热力图展示真实练习日期并标记下次排期', () => {
    const nextReviewAtTimestamp = Date.parse('2026-07-23T09:30:00+08:00');
    const container = render(
		<CardGrowthActivityChart
        ariaLabel="练习日历"
        attemptTimestamps={[
          Date.parse('2026-07-10T19:00:00+08:00'),
          Date.parse('2026-07-10T20:00:00+08:00'),
          Date.parse('2026-07-10T21:00:00+08:00'),
          Date.parse('2026-07-20T19:00:00+08:00'),
          Date.parse('2026-07-20T20:00:00+08:00'),
          Date.parse('2026-07-22T19:00:00+08:00'),
        ]}
        emptyLabel="暂无练习记录"
        locale="zh-CN"
        nextLabel="下次复习"
        nextReviewAtTimestamp={nextReviewAtTimestamp}
        nextReviewValueLabel="7 月 23 日 09:30"
        practiceCountLabel="累计练习"
        practiceDayLabel="练习日"
        formatPracticeDaysLabel={count => `${count} 天有练习`}
        totalCount={6}
        totalCountValueLabel="6 次"
      />
    );

    expect(
		container.querySelector('[data-growth-activity-chart]')?.getAttribute(
        'data-practice-count'
      )
    ).toBe('6');
    expect(
		container.querySelector('[data-growth-activity-chart]')?.getAttribute(
        'data-next-review-at'
      )
    ).toBe(String(nextReviewAtTimestamp));
    expect(container.textContent).not.toContain('7 月 23 日 09:30');
    expect(
      container.querySelector('[data-growth-activity-metric]')?.textContent
    ).toContain('6 次');
    expect(
		container.querySelector('[data-growth-activity-chart-plot]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-growth-activity-legend]')
    ).toBeNull();
    expect(container.textContent).not.toContain('练习日');
    expect(container.textContent).not.toContain('下次复习');

    const option = chartFrame.mock.calls.at(-1)?.[0].option;
    expect(chartFrame.mock.calls.at(-1)?.[0].height).toBe(112);
    expect(option.calendar.range).toEqual(['2026-04-03', '2026-07-23']);
    expect(option.calendar.orient).toBe('horizontal');
    expect(option.calendar.cellSize).toBe('auto');
    expect(option.calendar.top).toBe(8);
    expect(option.calendar.bottom).toBe(4);
    expect(option.calendar.dayLabel.fontSize).toBe(9);
    expect(option.calendar.monthLabel.fontSize).toBe(10);
    expect(option.calendar.monthLabel.nameMap.slice(3, 7)).toEqual([
      '4月',
      '5月',
      '6月',
      '7月',
    ]);
    const activity = option.series.find(
      (series: { id?: string }) => series.id === 'practice-activity-calendar'
    );
    expect(activity.type).toBe('heatmap');
    expect(activity.itemStyle).toMatchObject({
      borderColor: 'var(--ui-surface-card)',
      borderWidth: 1.5,
      borderRadius: 3,
    });
    expect(activity.data).toHaveLength(112);
    expect(
      activity.data.find(
        (item: { value: [string, number] }) => item.value[0] === '2026-07-10'
      )
    ).toMatchObject({ value: ['2026-07-10', 3] });
    expect(
      activity.data.find(
        (item: { value: [string, number] }) => item.value[0] === '2026-07-20'
      )
    ).toMatchObject({ value: ['2026-07-20', 2] });
    expect(
      activity.data.find(
        (item: { value: [string, number] }) => item.value[0] === '2026-07-22'
      )
    ).toMatchObject({ value: ['2026-07-22', 1] });
    expect(activity.data.at(-1)).toMatchObject({
      value: ['2026-07-23', 0],
    });
    expect(option.visualMap).toMatchObject({
      type: 'piecewise',
      show: false,
      pieces: [
        { value: 0, color: 'var(--ui-surface-raised)' },
        { value: 1, color: 'var(--ui-chart-heat-mid)' },
        { value: 2, color: 'var(--ui-chart-heat-high)' },
        { gt: 2, color: 'var(--ui-status-info)' },
      ],
    });
    const nextReview = option.series.find(
      (series: { id?: string }) => series.id === 'next-review-calendar-marker'
    );
    expect(nextReview.data).toEqual([
      expect.objectContaining({
        value: ['2026-07-23', 1],
        itemStyle: {
          color: 'var(--ui-status-success)',
          borderColor: 'var(--ui-surface-card)',
          borderWidth: 2,
        },
      }),
    ]);
    expect(nextReview.symbolSize).toBe(10);
    expect(
      option.tooltip.formatter({
        seriesId: 'next-review-calendar-marker',
        value: ['2026-07-23', 1],
      })
    ).toBe('下次复习 · 7 月 23 日 09:30');
  });

	it('缺少练习日期时仍保留日历结构，但所有日期都不标记练习', () => {
    const container = render(
		<CardGrowthActivityChart
        ariaLabel="练习日历"
        attemptTimestamps={[]}
        emptyLabel="暂无练习记录"
        locale="zh-CN"
        nextLabel="下次复习"
        practiceCountLabel="累计练习"
        practiceDayLabel="练习日"
        formatPracticeDaysLabel={count => `${count} 天有练习`}
        nextReviewValueLabel="待排期"
        totalCount={0}
        totalCountValueLabel="0 次"
      />
    );

    expect(container.querySelector('[data-growth-activity-calendar]')).toBeTruthy();
    expect(container.querySelector('[data-chart-frame]')).toBeTruthy();
    expect(
      container.querySelector('[data-growth-activity-legend]')
    ).toBeNull();
    expect(
      container.querySelector('[data-growth-activity-chart]')?.getAttribute(
        'data-visible-practice-days'
      )
    ).toBe('0');
    const option = chartFrame.mock.calls.at(-1)?.[0].option;
    const activity = option.series.find(
      (series: { id?: string }) => series.id === 'practice-activity-calendar'
    );
    expect(activity.data).toHaveLength(112);
    expect(
      activity.data.every(
        (item: { value: [string, number] }) => item.value[1] === 0
      )
    ).toBe(true);
    expect(option.visualMap.pieces[0]).toEqual({
      value: 0,
      color: 'var(--ui-surface-raised)',
    });
  });

  it('下次排期远于展示窗口时仍围绕最近练习展示真实记录', () => {
    const container = render(
		<CardGrowthActivityChart
        ariaLabel="练习日历"
        attemptTimestamps={[Date.parse('2026-07-20T19:00:00+08:00')]}
        emptyLabel="暂无练习记录"
        locale="zh-CN"
        nextLabel="下次复习"
        nextReviewAtTimestamp={Date.parse('2027-01-10T09:30:00+08:00')}
        nextReviewValueLabel="2027 年 1 月 10 日"
        practiceCountLabel="累计练习"
        practiceDayLabel="练习日"
        formatPracticeDaysLabel={count => `${count} 天有练习`}
        totalCount={1}
        totalCountValueLabel="1 次"
      />
    );

    expect(
		container.querySelector('[data-growth-activity-chart]')?.getAttribute(
        'data-visible-practice-days'
      )
    ).toBe('1');
    const option = chartFrame.mock.calls.at(-1)?.[0].option;
    expect(option.calendar.range).toEqual(['2026-03-31', '2026-07-20']);
    const activity = option.series.find(
      (series: { id?: string }) => series.id === 'practice-activity-calendar'
    );
    expect(activity.data.at(-1)).toMatchObject({
      value: ['2026-07-20', 1],
    });
    expect(option.visualMap.pieces[1]).toEqual({
      value: 1,
      color: 'var(--ui-chart-heat-mid)',
    });
    expect(
      option.series.find(
        (series: { id?: string }) => series.id === 'next-review-calendar-marker'
      )?.data
    ).toEqual([]);
  });
});

describe('CardGrowthCoverageChart', () => {
	it('用紧凑居中环图呈现覆盖率，并在下方列出覆盖数', () => {
    const container = render(
      <CardGrowthCoverageChart
        ariaLabel="AI 复盘覆盖"
        coveredCount={3}
        coveredLabel="已复盘"
        emptyLabel="暂无练习"
        pendingLabel="待复盘"
        totalCount={5}
      />
    );

    expect(
      container.querySelector('[data-growth-ai-coverage-chart]')?.getAttribute(
        'data-covered-count'
      )
    ).toBe('3');
    expect(container.textContent).toContain('已复盘');
    expect(container.textContent).toContain('待复盘');
    const option = chartFrame.mock.calls.at(-1)?.[0].option;
    expect(chartFrame.mock.calls.at(-1)?.[0].height).toBe(144);
    expect(option.series[0].type).toBe('pie');
	expect(option.series[0].radius).toEqual(['70%', '84%']);
	expect(option.series[0].itemStyle.borderRadius).toBe(8);
    expect(option.series[0].data[1].itemStyle.color).toBe(
      'var(--ui-border)'
    );
    expect(option.graphic[0].style.text).toBe('60%');
	expect(option.graphic[0].style.font).toBe('700 20px sans-serif');
	expect(container.querySelector('[data-growth-coverage-legend]')?.textContent).toContain('已复盘3');
	expect(container.querySelector('[data-growth-coverage-legend]')?.textContent).toContain('待复盘2');
    expect(
      container.querySelector('[data-growth-coverage-chart-plot]')?.className
			).toContain('w-36');
    expect(container.textContent).not.toContain('3 / 5');
    expect(option.series[0].data.map((item: { value: number }) => item.value)).toEqual([
      3, 2,
    ]);
  });

  it('没有练习时显示 0/0 和空环，不制造覆盖分母', () => {
    const container = render(
      <CardGrowthCoverageChart
        ariaLabel="AI 复盘覆盖"
        coveredCount={0}
        coveredLabel="已复盘"
        emptyLabel="暂无练习"
        pendingLabel="待复盘"
        totalCount={0}
      />
    );

    const option = chartFrame.mock.calls.at(-1)?.[0].option;
    expect(option.series[0].data).toEqual([]);
    expect(option.graphic[0].style.text).toBe('暂无练习');
    expect(
		container.querySelector('[data-growth-coverage-legend]')?.textContent
	).toContain('已复盘0');
  });
});

describe('CardGrowthLatestScoreChart', () => {
  it('以居中的整圆仪表突出分数，数字与分母在同一视觉轴上', () => {
    const container = render(
      <CardGrowthLatestScoreChart
        ariaLabel="最近有效分数 88 分"
        label="最近有效分数"
        remainingLabel="剩余分值"
        value={88}
      />
    );

    expect(
      container.querySelector('[data-growth-latest-score-ring]')?.className
    ).toContain('w-36');
    const option = chartFrame.mock.calls.at(-1)?.[0].option;
    const scoreRing = option.series[0];
    expect(scoreRing).toMatchObject({
      type: 'pie',
      center: ['50%', '50%'],
      radius: ['70%', '84%'],
      startAngle: 90,
      clockwise: true,
      label: { show: false },
      labelLine: { show: false },
    });
    expect(scoreRing.data.map((item: { value: number }) => item.value)).toEqual([
      88,
      12,
    ]);
    expect(scoreRing.itemStyle.borderRadius).toBe(8);
    expect(scoreRing.data[1].name).toBe('剩余分值');
    expect(option.graphic[0].style.text).toBe('{score|88}\n{unit|/100}');
    expect(option.graphic[0].style.rich.score.fontSize).toBe(20);
    expect(option.graphic[0].style.rich.unit.fontSize).toBe(10);
    expect(chartFrame.mock.calls.at(-1)?.[0].height).toBe(144);
    expect(
      container.querySelector('[data-growth-latest-score-ring]')?.className
    ).toContain('w-36');
  });

  it('覆盖率与最近分数共用环图尺寸、环宽和中心主数字字号', () => {
    render(
      <>
        <CardGrowthCoverageChart
          ariaLabel="AI 复盘覆盖"
          coveredCount={3}
          coveredLabel="已复盘"
          emptyLabel="暂无练习"
          pendingLabel="待复盘"
          totalCount={5}
        />
        <CardGrowthLatestScoreChart
          ariaLabel="最近有效分数 88 分"
          label="最近有效分数"
          remainingLabel="剩余分值"
          value={88}
        />
      </>
    );

    const [coverageProps, scoreProps] = chartFrame.mock.calls.map(
      ([props]) => props
    );
    const coverageRing = coverageProps.option.series[0];
    const scoreRing = scoreProps.option.series[0];

    expect(coverageProps.height).toBe(scoreProps.height);
    expect(coverageRing.radius).toEqual(scoreRing.radius);
    expect(coverageRing.center).toEqual(scoreRing.center);
    expect(coverageRing.itemStyle.borderRadius).toBe(
      scoreRing.itemStyle.borderRadius
    );
    expect(coverageRing.itemStyle.borderRadius).toBe(8);
    expect(coverageProps.option.graphic[0].style.font).toBe(
      '700 20px sans-serif'
    );
    expect(scoreProps.option.graphic[0].style.rich.score.fontSize).toBe(20);
    expect(scoreProps.option.graphic[0].style.rich.score.fill).toBe(
      coverageProps.option.graphic[0].style.fill
    );
  });
});
