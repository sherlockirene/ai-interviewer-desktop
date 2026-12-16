// 未来负载展示只格式化领域事实，不重算或补造排期。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import { mapReviewPlanFutureLoadToDisplay } from '../reviewPlanFutureLoadMapper';

describe('mapReviewPlanFutureLoadToDisplay', () => {
  it('分别展示确定到期、预测引入、预测依据和锁定阶段', () => {
    const result = mapReviewPlanFutureLoadToDisplay({
      forecast: {
        days: [
          {
            startsAt: new Date(2026, 6, 24).getTime(),
            confirmedCardIds: ['card-1'],
            predictedIntroductionCardIds: ['card-2'],
            estimatedMinutes: 8,
            isOverBudget: false,
            overBudgetMinutes: 0,
          },
        ],
        currentStageId: 'stage-1',
        activeStagePendingCardIds: ['card-2'],
        lockedStages: [
          {
            stageId: 'stage-2',
            stageTitle: '稳定提升',
            cardIds: ['card-3', 'card-4'],
          },
        ],
        dailyBudgetMinutes: 20,
      },
      cardTitles: { 'card-1': '缓存一致性', 'card-2': '失败恢复' },
      now: new Date(2026, 6, 23, 12).getTime(),
    });

    expect(result).toMatchObject({
      status: 'ready',
      nextReviewLabel: '预计明天',
      forecastBasis: [
        { id: 'daily-budget', value: '20 分钟' },
        { id: 'confirmed-due', value: '1 卡次' },
        { id: 'active-stage', value: '1 张' },
      ],
      lockedStage: {
        stageLabel: '后续锁定阶段 · 稳定提升',
        cardCountLabel: '2 张卡',
      },
      days: [
        {
          label: '明天',
          scheduledCount: 1,
          newCount: 1,
          confirmedDueCount: 1,
          predictedIntroductionCount: 1,
          estimatedMinutes: 8,
          cardTitles: ['缓存一致性', '失败恢复'],
        },
      ],
    });
  });

  it('没有确定到期任务时明确说明等待真实 FSRS 时间', () => {
    const result = mapReviewPlanFutureLoadToDisplay({
      forecast: {
        days: [],
        activeStagePendingCardIds: [],
        lockedStages: [],
        dailyBudgetMinutes: 15,
      },
      now: new Date(2026, 6, 23, 12).getTime(),
    });

    expect(result.nextReviewLabel).toBe('暂无已确定的未来到期任务');
  });

  it('把确定任务超载事实传给展示层而不删减卡片', () => {
    const result = mapReviewPlanFutureLoadToDisplay({
      forecast: {
        days: [
          {
            startsAt: new Date(2026, 6, 24).getTime(),
            confirmedCardIds: ['card-1', 'card-2', 'card-3'],
            predictedIntroductionCardIds: [],
            estimatedMinutes: 12,
            isOverBudget: true,
            overBudgetMinutes: 4,
          },
        ],
        activeStagePendingCardIds: [],
        lockedStages: [],
        dailyBudgetMinutes: 8,
      },
      now: new Date(2026, 6, 23, 12).getTime(),
    });

    expect(result.days[0]).toMatchObject({
      scheduledCount: 3,
      estimatedMinutes: 12,
      isOverBudget: true,
      overBudgetLabel: '超出预算 4 分钟',
    });
  });
});
