// 阶段展示必须直接反映真实规则、卡片归属和阶段锁定关系。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { aggregateReviewPlanProgress } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import { mapReviewPlanStagesToDisplay } from '../reviewPlanStageDisplayMapper';

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'plan-1',
    status: 'active',
    currentVersionId: 'version-1',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  version: {
    id: 'version-1',
    planId: 'plan-1',
    versionNumber: 1,
    title: '表达训练',
    goal: '稳定输出',
    rationale: '来自整轮复盘',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [],
    createdBy: 'ai',
    createdAt: 1,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '补齐结构',
      objective: '先做到完整回答',
      focusAreas: ['完整度', '清晰度'],
      successCriteria: [
        { type: 'card_coverage', rate: 1 },
        { type: 'rating_streak', rating: 'good', count: 2 },
      ],
      kind: 'main',
    },
    {
      id: 'stage-2',
      planVersionId: 'version-1',
      order: 2,
      title: '稳定提升',
      objective: '提高回答质量',
      focusAreas: ['说服力'],
      successCriteria: [
        { type: 'minimum_attempts', count: 2 },
        { type: 'ai_score_threshold', score: 80, minimumCoverage: 0.8 },
      ],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-1',
      priority: 'high',
      reason: '回答结构缺少失败补偿',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-2',
      cardId: 'card-2',
      priority: 'medium',
      reason: '需要稳定技术取舍表达',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
};

describe('mapReviewPlanStagesToDisplay', () => {
  it('展示当前值、目标值、全部条件合取规则和唯一阶段卡片归属', () => {
    const progress = aggregateReviewPlanProgress({ bundle, now: 100 });
    const result = mapReviewPlanStagesToDisplay({
      bundle,
      stageProgress: progress.stageProgress,
      cardTitles: { 'card-1': '缓存一致性', 'card-2': '架构取舍' },
    });

    expect(result[0]).toMatchObject({
      status: 'active',
      focusLabels: ['完整度', '清晰度'],
      entryConditionLabel: '计划激活后进入',
      completionPolicyLabel: '以下 2 项需全部满足',
      detailStatus: 'ready',
      criteria: [
        {
          label: '卡片覆盖',
          currentLabel: '0%',
          targetLabel: '100%',
          kind: 'exposure',
          status: 'pending',
        },
        {
          label: '连续掌握',
          currentLabel: '0 次',
          targetLabel: '2 次',
          kind: 'mastery',
          status: 'pending',
        },
      ],
      cards: [
        {
          cardId: 'card-1',
          title: '缓存一致性',
          priority: 'high',
          priorityLabel: '高优先级',
          reason: '回答结构缺少失败补偿',
          state: 'active',
        },
      ],
    });
    expect(result[1]).toMatchObject({
      status: 'pending',
      entryConditionLabel: '“补齐结构”全部条件达成后进入',
      cards: [{ cardId: 'card-2', state: 'locked' }],
    });
  });

  it('标题缺失时保留真实卡片并原位标记阶段详情不完整', () => {
    const progress = aggregateReviewPlanProgress({ bundle, now: 100 });
    const result = mapReviewPlanStagesToDisplay({
      bundle,
      stageProgress: progress.stageProgress,
      cardTitles: { 'card-1': '缓存一致性' },
    });

    expect(result[1]).toMatchObject({
      detailStatus: 'partial',
      detailMessage: '1 张卡片的题目内容暂不可用',
      cards: [{ cardId: 'card-2', title: '题目内容暂不可用' }],
    });
  });

  it('明确区分 AI 规划规则与客户端补齐的系统策略', () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0],
          successCriteria: [
            { type: 'card_coverage', rate: 1 },
            {
              type: 'rating_streak',
              rating: 'good',
              count: 2,
              provenance: 'system_policy',
            },
          ],
        },
      ],
      cards: [bundle.cards[0]],
    };
    const progress = aggregateReviewPlanProgress({
      bundle: policyBundle,
      now: 100,
    });
    const result = mapReviewPlanStagesToDisplay({
      bundle: policyBundle,
      stageProgress: progress.stageProgress,
    });

    expect(result[0]?.criteria).toEqual([
      expect.objectContaining({ sourceLabel: 'AI 规划' }),
      expect.objectContaining({ sourceLabel: '系统策略' }),
    ]);
  });

  it('新阶段按程序策略展示完整五项门控而不是 AI 旧规则', () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          successCriteria: [],
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'stabilize',
            scope: 'all_cards',
            minCoverage: 1,
            minMastery: 75,
            maxWeakCardRate: 0.25,
            minSpacedRecallCoverage: 0.6,
            requireRecentPassForRiskCards: true,
            provenance: 'system_policy',
          },
        },
      ],
      cards: [bundle.cards[0]!],
    };
    const progress = aggregateReviewPlanProgress({
      bundle: policyBundle,
      now: 100,
    });
    const result = mapReviewPlanStagesToDisplay({
      bundle: policyBundle,
      stageProgress: progress.stageProgress,
    });

    expect(result[0]?.criteria).toHaveLength(5);
    expect(result[0]?.criteria?.map(item => item.sourceLabel)).toEqual([
      '系统策略',
      '系统策略',
      '系统策略',
      '系统策略',
      '系统策略',
    ]);
    expect(result[0]?.criteria?.map(item => item.label)).toEqual([
      '覆盖率',
      '掌握度',
      '低掌握卡',
      '间隔回忆',
      '风险卡通过',
    ]);
    expect(result[0]?.evaluationScopeLabel).toBe('晋级条件评估全部计划卡片');
  });

  it('迁移阶段把到期卡处理门控展示为可读的维护条件', () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [{
        ...bundle.stages[0]!,
        successCriteria: [],
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'transfer',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 85,
          maxWeakCardRate: 0.1,
          minSpacedRecallCoverage: 0.8,
          requireRecentPassForRiskCards: true,
          provenance: 'system_policy',
        },
      }],
      cards: [bundle.cards[0]!],
    };
    const progress = aggregateReviewPlanProgress({
      bundle: policyBundle,
      memoryStates: [{
        cardId: 'card-1',
        state: 'review',
        dueAt: 50,
        stability: 1,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 1,
        learningSteps: 0,
        repetitions: 1,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 1,
      }],
      queue: {
        id: 'review-queue:2026-08-11',
        queueDate: '2026-08-11',
        generatedAt: 100,
        ruleVersion: 'review-queue-v1',
        items: [{
          id: 'queue-card-1',
          queueDate: '2026-08-11',
          cardId: 'card-1',
          planIds: ['plan-1'],
          stageIds: ['stage-1'],
          reasonCodes: ['due'],
          availability: 'ready',
          rank: 1,
          estimatedMinutes: 4,
          memoryVersion: 1,
          ruleVersion: 'review-queue-v1',
        }],
      },
      now: 100,
    });
    const result = mapReviewPlanStagesToDisplay({
      bundle: policyBundle,
      stageProgress: progress.stageProgress,
    });

    expect(result[0]?.criteria).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: '到期卡处理',
          kind: 'maintenance',
          currentLabel: '0%',
          targetLabel: '100%',
        }),
      ])
    );
    expect(result[0]?.evaluationScopeLabel).toBe('晋级条件评估全部计划卡片');
  });
});
