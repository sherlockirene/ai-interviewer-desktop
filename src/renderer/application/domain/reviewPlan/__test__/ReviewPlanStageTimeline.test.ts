// 阶段日期只用于预期管理，不能成为状态机推进的前置条件。
import { describe, expect, it } from 'vitest';
import { calculateReviewPlanStageTimeline } from '../ReviewPlanStageTimeline';

describe('calculateReviewPlanStageTimeline', () => {
  it('按确认周期的 5:4:1 分配三关建议窗口', () => {
    const timeline = calculateReviewPlanStageTimeline({
      createdAt: Date.parse('2026-08-13T09:00:00+08:00'),
      durationDays: 7,
      dailyMinutes: 20,
      cardCount: 10,
    });

    expect(timeline.map(item => [item.template, item.startDay, item.endDay])).toEqual([
      ['baseline', 1, 4],
      ['stabilize', 5, 6],
      ['transfer', 7, 7],
    ]);
  });

  it('一天计划允许三个建议窗口重叠且不删除任何关卡', () => {
    const timeline = calculateReviewPlanStageTimeline({
      createdAt: 1,
      durationDays: 1,
      dailyMinutes: 30,
      cardCount: 5,
    });

    expect(timeline.map(item => [item.startDay, item.endDay])).toEqual([
      [1, 1],
      [1, 1],
      [1, 1],
    ]);
  });

  it('阶段窗口按确认周期的 5:4:1 分配，不再由每日分钟反推基线天数', () => {
    const timeline = calculateReviewPlanStageTimeline({
      createdAt: Date.parse('2026-08-18T09:00:00+08:00'),
      durationDays: 7,
      dailyMinutes: 20,
      cardCount: 30,
    });

    expect(timeline.map(item => item.endDay - item.startDay + 1)).toEqual([
      4, 2, 1,
    ]);
  });
});
