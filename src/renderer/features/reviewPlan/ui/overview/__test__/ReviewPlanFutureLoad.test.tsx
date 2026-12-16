// 验证未来负载图表不会因父组件无关状态变化而重复更新。
// @vitest-environment jsdom
import { act, useState } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanFutureLoadDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import { ReviewPlanFutureLoad } from '../ReviewPlanFutureLoad';

const chartOptionUpdates = vi.hoisted(() => vi.fn());

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', async () => {
  const React = await import('react');

  return {
    ChartFrame: ({ option }: { option: unknown }) => {
      React.useEffect(() => {
        chartOptionUpdates(option);
      }, [option]);
      return null;
    },
  };
});

afterEach(() => {
  cleanup();
  chartOptionUpdates.mockClear();
});

describe('ReviewPlanFutureLoad', () => {
  it('用堆叠柱和分钟折线同时表达卡次与预计负担', () => {
    const load = reviewPlanOverviewReadyFixture.futureLoad!;

    render(<ReviewPlanFutureLoad load={load} />);

    const option = chartOptionUpdates.mock.calls[0]?.[0] as
      | {
          series: Array<{
            data?: unknown[];
            name?: string;
            stack?: string;
            type?: string;
            yAxisIndex?: number;
          }>;
          yAxis: unknown[];
        }
      | undefined;

    expect(option?.series.map(series => series.type)).toEqual([
      'bar',
      'bar',
      'line',
    ]);
    expect(option?.series[0]?.stack).toBe('load');
    expect(option?.series[1]?.stack).toBe('load');
    expect(option?.series[2]).toMatchObject({
      data: load.days.map(day => day.estimatedMinutes),
      yAxisIndex: 1,
    });
    expect(option?.yAxis).toHaveLength(2);
  });

  it('为七日柱图留出稳定间距，并为单色堆叠柱保留完整圆角', () => {
    const load = reviewPlanOverviewReadyFixture.futureLoad!;

    render(<ReviewPlanFutureLoad load={load} />);

    const option = chartOptionUpdates.mock.calls[0]?.[0] as
      | {
          series: Array<{
            barCategoryGap?: string;
            barMaxWidth?: number;
            data?: Array<{
              itemStyle?: { borderRadius?: number | number[] };
              value?: number;
            }>;
            type?: string;
          }>;
        }
      | undefined;
    const confirmed = option?.series[0];
    const predicted = option?.series[1];

    expect(confirmed?.barCategoryGap).toBe('38%');
    expect(confirmed?.barMaxWidth).toBe(26);
    expect(predicted?.barCategoryGap).toBe('38%');
    expect(predicted?.barMaxWidth).toBe(26);
    expect(confirmed?.data?.[0]).toMatchObject({
      value: 3,
      itemStyle: { borderRadius: [0, 0, 3, 3] },
    });
    expect(predicted?.data?.[0]).toMatchObject({
      value: 1,
      itemStyle: { borderRadius: [3, 3, 0, 0] },
    });
    expect(confirmed?.data?.[2]).toMatchObject({
      value: 4,
      itemStyle: { borderRadius: 3 },
    });
  });

  it('将锁定阶段说明纳入每日卡片阵列，填合第八个上下文位', () => {
    const load = reviewPlanOverviewReadyFixture.futureLoad!;
    const { container } = render(<ReviewPlanFutureLoad load={load} />);
    const grid = container.querySelector('[data-future-load-day-grid]');

    expect(
      grid?.querySelectorAll('[data-future-load-day-card]')
    ).toHaveLength(load.days.length);
    expect(grid?.children).toHaveLength(load.days.length + 1);
    expect(
      grid?.querySelector('[data-future-load-context-card]')?.textContent
    ).toContain(load.lockedStage?.explanation);
  });

  it('图例色块与对应图表系列颜色一致', () => {
    const load = reviewPlanOverviewReadyFixture.futureLoad!;
    const { container } = render(<ReviewPlanFutureLoad load={load} />);

    expect(
      container.querySelector(
        '[data-future-load-legend="confirmed"]'
      )?.firstElementChild?.className
    ).toContain('bg-[var(--chart-2)]');
    expect(
      container.querySelector(
        '[data-future-load-legend="predicted"]'
      )?.firstElementChild?.className
    ).toContain('bg-[var(--chart-3)]');
  });

  it('预测暂不可用时仍显示队列自动刷新的说明', () => {
    const load = {
      ...reviewPlanOverviewReadyFixture.futureLoad!,
      days: [],
      status: 'unavailable' as const,
      statusMessage: '暂不可用',
    };
    const { container } = render(<ReviewPlanFutureLoad load={load} />);

    expect(container.textContent).toContain(load.refreshExplanation);
  });

  it('父组件无关状态变化时不重复更新未来负载图表', () => {
    const load = reviewPlanOverviewReadyFixture.futureLoad!;

    const Parent = () => {
      const [, setUnrelatedState] = useState(0);
      return (
        <>
          <button onClick={() => setUnrelatedState(value => value + 1)}>
            更新无关状态
          </button>
          <ReviewPlanFutureLoad load={load} />
        </>
      );
    };

    const { getByText } = render(<Parent />);
    expect(chartOptionUpdates).toHaveBeenCalledTimes(1);

    act(() => fireEvent.click(getByText('更新无关状态')));

    expect(chartOptionUpdates).toHaveBeenCalledTimes(1);
  });

  it('未来负载数据变化时仍更新图表', () => {
    const load = reviewPlanOverviewReadyFixture.futureLoad!;
    const changedLoad: ReviewPlanFutureLoadDisplayModel = {
      ...load,
      days: load.days.map((day, index) =>
        index === 0
          ? {
              ...day,
              confirmedDueCount: (day.confirmedDueCount ?? day.scheduledCount) + 1,
            }
          : day
      ),
    };
    const { rerender } = render(<ReviewPlanFutureLoad load={load} />);
    expect(chartOptionUpdates).toHaveBeenCalledTimes(1);

    rerender(<ReviewPlanFutureLoad load={changedLoad} />);

    expect(chartOptionUpdates).toHaveBeenCalledTimes(2);
  });
});
