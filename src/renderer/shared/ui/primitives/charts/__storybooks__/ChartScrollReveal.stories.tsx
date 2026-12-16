import type { Meta, StoryObj } from '@storybook/react-vite';
// 展示正式 ChartFrame 的视口预热与轻量揭示，不复制图表实现。
import type { EChartsCoreOption } from 'echarts/core';
import * as React from 'react';
import { expect, userEvent, waitFor } from 'storybook/test';
import { ThemeScope } from '../../../theme/ThemeScope';
import { ChartFrame } from '../ChartFrame';
import { ChartViewportScope } from '../ChartViewportScope';

const CHARTS = [
  { title: '练习稳定度', values: [58, 71, 76, 84] },
  { title: '表达完整度', values: [42, 63, 74, 88] },
  { title: '证据覆盖率', values: [35, 55, 68, 82] },
  { title: '复习进展', values: [24, 48, 70, 91] },
];

const createOption = (values: number[]): EChartsCoreOption => ({
  animation: false,
  color: ['var(--chart-1)'],
  grid: { top: 20, right: 16, bottom: 24, left: 28 },
  xAxis: {
    type: 'category',
    data: ['第 1 次', '第 2 次', '第 3 次', '第 4 次'],
    axisTick: { show: false },
    axisLabel: { color: 'var(--ui-text-secondary)' },
    axisLine: { lineStyle: { color: 'var(--ui-border)' } },
  },
  yAxis: {
    type: 'value',
    min: 0,
    max: 100,
    interval: 25,
    axisLabel: { color: 'var(--ui-text-secondary)' },
    splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
  },
  series: [{ type: 'line', data: values, smooth: true, symbolSize: 5 }],
});

interface ChartScrollRevealProps {
  mode: 'light' | 'dark';
  startBelowFold: boolean;
}

function ChartScrollReveal({ mode, startBelowFold }: ChartScrollRevealProps) {
  const [navigationKey, setNavigationKey] = React.useState('session-0');
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const replay = () => {
    setNavigationKey(key => `${key}-next`);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  return (
    <ThemeScope
      preferences={{ mode, accent: 'blue' }}
      className="min-h-screen bg-[var(--ui-surface-base)] p-8 text-[var(--ui-text-primary)]"
    >
      <main className="mx-auto max-w-3xl space-y-4">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">图表滚动揭示</h1>
            <p className="mt-1 text-sm text-[var(--ui-text-secondary)]">
              慢慢向下滚动，图表逐渐显现。停住暂停，回滚回退。
            </p>
          </div>
          <button
            className="shrink-0 rounded-md border border-[var(--ui-border)] px-3 py-2 text-sm hover:bg-[var(--ui-neutral-hover)]"
            onClick={replay}
            type="button"
          >
            重新演示
          </button>
        </header>
        <ChartViewportScope navigationKey={navigationKey} suspended={false}>
          <div
            className="h-[min(68vh,620px)] min-h-[440px] space-y-4 overflow-y-auto rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-4"
            data-chart-viewport-root
            ref={scrollRef}
          >
            {startBelowFold && (
              <div className="grid h-full place-items-center text-sm text-[var(--ui-text-secondary)]">
                向下滚动，观察图表随位置显现
              </div>
            )}
            {CHARTS.map(({ title, values }) => (
              <section
                className="overflow-hidden rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-base)] p-4"
                key={title}
              >
                <h2 className="text-sm font-medium">{title}</h2>
                <ChartFrame
                  ariaLabel={title}
                  fallbackItems={values.map((value, valueIndex) => ({
                    label: `第 ${valueIndex + 1} 次`,
                    value,
                  }))}
                  height={220}
                  option={createOption(values)}
                />
                <p className="text-xs text-[var(--ui-text-secondary)]">
                  最近 4 次练习
                </p>
              </section>
            ))}
          </div>
        </ChartViewportScope>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Components/Charts/ScrollReveal',
  component: ChartScrollReveal,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'dark', startBelowFold: false },
} satisfies Meta<typeof ChartScrollReveal>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Scrolling: Story = {};
export const WaitingBelowFold: Story = { args: { startBelowFold: true } };
export const LightTheme: Story = { args: { mode: 'light' } };

export const ScrollProgress: Story = {
  args: { startBelowFold: true },
};

/** 与手动体验分离，避免自动测试抢走用户的滚动位置。 */
export const ScrollProgressVerification: Story = {
  args: { startBelowFold: true },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(
      '[data-chart-viewport-root]'
    );
    const chart = root?.querySelector<HTMLElement>('[data-chart-frame]');
    const track = chart?.parentElement;
    if (!root || !chart || !track) throw new Error('图表滚动演示未挂载');
    const chartTop =
      track.getBoundingClientRect().top -
      root.getBoundingClientRect().top +
      root.scrollTop -
      root.clientTop;
    // 图表顶部已进入视口 30%，此时仍应能看到明显的中间状态。
    const partialScroll = chartTop - root.clientHeight * 0.7;
    root.scrollTop = partialScroll;
    await waitFor(() => expect(chart.querySelector('svg')).toBeTruthy());
    // 时间过渡在此已结束；真正的滚动动画应仍停在中间进度。
    await new Promise(resolve => setTimeout(resolve, 550));
    const opacity = () => Number(getComputedStyle(chart).opacity);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await expect(opacity()).toBe(1);
      await expect(chart.hasAttribute('data-chart-scroll-driven')).toBe(false);
      return;
    }
    const paused = opacity();
    await expect(paused).toBeGreaterThan(0.1);
    await expect(paused).toBeLessThan(0.85);
    root.scrollTop = partialScroll + root.clientHeight * 0.2;
    await waitFor(() => expect(opacity()).toBeGreaterThan(paused + 0.1));
    root.scrollTop = partialScroll;
    await waitFor(() => expect(opacity()).toBeCloseTo(paused, 1));
    // 最后一张图也必须能在滚到底时完整显示，不能永远停在半透明状态。
    root.scrollTop = root.scrollHeight - root.clientHeight;
    const lastChart = root.querySelector<HTMLElement>(
      'section:last-child [data-chart-frame]'
    );
    if (!lastChart) throw new Error('末尾图表未挂载');
    await waitFor(() =>
      expect(Number(getComputedStyle(lastChart).opacity)).toBe(1)
    );
    const replay = canvasElement.querySelector('button');
    if (!replay) throw new Error('重新演示按钮未挂载');
    await userEvent.click(replay);
    await waitFor(() => expect(root.scrollTop).toBe(0));
    root.scrollTop = partialScroll;
    await waitFor(() => expect(opacity()).toBeCloseTo(paused, 1));
  },
};

/** 局域网旧浏览器预览也必须保持相同的滚动进度语义。 */
export const ScrollProgressFallback: Story = {
  args: { startBelowFold: true },
  beforeEach: () => {
    const original = Object.getOwnPropertyDescriptor(window, 'ScrollTimeline');
    Object.defineProperty(window, 'ScrollTimeline', {
      configurable: true,
      value: undefined,
    });
    return () => {
      if (original) Object.defineProperty(window, 'ScrollTimeline', original);
      else Reflect.deleteProperty(window, 'ScrollTimeline');
    };
  },
  play: ScrollProgressVerification.play,
};
