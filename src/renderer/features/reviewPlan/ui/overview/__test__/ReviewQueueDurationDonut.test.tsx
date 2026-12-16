// 中文：正式预计时长环图按队列顺序聚合并保持可读图例。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewQueueItemDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { ReviewQueueDurationDonut } from '../ReviewQueueDurationDonut';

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
      data-testid="duration-donut-chart"
    />
  ),
}));

const createItems = (count: number): ReviewQueueItemDisplayModel[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `queue-${index + 1}`,
    cardId: `card-${index + 1}`,
    title: `练习题 ${index + 1}`,
    reasonLabels: [],
    estimatedMinutes: index + 1,
    scheduleLabel: '今天',
    availability: 'ready',
    status: 'pending',
    stageLabel: '重点强化',
    memoryLabel: '巩固中',
    arrangementExplanation: '当前可以复习。',
  }));

const summaryStyles = readFileSync(
  'src/renderer/features/reviewPlan/ui/overview/reviewQueueSummary.css',
  'utf8'
);

afterEach(() => {
  vi.clearAllMocks();
});

describe('ReviewQueueDurationDonut', () => {
  it('将长队列按原始顺序聚合为最多四段，并保持总分钟准确', () => {
    const items = createItems(30);
    const { container } = render(<ReviewQueueDurationDonut items={items} />);
    const chart = container.querySelector<HTMLElement>(
      '[data-testid="duration-donut-chart"]'
    );
    const option = JSON.parse(chart?.dataset.chartOption ?? '{}') as {
      series?: Array<{
        type?: string;
        data?: Array<{ id?: string; name?: string; value?: number }>;
      }>;
    };
    const series = option.series?.[0];

    expect(series?.type).toBe('pie');
    expect(series?.data?.map(item => item.id)).toEqual([
      'group-01-08',
      'group-09-16',
      'group-17-23',
      'group-24-30',
    ]);
    expect(series?.data?.map(item => item.value)).toEqual([36, 100, 140, 189]);
    expect(
      container.querySelectorAll('[data-duration-share-item]')
    ).toHaveLength(4);
    expect(
      container.querySelector('[data-review-queue-donut-value]')?.textContent
    ).toBe('465');
    expect(
      container.querySelector('[data-review-queue-donut-unit]')?.textContent
    ).toBe('分钟');
  });

  it('逐卡展示少量队列，并为零时长呈现空态而不生成无效扇区', () => {
    const { container, rerender } = render(
      <ReviewQueueDurationDonut items={createItems(3)} />
    );
    const chart = container.querySelector<HTMLElement>(
      '[data-testid="duration-donut-chart"]'
    );
    const option = JSON.parse(chart?.dataset.chartOption ?? '{}') as {
      series?: Array<{ data?: Array<{ id?: string; value?: number }> }>;
    };

    expect(option.series?.[0]?.data?.map(item => item.id)).toEqual([
      'queue-1',
      'queue-2',
      'queue-3',
    ]);

    rerender(
      <ReviewQueueDurationDonut
        items={createItems(1).map(item => ({ ...item, estimatedMinutes: 0 }))}
      />
    );

    expect(container.querySelector('[data-duration-chart-empty]')).toBeTruthy();
    expect(container.querySelector('[data-testid="duration-donut-chart"]')).toBeNull();
  });

  it('将题目范围、分钟和占比收在同一微型视觉单元中', () => {
    const { container } = render(<ReviewQueueDurationDonut items={createItems(3)} />);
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
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-item\]\s*{[^}]*border-radius:\s*8px;[^}]*background:/s
    );
  });

  it('让分钟数左对齐色点，百分比右对齐范围标签末尾', () => {
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-content\]\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*max-content\)\s+minmax\(0,\s*max-content\);[^}]*width:\s*fit-content;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-label\]\s*{[^}]*grid-column:\s*1\s*\/\s*-1;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-label-text\]\s*{[^}]*margin-left:\s*auto;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-values\]\s*{[^}]*display:\s*contents;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-minutes\]\s*{[^}]*grid-column:\s*1;/s
    );
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*\[data-duration-share-percent\]\s*{[^}]*grid-column:\s*2;[^}]*justify-self:\s*end;/s
    );
  });

  it('为并列操作区和时长图例保留清晰的横向安全间距', () => {
    expect(summaryStyles).toMatch(
      /\[data-review-queue-summary-layout="production"\]\s*{[^}]*column-gap:\s*clamp\(32px,\s*2vw,\s*40px\);/s
    );
  });
});
