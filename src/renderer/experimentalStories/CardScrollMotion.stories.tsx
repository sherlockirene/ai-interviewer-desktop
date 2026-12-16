// 隔离的整卡滚动显现预览，复用正式图表、主题和调度。
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, waitFor } from 'storybook/test';
import { ChartFrame } from '../shared/ui/primitives/charts/ChartFrame';
import { ChartViewportScope } from '../shared/ui/primitives/charts/ChartViewportScope';
import { ThemeScope } from '../shared/ui/theme/ThemeScope';
import { ScrollRevealCard } from './ScrollRevealCard';

const COPY = {
  title: '让注意力，自然落在内容上。',
  description: '滚动推进整张卡片的显现。停下暂停，回滚回退。',
  replay: '重新体验',
  cue: '向下滚动',
  note: '背景、标题与图表作为一个整体显现',
  titles: ['练习稳定度', '表达完整度', '证据覆盖率', '复习进展'],
  captions: [
    '稳步提升，保持练习节奏',
    '让回答的结构更完整',
    '用可验证的事实支撑判断',
    '每次练习，积累一点进步',
  ],
  labels: ['第 1 次', '第 2 次', '第 3 次', '第 4 次'],
};
const VALUES = [
  [58, 71, 76, 84],
  [42, 63, 74, 88],
  [35, 55, 68, 82],
  [24, 48, 70, 91],
];

interface CardScrollMotionProps {
  mode: 'light' | 'dark';
}

function CardScrollMotion({ mode }: CardScrollMotionProps) {
  const [key, setKey] = React.useState(0);
  const scroll = React.useRef<HTMLDivElement>(null);
  return (
    <ThemeScope
      preferences={{ mode, accent: 'blue' }}
      className="min-h-screen bg-[var(--ui-surface-base)] p-8 text-[var(--ui-text-primary)]"
    >
      <main className="mx-auto max-w-4xl">
        <header className="mb-6 flex items-start justify-between gap-6">
          <div>
            <h1 className="text-2xl font-semibold">{COPY.title}</h1>
            <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">
              {COPY.description}
            </p>
          </div>
          <button
            type="button"
            className="shrink-0 rounded-lg border border-[var(--ui-border)] px-4 py-2 text-sm hover:bg-[var(--ui-neutral-hover)]"
            onClick={() => {
              if (scroll.current) scroll.current.scrollTop = 0;
              setKey(previous => previous + 1);
            }}
          >
            {COPY.replay}
          </button>
        </header>
        <ChartViewportScope navigationKey={String(key)} suspended={false}>
          <div
            ref={scroll}
            data-chart-viewport-root
            className="h-[min(76vh,760px)] min-h-[440px] space-y-6 overflow-y-auto p-4"
          >
            <div className="flex h-[42%] min-h-[180px] flex-col items-center justify-center gap-3 text-[var(--ui-text-secondary)]">
              <p className="text-sm">{COPY.note}</p>
              <span className="text-xs">{COPY.cue} ↓</span>
            </div>
            {COPY.titles.map((title, index) => (
              <ScrollRevealCard
                key={title}
                className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-6"
              >
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2 className="text-lg font-semibold">{title}</h2>
                  <span className="text-2xl font-semibold tabular-nums text-[var(--ui-text-primary)]">
                    {VALUES[index][3]}
                  </span>
                </div>
                <ChartFrame
                  ariaLabel={title}
                  height={220}
                  scrollReveal={false}
                  fallbackItems={VALUES[index].map((value, i) => ({
                    label: COPY.labels[i],
                    value,
                  }))}
                  option={{
                    animation: false,
                    color: ['var(--chart-1)'],
                    grid: { top: 16, right: 12, bottom: 28, left: 32 },
                    xAxis: {
                      type: 'category',
                      data: COPY.labels,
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
                      splitLine: {
                        lineStyle: { color: 'var(--ui-chart-grid)' },
                      },
                    },
                    series: [
                      {
                        type: 'line',
                        data: VALUES[index],
                        smooth: true,
                        symbolSize: 6,
                        lineStyle: { width: 2 },
                      },
                    ],
                  }}
                />
                <p className="mt-3 text-sm text-[var(--ui-text-secondary)]">
                  {COPY.captions[index]}
                </p>
              </ScrollRevealCard>
            ))}
          </div>
        </ChartViewportScope>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Experimental/Charts/CardScrollMotion',
  component: CardScrollMotion,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'dark' },
} satisfies Meta<typeof CardScrollMotion>;
export default meta;
type Story = StoryObj<typeof meta>;
export const WholeCard: Story = {};
export const LightTheme: Story = { args: { mode: 'light' } };

/** 测量整卡而非内部画布，验证手势控制与无双重动画。 */
export const Verification: Story = {
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(
      '[data-chart-viewport-root]'
    );
    if (!root) throw new Error('缺少滚动容器');
    const cards = root.querySelectorAll<HTMLElement>('[data-reveal-card]');
    const card = cards[1];
    const track = card.parentElement;
    if (!track) throw new Error('缺少稳定占位');
    const top =
      track.getBoundingClientRect().top -
      root.getBoundingClientRect().top +
      root.scrollTop -
      root.clientTop;
    const position = top - root.clientHeight * 0.7;
    root.scrollTop = position;
    await waitFor(() => expect(card.querySelector('svg')).toBeTruthy());
    await new Promise(resolve => setTimeout(resolve, 550));
    const opacity = () => Number(getComputedStyle(card).opacity);
    const chart = card.querySelector<HTMLElement>('[data-chart-frame]');
    if (!chart) throw new Error('缺少图表');
    await expect(getComputedStyle(chart).opacity).toBe('1');
    await expect(getComputedStyle(chart).transform).toBe('none');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await expect(opacity()).toBe(1);
      return;
    }
    const paused = opacity();
    await expect(paused).toBeGreaterThan(0.1);
    await expect(paused).toBeLessThan(0.85);
    const stableTop = track.getBoundingClientRect().top;
    root.scrollTop = position + root.clientHeight * 0.2;
    await waitFor(() => expect(opacity()).toBeGreaterThan(paused + 0.1));
    root.scrollTop = position;
    await waitFor(() => expect(opacity()).toBeCloseTo(paused, 1));
    await expect(track.getBoundingClientRect().top).toBeCloseTo(stableTop, 1);
    root.scrollTop = root.scrollHeight - root.clientHeight;
    await waitFor(() =>
      expect(Number(getComputedStyle(cards[3]).opacity)).toBe(1)
    );
  },
};
