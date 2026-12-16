// @vitest-environment jsdom
// 中文：实验候选图表必须忠实表达同一组逐题预计分钟数。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ReviewQueueDurationCharts,
  type DurationChartVariant,
} from '../ReviewQueueDurationCharts';
import { ReviewQueueDurationSummary } from '../ReviewQueueDurationSummary';

const summaryStyles = readFileSync(
  'src/renderer/experimentalStories/reviewQueueDurationSummary.css',
  'utf8'
);

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel, fallbackItems, option }: {
    ariaLabel: string;
    fallbackItems: Array<{ label: string; value: string | number }>;
    option: unknown;
  }) => (
    <div
      aria-label={ariaLabel}
      data-chart-fallback={JSON.stringify(fallbackItems)}
      data-chart-option={JSON.stringify(option)}
      data-testid="duration-candidate-chart"
    />
  ),
}));

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

const renderChart = (
  variant: DurationChartVariant,
  items = [
    { id: 'card-1', title: '缓存与数据库一致性', estimatedMinutes: 5 },
    { id: 'card-2', title: '重试机制如何避免重复执行', estimatedMinutes: 4 },
    { id: 'card-3', title: '如何证明优化由你推动', estimatedMinutes: 4 },
  ]
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<ReviewQueueDurationCharts items={items} variant={variant} />));
  const chart = container.querySelector<HTMLElement>(
    '[data-testid="duration-candidate-chart"]'
  );
  const option = JSON.parse(chart?.getAttribute('data-chart-option') ?? '{}') as {
    series?: Array<Record<string, unknown>>;
    xAxis?: { data?: string[] };
  };
  return { chart, container, option };
};

