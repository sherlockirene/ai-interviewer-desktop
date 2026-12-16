import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import { mapNextAction } from '../reviewPlanActionMapper';
import { formatScheduleLabel } from '../reviewPlanQueueMapper';

describe('reviewPlanOverviewMapper module boundaries', () => {
  it('行动映射器独立保留模拟考试入口和卡片数量', () => {
    expect(
      mapNextAction({
        planStatus: 'active',
        readyQueue: [],
        laterQueue: [],
        now: 0,
        trainingAction: 'exam',
        examCardCount: 5,
      })
    ).toMatchObject({
      title: '开始模拟考试',
      action: 'exam',
      remainingCount: 5,
    });
  });

  it('队列映射器保留 FSRS 后续排期的可读时间', () => {
    expect(
      formatScheduleLabel(
        ['scheduled'],
        Date.parse('2026-08-20T09:30:00+08:00'),
        Date.parse('2026-08-19T09:00:00+08:00'),
        'later'
      )
    ).toContain('建议复习时间');
  });
});
