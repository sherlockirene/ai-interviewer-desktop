// 验证今日练习历史图例能说明结果语义与点序。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReviewTodayActivityDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { ReviewTodayActivityMatrix } from '../ReviewTodayActivityMatrix';

const roots: ReturnType<typeof createRoot>[] = [];

const activity: ReviewTodayActivityDisplayModel = {
  cardCount: 1,
  practiceCount: 4,
  progressedCriteriaCount: 1,
  records: [
    {
      id: 'today-card-1',
      cardId: 'card-1',
      title: '缓存一致性',
      resultTones: ['mastery', 'easy', 'hard', 'again'],
      practiceCount: 4,
    },
  ],
};

const renderMatrix = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<ReviewTodayActivityMatrix activity={activity} />));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewTodayActivityMatrix', () => {
  it('以双列紧凑条目呈现练习记录，不再用横线切割区域', () => {
    const container = renderMatrix();
    const section = container.querySelector<HTMLElement>('[data-today-activity]');
    const row = container.querySelector<HTMLElement>('[data-today-activity-row]');
    const list = container.querySelector<HTMLElement>('[data-today-activity-scroll]');
    const rowTitle = row?.querySelector<HTMLElement>(':scope > span:first-child');
    const rowCount = row?.querySelector<HTMLElement>(':scope > span:last-child');

    expect(section?.className).toContain('mt-5');
    expect(section?.className).not.toContain('border-t');
    expect(section?.className).not.toContain('bg-[var(--ui-surface-raised)]');
    expect(list?.className).toContain('md:grid-cols-2');
    expect(list?.className).toContain('xl:grid-cols-3');
    expect(list?.className).toContain('gap-x-3');
    expect(list?.className).not.toContain('divide-y');
    expect(row?.className.split(/\s+/)).toContain('gap-2');
    expect(row?.className.split(/\s+/)).toContain('py-2');
    expect(rowTitle?.className).toContain('var(--ui-font-size-10px)');
    expect(rowCount?.className).toContain('var(--ui-font-size-9px)');
    expect(row?.className).not.toContain('border');
    expect(row?.className).not.toContain('rounded');
    expect(row?.className).not.toContain('bg-[var(--ui-surface-base)]');
  });

  it('shows four states with distinct result marker shapes', () => {
    const container = renderMatrix();
    const legend = container.querySelector<HTMLElement>(
      '[data-today-activity-legend]'
    );

    expect(legend).not.toBeNull();
    expect(legend?.textContent ?? '').toContain('掌握');
    expect(legend?.textContent ?? '').toContain('轻松');
    expect(legend?.textContent ?? '').toContain('困难');
    expect(legend?.textContent ?? '').toContain('重来');
    expect(
      legend?.querySelectorAll('[data-today-activity-legend-item]')
    ).toHaveLength(4);
    expect(
      container.querySelector('[data-today-activity-sequence]')?.textContent
    ).toContain('按时间从左到右');

    const markerClasses = ['mastery', 'easy', 'hard', 'again'].map(tone => {
      const item = legend?.querySelector<HTMLElement>(
        `[data-today-activity-legend-item="${tone}"]`
      );
      return item
        ?.querySelector('[data-today-activity-legend-marker]')
        ?.className.trim();
    });
    expect(markerClasses.every(className => className !== undefined)).toBe(
      true
    );
    expect(new Set(markerClasses).size).toBe(4);
  });
});
