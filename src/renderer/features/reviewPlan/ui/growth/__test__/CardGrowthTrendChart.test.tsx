// 单卡成长趋势图的数据语义与 ECharts 配置测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const chartInstance = {
  dispose: vi.fn(),
  off: vi.fn(),
  on: vi.fn(),
  resize: vi.fn(),
  setOption: vi.fn(),
};

vi.mock('echarts/core', () => ({
  init: vi.fn(() => chartInstance),
  use: vi.fn(),
}));

import { CardGrowthTrendChart } from '../CardGrowthTrendChart';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
  chartInstance.setOption.mockReset();
});

describe('CardGrowthTrendChart', () => {
  it('在同一图表中区分入池基线、AI 分数和四级自评', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() =>
      root.render(
        <CardGrowthTrendChart
          ariaLabel="单卡历次复习成长"
          baselineScore={42}
          items={[
            {
              attemptId: 'attempt-1',
              label: '首次',
              score: 48,
              selfRating: 'again',
            },
            {
              attemptId: 'attempt-2',
              label: '第 2 次',
              score: 69,
              selfRating: 'good',
            },
            {
              attemptId: 'attempt-3',
              label: '最近',
              score: 82,
              selfRating: 'easy',
            },
          ]}
        />
      )
    );

    // 正式图表按帧调度；等待真实绘图再检查语义，不要求挂载时同步重绘。
    await vi.waitFor(() => expect(chartInstance.setOption).toHaveBeenCalled());
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.yAxis).toHaveLength(2);
    expect(option.yAxis[0].axisLabel.color).toBe('var(--ui-text-subtle)');
    expect(option.yAxis[1].axisLabel.color).toBe('var(--ui-text-subtle)');
    expect(option.series.map((series: { name: string }) => series.name)).toEqual(
      ['入池基线', 'AI 总分', '用户自评']
    );
    expect(option.series[0].data).toEqual([42, 42, 42]);
    expect(
      option.series[1].data.map(
        (point: { id: string; value: number }) => point.value
      )
    ).toEqual([48, 69, 82]);
    expect(
      option.series[2].data.map(
        (point: { id: string; value: number }) => point.value
      )
    ).toEqual([1, 3, 4]);
    expect(option.series[2].step).toBe('end');
    expect(container.textContent).toContain('黄色虚线表示入池基线');
    expect(container.textContent).toContain('蓝色实线表示历次 AI 总分');
    expect(container.textContent).toContain(
      '紫色阶梯线表示用户四级自评（重来、困难、掌握、熟练）'
    );
  });
});
