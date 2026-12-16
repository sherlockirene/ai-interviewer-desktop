// 卡片成长统计必须让练习次数、AI 覆盖和 FSRS 时间共享同一事实口径。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import { cardGrowthReadyFixture } from '../../ui/growth/__storybooks__/cardGrowthReadyFixture';
import {
  buildCardGrowthDisplayModel,
  formatCardNextReviewLabel,
} from '../cardGrowthMapper';
import 'renderer/__test__/useChineseTestLanguage';

describe('cardGrowthMapper', () => {
  it('当前练习已有 AI 复盘时同时计入累计练习和覆盖分母', () => {
    const current = {
      ...cardGrowthReadyFixture.practice.attemptHistory.items[0]!,
      id: 'attempt-current',
      isCurrent: true,
    };
    const historical = {
      ...cardGrowthReadyFixture.practice.attemptHistory.items[1]!,
      id: 'attempt-history',
      isCurrent: false,
    };

    const result = buildCardGrowthDisplayModel({
      practice: {
        ...cardGrowthReadyFixture.practice,
        attemptCount: 1,
        attemptHistory: {
          selectedAttemptId: current.id,
          items: [current, historical],
        },
      },
    });

    expect(result.summary.attemptCount).toBe(2);
    expect(result.summary.aiCoverageLabel).toBe('2 / 2 次');
  });

  it('使用真实 FSRS 到期时间生成卡片详情的下次复习文案', () => {
    const dueAt = Date.parse('2026-08-14T09:30:00+08:00');

    expect(formatCardNextReviewLabel(dueAt)).toBe('8月14日 09:30');
  });

  it('保留真实 FSRS 到期时间供成长日历标记下次复习', () => {
    const dueAt = Date.parse('2026-08-14T09:30:00+08:00');
    const result = buildCardGrowthDisplayModel({
      practice: cardGrowthReadyFixture.practice,
      nextReviewLabel: '8月14日 09:30',
      nextReviewAtTimestamp: dueAt,
    });

    expect(result.summary.nextReviewAtTimestamp).toBe(dueAt);
  });
});
