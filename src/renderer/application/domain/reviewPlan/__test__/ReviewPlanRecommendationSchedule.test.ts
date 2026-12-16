import { describe, expect, it } from 'vitest';
import {
  calculateReviewPlanRecommendationSchedule,
  recommendReviewPlanDurationDays,
} from '../ReviewPlanRecommendationSchedule';

const START_AT = Date.parse('2026-08-18T09:00:00+08:00');

describe('ReviewPlanRecommendationSchedule', () => {
  it.each([
    [1, 3],
    [15, 3],
    [16, 7],
    [40, 7],
    [41, 10],
    [80, 10],
    [81, 14],
    [120, 14],
    [121, 21],
  ])('按卡片数量推荐周期：%s 张为 %s 天', (cardCount, expectedDays) => {
    expect(recommendReviewPlanDurationDays(cardCount)).toBe(expectedDays);
  });

  it('按 5:4:1 分配阶段窗口，并保证短计划每阶段至少一天', () => {
    expect(
      calculateReviewPlanRecommendationSchedule({
        startAt: START_AT,
        durationDays: 7,
        cardIds: [],
      }).stageWindows.map(window => [window.template, window.dayCount])
    ).toEqual([
      ['baseline', 4],
      ['stabilize', 2],
      ['transfer', 1],
    ]);

    expect(
      calculateReviewPlanRecommendationSchedule({
        startAt: START_AT,
        durationDays: 10,
        cardIds: [],
      }).stageWindows.map(window => window.dayCount)
    ).toEqual([5, 4, 1]);

    expect(
      calculateReviewPlanRecommendationSchedule({
        startAt: START_AT,
        durationDays: 3,
        cardIds: [],
      }).stageWindows.map(window => window.dayCount)
    ).toEqual([1, 1, 1]);
  });

  it('为 7 天 30 张卡生成基线建议日程和每日估算投入', () => {
    const schedule = calculateReviewPlanRecommendationSchedule({
      startAt: START_AT,
      durationDays: 7,
      cardIds: Array.from({ length: 30 }, (_, index) => `card-${index + 1}`),
    });

    expect(schedule.stageWindows[0]).toMatchObject({
      template: 'baseline',
      dayCount: 4,
      cardCount: 30,
      dailyCardCounts: [8, 8, 7, 7],
      dailyMinutes: [32, 32, 28, 28],
    });
    expect(schedule.dailyMinutes).toBe(32);
    expect(schedule.stageWindows.flatMap(window => window.cardIds)).toEqual(
      Array.from({ length: 30 }, (_, index) => `card-${index + 1}`)
    );
  });

  it('相同输入产生稳定的本地自然日和卡片顺序', () => {
    const input = {
      startAt: START_AT,
      durationDays: 7,
      cardIds: ['card-1', 'card-2', 'card-3', 'card-4'],
    };

    expect(calculateReviewPlanRecommendationSchedule(input)).toEqual(
      calculateReviewPlanRecommendationSchedule(input)
    );
  });
});
