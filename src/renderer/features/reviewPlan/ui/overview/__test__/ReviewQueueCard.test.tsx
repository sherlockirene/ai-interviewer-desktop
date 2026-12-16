// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DailyQueueReasonCode } from 'shared/review-plan/types';
import type { ReviewQueueItemDisplayModel } from '../../../model/reviewPlanDisplayModels';
import {
  ReviewQueueCard,
  type ReviewQueueCardText,
} from '../ReviewQueueCard';

const roots: ReturnType<typeof createRoot>[] = [];

const text: ReviewQueueCardText = {
  completed: '练习记录',
  completedAt: value => `完成于${value}`,
  currentMemory: value => `当前记忆：${value}`,
  estimatedDuration: minutes => `预计作答 ${minutes} 分钟`,
  selfRating: value => `本次自评：${value}`,
};

const item: ReviewQueueItemDisplayModel = {
  id: 'queue-1',
  cardId: 'card-1',
  title: '缓存一致性',
  reasonCodes: ['due', 'stage_priority'],
  reasonLabels: ['正式到期', '阶段补强'],
  estimatedMinutes: 4,
  scheduleLabel: '现在可复习',
  availability: 'ready',
  status: 'pending',
  stageLabel: '第 1 阶段',
  memoryLabel: '学习中',
  arrangementExplanation: '正式到期与阶段任务合并为一张卡。',
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewQueueCard', () => {
  it('分类标签保留补强原因和优先级的独立辨识色', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<ReviewQueueCard index={0} item={{ ...item, reasonCodes: ['stage_priority', 'exam_failed', 'scheduled', 'due'], reasonLabels: ['阶段补强', '考试未通过', '后续排期', '建议现在复习'] }} labels={text} onOpenCard={vi.fn()} />));
    const classes = Array.from(container.querySelectorAll('[data-review-reason]'), tag => tag.className);
    expect(new Set(classes).size).toBe(4);
  });
  it('展示同一卡片的全部来源标签并保持只读详情入口', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onOpenCard = vi.fn();
    const root = createRoot(container);
    roots.push(root);

    act(() =>
      root.render(
        <ReviewQueueCard
          index={0}
          item={item}
          labels={text}
          onOpenCard={onOpenCard}
        />
      )
    );

    expect(container.querySelector('[data-review-reason="正式到期"]')).toBeTruthy();
    expect(container.querySelector('[data-review-reason="阶段补强"]')).toBeTruthy();
    expect(container.querySelector('[data-open-review-card="card-1"]')).toBeTruthy();
  });

  it('以独立弱卡呈现一题一张，并保留说明、阶段、时间和整卡点击', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onOpenCard = vi.fn();
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <ReviewQueueCard
          index={0}
          item={{ ...item, scheduleAt: Date.parse('2026-10-17T09:00:00.000Z') }}
          labels={text}
          onOpenCard={onOpenCard}
        />
      )
    );
    const card = container.querySelector<HTMLButtonElement>(
      '[data-open-review-card="card-1"]'
    );

    expect(card?.className).toContain('rounded-lg');
    expect(card?.className).not.toContain('hover:-translate-y-0.5');
    expect(card?.className).toContain('bg-[var(--ui-surface-raised)]');
    expect(card?.className).not.toContain('border-b');
    expect(
      container.querySelector('[data-review-queue-index]')?.className
    ).toContain('var(--ui-font-size-9px)');
    expect(
      container.querySelector('[data-review-reason]')?.className
    ).toContain('var(--ui-font-size-9px)');
    expect(card?.textContent).toContain('缓存一致性');
    expect(card?.textContent).toContain('正式到期');
    expect(card?.textContent).toContain('第 1 阶段');
    expect(card?.textContent).toContain('正式到期与阶段任务合并为一张卡。');
    act(() => card?.click());
    expect(onOpenCard).toHaveBeenCalledWith('card-1');
  });

  it('将来源与建议标签自然换行，避免窄卡片横向溢出', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <ReviewQueueCard
          index={0}
          item={{ ...item, recommendation: { kind: 'today', dayIndex: 0 } }}
          labels={text}
          onOpenCard={vi.fn()}
        />
      )
    );

    const tags = container.querySelector<HTMLElement>('[data-review-queue-tags]');
    expect(tags?.className).toContain('flex-wrap');
    expect(tags?.querySelectorAll('[data-review-reason], [data-review-recommendation]')).toHaveLength(3);
  });

  it.each([
    ['正式到期', 'due', 'border-[var(--ui-status-info-border)]', 'text-[var(--ui-status-info)]'],
    ['建议现在复习', 'due', 'border-[var(--ui-status-info-border)]', 'text-[var(--ui-status-info)]'],
    ['超过建议时间', 'overdue', 'border-[var(--ui-status-error-border)]', 'text-[var(--ui-status-error)]'],
    ['稍后可复习', 'near_due', 'border-[var(--ui-series-3-border)]', 'text-[var(--chart-3)]'],
    ['后续排期', 'scheduled', 'border-[var(--ui-series-3-border)]', 'text-[var(--chart-3)]'],
    ['考试未通过', 'exam_failed', 'border-[var(--ui-status-error-border)]', 'text-[var(--ui-status-error)]'],
    ['阶段补强', 'stage_priority', 'border-[var(--ui-status-warning-border)]', 'text-[var(--ui-status-warning)]'],
    ['首次复习', 'new_card', 'border-[var(--ui-status-success-border)]', 'text-[var(--ui-status-success)]'],
  ])('为来源标签“%s”使用稳定语义色', (label, reasonCode, border, textColor) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() =>
      root.render(
        <ReviewQueueCard
          index={0}
          item={{
            ...item,
            reasonCodes: [reasonCode as DailyQueueReasonCode],
            reasonLabels: [label],
          }}
          labels={text}
          onOpenCard={vi.fn()}
        />
      )
    );

    const reason = container.querySelector<HTMLElement>(
      `[data-review-reason="${label}"]`
    );
    expect(reason?.className).toContain(border);
    expect(reason?.className).toContain(textColor);
  });

  it.each([
    ['today', 'border-[var(--ui-status-success-border)]', '建议今日完成'],
    ['ahead', 'border-[var(--ui-status-info-border)]', '可提前复习'],
  ] as const)('为“%s”建议标签展示正确文案和语义色', (kind, border, label) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() =>
      root.render(
        <ReviewQueueCard
          index={0}
          item={{
            ...item,
            recommendation: { kind, dayIndex: 1 },
          }}
          labels={text}
          onOpenCard={vi.fn()}
        />
      )
    );

    const recommendation = container.querySelector<HTMLElement>(
      `[data-review-recommendation="${kind}"]`
    );
    expect(recommendation?.textContent).toContain(label);
    expect(recommendation?.className).toContain(border);
  });
});