describe('ReviewQueueDurationCharts', () => {
  it('实验摘要将复习按钮组自身恢复为垂直居中定位', () => {
    expect(summaryStyles).toContain(
      '[data-review-queue-summary-actions] [data-review-entry-buttons]'
    );
    expect(summaryStyles).toContain('translate: none;');
  });

  it('队列构成与预计时长的圆环共用同一纵向起点', () => {
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-metrics\]\s*{[^}]*align-items:\s*start;/s
    );
  });

  it('摘要按队列构成、时长分布和操作区分配横向空间', () => {
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-experiment\]\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+max-content;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-metrics\]\s*{[^}]*grid-template-columns:\s*minmax\(290px,\s*0\.9fr\)\s+minmax\(480px,\s*1\.8fr\);/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-experiment\]\s*{[^}]*align-items:\s*start;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-actions\]\s*{[^}]*align-self:\s*end;/s
    );
  });

  it('中等宽度下上下排列两组环图，避免图例列过窄', () => {
    expect(summaryStyles).toMatch(
      /@media \(max-width: 840px\)\s*{\s*\[data-review-queue-summary-metrics\]\s*{\s*grid-template-columns: minmax\(0, 1fr\);/s
    );
  });

  it('窄屏将操作区独立置于摘要底部右侧，不挤压图表或按钮', () => {
    expect(summaryStyles).toMatch(
      /@media \(max-width: 1180px\)\s*{\s*\[data-review-queue-summary-experiment\]\s*{\s*grid-template-columns: minmax\(0, 1fr\);/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-actions\]\s*{[^}]*justify-self:\s*end;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-actions\]\s*\[data-review-entry-buttons\]\s*{[^}]*flex-wrap:\s*nowrap;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-actions\]\s*\[data-review-entry-actions\]\s*{[^}]*align-items:\s*center;[^}]*height:\s*84px;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-actions\]\s*\[data-resumable-review-notice\]\s*{[^}]*position:\s*absolute;[^}]*bottom:\s*0;/s
    );
    expect(summaryStyles).toMatch(
      /@media \(max-width: 560px\)[\s\S]*?\[data-duration-share-legend\]\s*{[^}]*display:\s*flex;[^}]*overflow-x:\s*auto;/s
    );
  });

  it('矩形树图按每题分钟数分配面积，不改变题目总时长', () => {
    const { chart, option } = renderChart('treemap');
    const series = option.series?.[0] as {
      type?: string;
      data?: Array<{ id?: string; value?: number }>;
    };

    expect(series?.type).toBe('treemap');
    expect(series?.data?.map(item => item.value)).toEqual([5, 4, 4]);
    expect(chart?.getAttribute('aria-label')).toContain('13');
  });

  it('环图按时长占比构成扇区，并保留题目稳定顺序', () => {
    const { option, container } = renderChart('donut');
    const series = option.series?.[0] as {
      type?: string;
      data?: Array<{ id?: string; value?: number }>;
    };

    expect(series?.type).toBe('pie');
    expect(series?.data?.map(item => item.value)).toEqual([5, 4, 4]);
    expect(series?.data?.map(item => item.id)).toEqual(['card-1', 'card-2', 'card-3']);
    expect(
      container.querySelector(
        '[data-review-queue-compact-donut="duration"] > span > span'
      )?.textContent
    ).toBe('分钟');
    expect(
      container
        .querySelector<HTMLElement>('[data-duration-share-legend]')
        ?.style.getPropertyValue('--review-queue-duration-columns')
    ).toBe('3');
  });

  it('30 张卡按队列顺序聚合为 4 段，图例不随卡片数增长', () => {
    const items = Array.from({ length: 30 }, (_, index) => ({
      id: `card-${index + 1}`,
      title: `练习题 ${index + 1}`,
      estimatedMinutes: index + 1,
    }));
    const { option, container } = renderChart('donut', items);
    const series = option.series?.[0] as {
      data?: Array<{
        id?: string;
        name?: string;
        value?: number;
      }>;
    };

    expect(series?.data?.map(item => item.id)).toEqual([
      'group-01-08',
      'group-09-16',
      'group-17-23',
      'group-24-30',
    ]);
    expect(series?.data?.map(item => item.value)).toEqual([36, 100, 140, 189]);
    expect(container.querySelectorAll('[data-duration-share-item]')).toHaveLength(4);
    expect(container.textContent).toContain('01-08 张');
    expect(container.textContent).toContain('24-30 张');
    expect(
      container
        .querySelector<HTMLElement>('[data-duration-share-legend]')
        ?.style.getPropertyValue('--review-queue-duration-columns')
    ).toBe('4');
  });

  it('范围、分钟和占比形成一个完整的图例单元', () => {
    const { container } = renderChart('donut');
    const entries = container.querySelectorAll<HTMLElement>(
      '[data-duration-share-item]'
    );

    expect(entries).toHaveLength(3);
    for (const entry of entries) {
      const content = entry.querySelector('[data-duration-share-content]');
      expect(content).toBeTruthy();
      expect(content?.querySelector('[data-duration-share-label]')?.parentElement).toBe(
        content
      );
      const values = entry.querySelector<HTMLElement>(
        '[data-duration-share-values]'
      );
      expect(values?.parentElement).toBe(content);
      expect(values?.querySelector('[data-duration-share-minutes]')).toBeTruthy();
      expect(values?.querySelector('[data-duration-share-percent]')).toBeTruthy();
    }
    expect(summaryStyles).toMatch(
      /\[data-duration-share-item\]\s*{[^}]*border-radius:\s*8px;[^}]*background:/s
    );
  });

  it('分钟与占比分别对齐到色点和范围文字末尾', () => {
    expect(summaryStyles).toMatch(
      /\[data-duration-share-content\]\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*max-content\)\s+minmax\(0,\s*max-content\);[^}]*width:\s*fit-content;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-duration-share-label\]\s*{[^}]*grid-column:\s*1\s*\/\s*-1;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-duration-share-label-text\]\s*{[^}]*margin-left:\s*auto;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-duration-share-values\]\s*{[^}]*display:\s*contents;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-duration-share-minutes\]\s*{[^}]*grid-column:\s*1;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-duration-share-percent\]\s*{[^}]*grid-column:\s*2;[^}]*justify-self:\s*end;/s
    );
  });

  it('并列复习操作与占比图例之间保留明确安全间距', () => {
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-experiment\]\s*{[^}]*column-gap:\s*clamp\(32px,\s*2vw,\s*40px\);/s
    );
  });

  it('阶梯面积图按复习顺序累计分钟数而非暗示成绩趋势', () => {
    const { option } = renderChart('cumulative');
    const series = option.series?.[0] as {
      type?: string;
      step?: string;
      data?: Array<number | { value?: number }>;
    };

    expect(series?.type).toBe('line');
    expect(series?.step).toBe('end');
    expect(series?.data?.map(point =>
      typeof point === 'number' ? point : point.value
    )).toEqual([5, 9, 13]);
    expect(option.xAxis?.data).toEqual(['01', '02', '03']);
  });

  it('空列表使用稳定的空态，不伪造时间分配', () => {
    const { chart, container } = renderChart('treemap', []);

    expect(chart).toBeNull();
    expect(container.querySelector('[data-duration-chart-empty]')).toBeTruthy();
  });

  it('只替换实验摘要中的预计时长图，保留状态和操作区布局', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <ReviewQueueDurationSummary
          aheadCount={0}
          completedCount={0}
          durationVariant="donut"
          laterCount={1}
          nowItems={[
            { id: 'card-1', title: '缓存与数据库一致性', estimatedMinutes: 5 },
            { id: 'card-2', title: '重试机制如何避免重复执行', estimatedMinutes: 4 },
          ] as never}
          workloadLabel="本轮将复习 2 张 · 预计 9 分钟"
        >
          <div data-prototype-actions>开始复习</div>
        </ReviewQueueDurationSummary>
      )
    );

    expect(container.querySelector('[data-review-queue-summary]')).toBeTruthy();
    expect(container.querySelector('[data-review-queue-status]')).toBeTruthy();
    expect(container.querySelector('[data-duration-chart-variant="donut"]')).toBeTruthy();
    expect(container.querySelector('[data-prototype-actions]')).toBeTruthy();
    expect(
      container.querySelector(
        '[data-review-queue-summary-actions] > [data-prototype-actions]'
      )
    ).toBeTruthy();
    const summary = container.querySelector<HTMLElement>(
      '[data-review-queue-summary]'
    );
    const metrics = container.querySelector<HTMLElement>(
      '[data-review-queue-summary-metrics]'
    );
    expect(summary?.dataset.reviewQueueSummaryExperiment).toBe('true');
    expect(summary?.className).not.toMatch(/\b(?:md|lg):grid-cols-/);
    expect(metrics?.className).not.toMatch(/\b(?:md|lg):grid-cols-/);
    expect(
      container.querySelector('[data-review-queue-status]')?.parentElement
    ).toBe(metrics);
    expect(
      container.querySelector('[data-review-queue-duration]')?.parentElement
    ).toBe(metrics);
    const statusRing = container.querySelector<HTMLElement>(
      '[data-review-queue-compact-donut="status"]'
    );
    const durationRing = container.querySelector<HTMLElement>(
      '[data-review-queue-compact-donut="duration"]'
    );
    expect(statusRing?.style.width).toBe('84px');
    expect(statusRing?.style.height).toBe('84px');
    expect(durationRing?.style.width).toBe(statusRing?.style.width);
    expect(durationRing?.style.height).toBe(statusRing?.style.height);
    expect(
      container.querySelector<HTMLElement>('[data-review-queue-status-chart]')
        ?.parentElement?.style.gridTemplateColumns
    ).toBe('84px minmax(0, 1fr)');
    expect(
      container.querySelector<HTMLElement>('[data-review-queue-status-chart]')
        ?.nextElementSibling?.getAttribute('style')
    ).toContain('repeat(2, minmax(0, 1fr))');
    expect(
      container.querySelector<HTMLElement>('[data-review-queue-status-chart]')
        ?.parentElement?.className
    ).not.toContain('justify-center');
    const durationLayout = container.querySelector<HTMLElement>(
      '[data-duration-chart-variant="donut"]'
    );
    expect(durationLayout?.style.display).toBe('grid');
    expect(durationLayout?.style.width).toBe('100%');
    expect(durationLayout?.style.maxWidth).toBe('none');
    expect(durationLayout?.style.marginTop).toBe('4px');
    expect(
      container.querySelector('[data-duration-share-legend]')
    ).toBeTruthy();
  });
});
