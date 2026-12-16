// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, expectTypeOf, it } from 'vitest';
import type { ReviewQueueItemDisplayModel } from '../../../model/reviewPlanDisplayModels';
import type {
  ReviewQueueGroupDisplayModel,
  ReviewQueueGroupsProps,
} from '../ReviewQueueGroups';
import { ReviewQueueGroups } from '../ReviewQueueGroups';

const groupsPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/overview/ReviewQueueGroups.tsx'
);

const group: ReviewQueueGroupDisplayModel = {
  id: 'now',
  title: '现在复习',
  description: '已到期或当前阶段可以立即练习。',
  items: [],
};

const queueItem = (index: number): ReviewQueueItemDisplayModel => ({
  id: `queue-${index}`,
  cardId: `card-${index}`,
  title: `复习题目 ${index}`,
  reasonLabels: ['正式到期'],
  estimatedMinutes: 4,
  scheduleLabel: '现在可复习',
  availability: 'ready',
  status: 'pending',
  stageLabel: '第 1 阶段',
  memoryLabel: '学习中',
  arrangementExplanation: '这张卡现在可以复习。',
});

const roots: ReturnType<typeof createRoot>[] = [];

const renderQueueGroups = (itemCount: number) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReviewQueueGroups
        groups={[
          {
            ...group,
            items: Array.from({ length: itemCount }, (_, index) =>
              queueItem(index + 1)
            ),
          },
        ]}
        labels={{
          completed: '练习记录',
          completedAt: value => `完成于${value}`,
          currentMemory: value => `当前记忆：${value}`,
          estimatedDuration: minutes => `预计作答 ${minutes} 分钟`,
          selfRating: value => `本次自评：${value}`,
        }}
        onOpenCard={() => undefined}
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewQueueGroups', () => {
  it('把队列分组展示抽成独立组件文件', () => {
    expect(existsSync(groupsPath)).toBe(true);
    const source = readFileSync(groupsPath, 'utf8');
    expect(source).toContain('ReviewQueueGroups');
    expect(source).toContain('ReviewQueueCard');
    expect(source).not.toContain('ReviewQueuePanel');
  });

  it('保持分组模型与卡片打开回调的公共契约', () => {
    const props: ReviewQueueGroupsProps = {
      groups: [group],
      labels: {
        completed: '已完成',
        completedAt: value => `完成于${value}`,
        currentMemory: value => `当前记忆：${value}`,
        estimatedDuration: minutes => `预计作答 ${minutes} 分钟`,
        selfRating: value => `本次自评：${value}`,
      },
      onOpenCard: () => undefined,
    };

    expectTypeOf(props.groups).toMatchTypeOf<ReviewQueueGroupDisplayModel[]>();
    expectTypeOf(props.onOpenCard).toMatchTypeOf<(cardId: string) => void>();
  });

  it('不同分组沿用统一卡片列宽，避免单张后续卡横向拉满', () => {
    const single = renderQueueGroups(1);
    const singleGrid = single.querySelector(
      '[data-formal-queue-group="now"] .grid'
    );
    const groupMeta = single.querySelector(
      '[data-formal-queue-group="now"] > div > span'
    );
    expect(singleGrid?.className).toContain('sm:grid-cols-2');
    expect(singleGrid?.className).toContain('lg:grid-cols-3');
    expect(singleGrid?.className).toContain('gap-y-3');
    expect(groupMeta?.className).toContain('var(--ui-font-size-9px)');
    expect(single.querySelectorAll('[data-open-review-card]')).toHaveLength(1);

    const three = renderQueueGroups(3);
    const threeGrid = three.querySelector(
      '[data-formal-queue-group="now"] .grid'
    );
    expect(threeGrid?.className).toContain('lg:grid-cols-3');
    expect(three.querySelectorAll('[data-open-review-card]')).toHaveLength(3);
  });

  it('分组间依靠标题与留白区分，不额外叠加横向分割线', () => {
    const container = renderQueueGroups(1);
    const section = container.querySelector<HTMLElement>(
      '[data-formal-queue-group="now"]'
    );

    expect(section?.className).not.toContain('border-t');
  });
});
