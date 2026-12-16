// 计划天数与每日时间只决定确定性排期，不依赖 AI 或 FSRS。
import { describe, expect, it } from 'vitest';
import { calculateReviewPlanPacing } from '../ReviewPlanPacingService';

const START_AT = Date.parse('2026-07-23T00:00:00+08:00');

describe('calculateReviewPlanPacing', () => {
  it.each([
    { durationDays: 7, expectedCounts: [5, 5, 4, 4, 4, 4, 4] },
    { durationDays: 15, expectedCounts: Array(15).fill(2) },
    { durationDays: 30, expectedCounts: Array(30).fill(1) },
  ])(
    '按 %s 天计划和每日 20 分钟预算均匀分配 30 张卡',
    ({ durationDays, expectedCounts }) => {
      const result = calculateReviewPlanPacing({
        startAt: START_AT,
        durationDays,
        dailyMinutes: 20,
        cardIds: Array.from({ length: 30 }, (_, index) => `card-${index + 1}`),
      });

      expect(result.days.map(day => day.cardIds.length)).toEqual(
        expectedCounts
      );
      expect(result.unscheduledCardIds).toEqual([]);
      expect(result.dailyCapacity).toBe(5);
    }
  );

  it('每日预算不足时按容量排期并明确保留未排期卡', () => {
    const result = calculateReviewPlanPacing({
      startAt: START_AT,
      durationDays: 7,
      dailyMinutes: 8,
      cardIds: Array.from({ length: 30 }, (_, index) => `card-${index + 1}`),
    });

    expect(result.days.map(day => day.cardIds.length)).toEqual(
      Array(7).fill(2)
    );
    expect(result.unscheduledCardIds).toHaveLength(16);
    expect(result.unscheduledCardIds[0]).toBe('card-15');
    expect(result.dailyCapacity).toBe(2);
  });

  it('排除已经进入 FSRS 或今日队列的卡后仍保持稳定顺序', () => {
    const result = calculateReviewPlanPacing({
      startAt: START_AT,
      durationDays: 2,
      dailyMinutes: 8,
      cardIds: ['card-1', 'card-2', 'card-3', 'card-4'],
      excludedCardIds: ['card-1'],
    });

    expect(result.days.map(day => day.cardIds)).toEqual([
      ['card-2', 'card-3'],
      ['card-4'],
    ]);
  });
});
