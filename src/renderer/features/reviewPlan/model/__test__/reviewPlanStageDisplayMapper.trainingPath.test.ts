// 实际总览必须展示产品三关、真实解锁指标和建议日期窗口。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import type { ReviewPlanProgressAggregation } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type {
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { mapReviewPlanStagesToDisplay } from '../reviewPlanStageDisplayMapper';
import { buildTrainingPathCriteria } from '../reviewPlanTrainingPathStageMapper';

describe('mapReviewPlanStagesToDisplay 训练路径', () => {
  it('重点强化使用三项产品门槛并展示计划窗口与实际状态', () => {
    const bundle = {
      plan: { id: 'plan-1', status: 'active', createdAt: 1, updatedAt: 1 },
      version: {
        id: 'version-1', planId: 'plan-1', durationDays: 7,
        dailyMinutes: 20, createdAt: Date.parse('2026-08-13T09:00:00+08:00'),
      },
      stages: ['baseline', 'stabilize', 'transfer'].map((template, index) => ({
        id: `stage-${index + 1}`,
        planVersionId: 'version-1', order: index + 1, title: `旧阶段${index + 1}`,
        objective: '旧目标', focusAreas: [], successCriteria: [], kind: 'main',
        policy: { template, scope: 'all_cards' },
      })),
      cards: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'].map((cardId, index) => ({
        cardId, stageId: 'stage-1', priority: index === 0 ? 'high' : 'medium',
      })),
    } as unknown as ReviewPlanVersionBundle;
    const stageProgress = bundle.stages.map((stage, index) => ({
      stage, practicedCount: 5, cardCount: 5, satisfiedRuleCount: 0,
      totalRuleCount: 0, criteriaLabels: [], ruleEvaluations: [], policyEvaluations: [],
      progressPercent: 0, status: index === 1 ? 'active' : index === 0 ? 'completed' : 'pending',
    })) as ReviewPlanProgressAggregation['stageProgress'];
    const trainingPath = {
      stage: 'focus', activeStageId: 'stage-2', baselineComplete: true,
      baselineCompletedCardCount: 5, cardCount: 5,
      focusCardIds: ['card-5'],
      focusGates: {
        againClear: true, againRemainingCount: 0,
        highPriorityPassed: false, highPriorityPassedCount: 0,
        highPriorityCardCount: 1, overallPassRate: 0.6,
        passedCardCount: 3, cardCount: 5, minimumOverallPassRate: 0.8,
        focusRoundComplete: false,
        allSatisfied: false,
      },
      latestExamResult: {
        id: 'exam-1',
        attemptedCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
        passedCardIds: ['card-2', 'card-3', 'card-4'],
        failedCardIds: ['card-1', 'card-5'],
        passRate: 0.6,
        minimumPassRate: 0.8,
        passed: false,
        completedAt: 100,
      },
    } as unknown as ReviewPlanTrainingPath;

    const stages = mapReviewPlanStagesToDisplay({
      bundle, stageProgress, trainingPath,
      now: Date.parse('2026-08-16T09:00:00+08:00'),
    });

    expect(stages.map(stage => stage.title)).toEqual([
      '基线摸底', '重点强化', '模拟考试',
    ]);
    expect(stages[1]).toMatchObject({
      status: 'active',
      plannedWindowLabel: '8月17日—8月18日',
      timingStatusLabel: '尚未到建议窗口',
      progressLabel: '已达成 1 / 3 项通关条件',
      progressPercent: 33,
      completionPolicyLabel: '以下 3 项全部满足后解锁模拟考试',
      recommendationSummary: '重点强化：1 张卡 · 剩余 4 天建议每天 1 张（约 4 分钟）',
    });
    expect(stages[1]?.criteria?.map(item => [item.label, item.currentLabel, item.targetLabel])).toEqual([
      ['重来卡补强', '已补强 5 / 5 张 · 100% · 还剩 0 张', '全部补强'],
      ['高优先级卡通过（计划标记）', '已通过 0 / 1 张 · 0% · 还剩 1 张', '全部通过'],
      ['整体通过率', '已通过 3 / 5 张 · 当前 60% · 还差 1 张', '达到 80%'],
    ]);
    expect(stages[1]?.criteria?.[1]?.explanation).toContain(
      '计划标记'
    );
    expect(stages[1]?.criteria?.[0]?.explanation).toContain('最近两次');
    expect(stages[1]?.criteria?.[0]?.explanation).toContain('考试未通过卡');
    expect(stages[1]?.lastExamResultNotice).toEqual({
      status: 'failed',
      title: '上次模拟考试未通过',
      detail:
        '通过 3 / 5 张 · 60%；高优先级卡 0 / 1 张通过；还有 1 张失败卡待补强。',
      failedCards: [
        { cardId: 'card-5', title: '题目内容暂不可用' },
      ],
    });
  });

  it('重点强化没有计划标记高优先级卡时显示无需额外通过', () => {
    const path = {
      stage: 'focus',
      activeStageId: 'stage-2',
      baselineComplete: true,
      baselineCompletedCardCount: 3,
      cardCount: 3,
      focusCardIds: [],
      focusGates: {
        againClear: true,
        againRemainingCount: 0,
        highPriorityPassed: true,
        highPriorityPassedCount: 0,
        highPriorityCardCount: 0,
        overallPassRate: 1,
        passedCardCount: 3,
        cardCount: 3,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: false,
        allSatisfied: true,
      },
    } as unknown as ReviewPlanTrainingPath;

    const criterion = buildTrainingPathCriteria('stabilize', path).find(
      item => item.id === 'training-path:focus:high-priority'
    );

    expect(criterion).toMatchObject({
      currentLabel: '本计划未标记高优先级卡',
      targetLabel: '无需额外通过',
      progressPercent: 100,
      status: 'satisfied',
    });
  });

  it('重点强化的重来补强只按实际出现过重来的卡片统计', () => {
    const path = {
      stage: 'focus',
      activeStageId: 'stage-2',
      baselineComplete: true,
      baselineCompletedCardCount: 5,
      cardCount: 5,
      focusCardIds: ['card-2'],
      focusGates: {
        againClear: false,
        againRemainingCount: 1,
        againCardCount: 2,
        againClearedCardCount: 1,
        highPriorityPassed: true,
        highPriorityPassedCount: 0,
        highPriorityCardCount: 0,
        overallPassRate: 1,
        passedCardCount: 5,
        cardCount: 5,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: false,
        allSatisfied: false,
      },
    } as unknown as ReviewPlanTrainingPath;

    const criterion = buildTrainingPathCriteria('stabilize', path).find(
      item => item.id === 'training-path:focus:again-clear'
    );

    expect(criterion).toMatchObject({
      currentLabel: '已补强 1 / 2 张 · 50% · 还剩 1 张',
      targetLabel: '全部补强',
      progressPercent: 50,
      status: 'pending',
    });
  });

  it('未解锁阶段不继承当前指标进度，也不把条件比例平均成阶段进度', () => {
    const bundle = {
      plan: { id: 'plan-1', status: 'active', createdAt: 1, updatedAt: 1 },
      version: {
        id: 'version-1', planId: 'plan-1', durationDays: 7,
        dailyMinutes: 20, createdAt: Date.parse('2026-08-13T09:00:00+08:00'),
      },
      stages: ['baseline', 'stabilize', 'transfer'].map((template, index) => ({
        id: `stage-${index + 1}`,
        planVersionId: 'version-1', order: index + 1, title: `旧阶段${index + 1}`,
        objective: '旧目标', focusAreas: [], successCriteria: [], kind: 'main',
        policy: { template, scope: 'all_cards' },
      })),
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId, stageId: 'stage-1', priority: index === 0 ? 'high' : 'medium',
      })),
    } as unknown as ReviewPlanVersionBundle;
    const stageProgress = bundle.stages.map((stage, index) => ({
      stage, practicedCount: 3, cardCount: 3, satisfiedRuleCount: 0,
      totalRuleCount: 0, criteriaLabels: [], ruleEvaluations: [], policyEvaluations: [],
      progressPercent: 0, status: index === 1 ? 'active' : index === 0 ? 'completed' : 'pending',
    })) as ReviewPlanProgressAggregation['stageProgress'];
    const trainingPath = {
      stage: 'focus', activeStageId: 'stage-2', baselineComplete: true,
      baselineCompletedCardCount: 3, cardCount: 3,
      focusGates: {
        againClear: true, againRemainingCount: 0,
        highPriorityPassed: true, highPriorityPassedCount: 1,
        highPriorityCardCount: 1, overallPassRate: 0.6,
        passedCardCount: 2, cardCount: 3, minimumOverallPassRate: 0.8,
        focusRoundComplete: false, allSatisfied: false,
      },
    } as ReviewPlanTrainingPath;

    const stages = mapReviewPlanStagesToDisplay({
      bundle, stageProgress, trainingPath,
      now: Date.parse('2026-08-16T09:00:00+08:00'),
    });

    expect(stages[1]).toMatchObject({ status: 'active', progressPercent: 67 });
    expect(stages[2]).toMatchObject({
      status: 'pending',
      progressPercent: 0,
      progressLabel: '尚未解锁 · 0 / 2 项通关条件',
    });
    expect(stages[2]?.criteria?.[1]).toMatchObject({
      currentLabel: '尚未考试 · 0 / 1 张 · 0%',
      progressPercent: 0,
      status: 'pending',
    });
  });

  it('考试失败回退重点强化后，锁定的考试条件重新从尚未考试开始', () => {
    const failedExam: ReviewPlanExamResult = {
      id: 'exam-failed',
      attemptedCardIds: ['card-1', 'card-2'],
      passedCardIds: ['card-1'],
      failedCardIds: ['card-2'],
      passRate: 0.5,
      minimumPassRate: 0.8,
      passed: false,
      completedAt: 100,
    };
    const path = {
      stage: 'focus',
      activeStageId: 'stage-2',
      baselineComplete: true,
      baselineCompletedCardCount: 2,
      cardCount: 2,
      focusCardIds: ['card-2'],
      focusGates: {
        againClear: false,
        againRemainingCount: 1,
        againCardCount: 1,
        againClearedCardCount: 0,
        highPriorityPassed: true,
        highPriorityPassedCount: 0,
        highPriorityCardCount: 0,
        overallPassRate: 0.5,
        passedCardCount: 1,
        cardCount: 2,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: false,
        allSatisfied: false,
      },
      latestExamResult: failedExam,
    } as unknown as ReviewPlanTrainingPath;

    const criteria = buildTrainingPathCriteria('transfer', path, []);

    expect(criteria[0]).toMatchObject({
      currentLabel: '尚未考试 · 0 / 2 张 · 0%',
      targetLabel: '达到 80%',
      progressPercent: 0,
      status: 'pending',
    });
    expect(criteria[1]).toMatchObject({
      currentLabel: '本计划未标记高优先级卡',
      targetLabel: '无需额外通过',
      progressPercent: 100,
      status: 'satisfied',
    });
  });

  it('模拟考试也明确高优先级是计划标记而非困难自评', () => {
    const bundle = {
      plan: { id: 'plan-1', status: 'active', createdAt: 1, updatedAt: 1 },
      version: {
        id: 'version-1',
        planId: 'plan-1',
        durationDays: 7,
        dailyMinutes: 20,
        createdAt: Date.parse('2026-08-13T09:00:00+08:00'),
      },
      stages: ['baseline', 'stabilize', 'transfer'].map((template, index) => ({
        id: `stage-${index + 1}`,
        planVersionId: 'version-1',
        order: index + 1,
        title: `旧阶段${index + 1}`,
        objective: '旧目标',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
        policy: { template, scope: 'all_cards' },
      })),
      cards: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'].map(
        (cardId, index) => ({
          cardId,
          stageId: 'stage-1',
          priority: index === 0 ? 'high' : 'medium',
        })
      ),
    } as unknown as ReviewPlanVersionBundle;
    const examResult = {
      id: 'exam-1',
      attemptedCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
      passedCardIds: ['card-2', 'card-3', 'card-4'],
      failedCardIds: ['card-1', 'card-5'],
      passRate: 0.6,
      minimumPassRate: 0.8,
      passed: false,
      completedAt: 100,
    } as ReviewPlanExamResult;
    const trainingPath = {
      stage: 'exam',
      activeStageId: 'stage-3',
      baselineComplete: true,
      baselineCompletedCardCount: 5,
      cardCount: 5,
      focusGates: {
        againClear: true,
        againRemainingCount: 0,
        highPriorityPassed: true,
        highPriorityPassedCount: 1,
        highPriorityCardCount: 1,
        overallPassRate: 0.6,
        passedCardCount: 3,
        cardCount: 5,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: true,
        allSatisfied: true,
      },
      latestExamResult: examResult,
    } as ReviewPlanTrainingPath;
    const stageProgress = bundle.stages.map(stage => ({
      stage,
      practicedCount: 5,
      cardCount: 5,
      satisfiedRuleCount: 0,
      totalRuleCount: 0,
      criteriaLabels: [],
      ruleEvaluations: [],
      policyEvaluations: [],
      progressPercent: 0,
      status: 'active',
    })) as ReviewPlanProgressAggregation['stageProgress'];

    const stages = mapReviewPlanStagesToDisplay({
      bundle,
      stageProgress,
      trainingPath,
    });

    expect(stages[2]?.criteria?.[0]).toMatchObject({
      label: '考试通过率',
      currentLabel: '尚未考试 · 0 / 5 张 · 0%',
      targetLabel: '达到 80%',
      status: 'pending',
    });
    expect(stages[2]?.criteria?.[1]).toMatchObject({
      label: '高优先级卡通过（计划标记）',
      currentLabel: '尚未考试 · 0 / 1 张 · 0%',
      targetLabel: '全部通过',
      status: 'pending',
    });
    expect(stages[2]?.criteria?.[1]?.explanation).toContain(
      '不等同于自评“困难”'
    );
  });

  it('模拟考试尚未开始且计划没有标记高优先级卡时显示无需额外通过', () => {
    const trainingPath = {
      stage: 'exam',
      activeStageId: 'stage-3',
      baselineComplete: true,
      baselineCompletedCardCount: 3,
      cardCount: 3,
      focusGates: {
        againClear: true,
        againRemainingCount: 0,
        highPriorityPassed: false,
        highPriorityPassedCount: 0,
        highPriorityCardCount: 0,
        overallPassRate: 1,
        passedCardCount: 3,
        cardCount: 3,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: true,
        allSatisfied: true,
      },
    } as ReviewPlanTrainingPath;

    expect(
      buildTrainingPathCriteria('transfer', trainingPath, [])[1]
    ).toMatchObject({
      currentLabel: '本计划未标记高优先级卡',
      targetLabel: '无需额外通过',
      progressPercent: 100,
      status: 'satisfied',
    });
  });

  it('模拟考试未开始且无高优先级卡时阶段进度不把说明项算作已完成条件', () => {
    const bundle = {
      plan: { id: 'plan-1', status: 'active', createdAt: 1, updatedAt: 1 },
      version: {
        id: 'version-1',
        planId: 'plan-1',
        durationDays: 7,
        dailyMinutes: 20,
        createdAt: Date.parse('2026-08-13T09:00:00+08:00'),
      },
      stages: ['baseline', 'stabilize', 'transfer'].map((template, index) => ({
        id: `stage-${index + 1}`,
        planVersionId: 'version-1',
        order: index + 1,
        title: `旧阶段${index + 1}`,
        objective: '旧目标',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
        policy: { template, scope: 'all_cards' },
      })),
      cards: ['card-1', 'card-2', 'card-3'].map(cardId => ({
        cardId,
        stageId: 'stage-1',
        priority: 'medium',
      })),
    } as unknown as ReviewPlanVersionBundle;
    const stageProgress = bundle.stages.map((stage, index) => ({
      stage,
      practicedCount: 3,
      cardCount: 3,
      satisfiedRuleCount: 0,
      totalRuleCount: 0,
      criteriaLabels: [],
      ruleEvaluations: [],
      policyEvaluations: [],
      progressPercent: 0,
      status: index === 2 ? 'active' : index === 0 ? 'completed' : 'pending',
    })) as ReviewPlanProgressAggregation['stageProgress'];
    const trainingPath = {
      stage: 'exam',
      activeStageId: 'stage-3',
      baselineComplete: true,
      baselineCompletedCardCount: 3,
      cardCount: 3,
      focusCardIds: [],
      examCardIds: ['card-1', 'card-2', 'card-3'],
      focusGates: {
        againClear: true,
        againRemainingCount: 0,
        againCardCount: 0,
        againClearedCardCount: 0,
        highPriorityPassed: true,
        highPriorityPassedCount: 0,
        highPriorityCardCount: 0,
        overallPassRate: 1,
        passedCardCount: 3,
        cardCount: 3,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: true,
        allSatisfied: true,
      },
    } as unknown as ReviewPlanTrainingPath;

    const stages = mapReviewPlanStagesToDisplay({
      bundle,
      stageProgress,
      trainingPath,
      now: Date.parse('2026-08-19T09:00:00+08:00'),
    });

    expect(stages[2]).toMatchObject({
      status: 'active',
      progressPercent: 0,
      progressLabel: '已达成 0 / 1 项通关条件',
    });
  });
});
