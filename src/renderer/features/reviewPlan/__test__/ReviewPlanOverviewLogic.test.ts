import { describe, expect, it } from 'vitest';
import {
  buildInlineReviewQueueItems,
  selectStartableReviewQueueItems,
} from '../ReviewPlanOverviewLogic';

describe('ReviewPlanOverviewLogic', () => {
  it('有建议今日卡时不把可提前卡混入正式入口', () => {
    const items = [
      { cardId: 'today', recommendation: { kind: 'today' } },
      { cardId: 'ahead', recommendation: { kind: 'ahead' } },
    ];

    expect(selectStartableReviewQueueItems(items)).toEqual([items[0]]);
  });

  it('冻结队列中的重复卡保留队尾补强模式', () => {
    const queueItems = [
      { id: 'scheduled:card-1', cardId: 'card-1', practiceMode: 'scheduled' as const },
      { id: 'scheduled:card-2', cardId: 'card-2', practiceMode: 'scheduled' as const },
    ];

    expect(
      buildInlineReviewQueueItems({
        queueItems,
        queueCardIds: ['card-1', 'card-2', 'card-1'],
        currentIndex: 1,
        currentPracticeMode: 'scheduled',
      })
    ).toEqual([
      queueItems[0],
      queueItems[1],
      {
        id: 'inline:2:card-1',
        cardId: 'card-1',
        practiceMode: 'reinforcement',
      },
    ]);
  });

  it('独立强化会话把整轮卡片保持为强化模式', () => {
    const queueItems = [
      { id: 'scheduled:card-1', cardId: 'card-1', practiceMode: 'scheduled' as const },
      { id: 'scheduled:card-2', cardId: 'card-2', practiceMode: 'scheduled' as const },
    ];

    expect(
      buildInlineReviewQueueItems({
        queueItems,
        queueCardIds: ['card-1', 'card-2'],
        currentIndex: 0,
        currentPracticeMode: 'reinforcement',
        sessionPracticeMode: 'reinforcement',
      }).map(item => item.practiceMode)
    ).toEqual(['reinforcement', 'reinforcement']);
  });
});
