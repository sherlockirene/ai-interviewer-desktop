// 复习计划完整度与激活门槛的领域测试。

import { describe, expect, it } from 'vitest';
import { calculateReviewPlanCompleteness } from '../types';

const successRule = {
  type: 'minimum_attempts',
  count: 2,
} as const;
const masteryRule = {
  type: 'rating_streak',
  rating: 'good',
  count: 2,
} as const;

const completeProposal = {
  title: '后端表达强化',
  goal: '稳定说明方案、边界和证据',
  rationale: '优先处理本轮反复出现的表达缺口',
  suggestedDurationDays: 14,
  suggestedDailyMinutes: 20,
  stages: [
    {
      order: 1,
      title: '证据补齐',
      objective: '为核心结论补充依据',
      focusAreas: ['判断依据'],
      relatedEvidenceIds: ['Q1'],
      successCriteria: [successRule, masteryRule],
    },
    {
      order: 2,
      title: '边界强化',
      objective: '稳定覆盖异常与取舍',
      focusAreas: ['失败恢复'],
      relatedEvidenceIds: ['Q2'],
      successCriteria: [successRule, masteryRule],
    },
  ],
  cardAssignments: [
    {
      evidenceId: 'Q1',
      stageOrder: 1,
      priority: 'high',
      reason: '该题缺少可核对依据',
    },
    {
      evidenceId: 'Q2',
      stageOrder: 2,
      priority: 'medium',
      reason: '该题遗漏失败边界',
    },
  ],
  newCardIntents: [],
  successCriteria: [successRule],
};

describe('calculateReviewPlanCompleteness', () => {
  it('returns a complete executable result for a fully valid proposal', () => {
    expect(
      calculateReviewPlanCompleteness(completeProposal, ['Q1', 'Q2'])
    ).toEqual({
      percentage: 100,
      level: 'complete',
      missingLabels: [],
      hasCriticalMissing: false,
    });
  });

  it('accepts one complete stage when the evidence scope only needs one stage', () => {
    const proposal = {
      ...completeProposal,
      stages: completeProposal.stages.slice(0, 1),
      cardAssignments: completeProposal.cardAssignments.slice(0, 1),
    };

    expect(calculateReviewPlanCompleteness(proposal, ['Q1'])).toEqual({
      percentage: 100,
      level: 'complete',
      missingLabels: [],
      hasCriticalMissing: false,
    });
  });

  it('keeps a proposal usable when only explanatory fields are missing', () => {
    const proposal = {
      ...completeProposal,
      rationale: '',
      cardAssignments: completeProposal.cardAssignments.map(assignment => ({
        ...assignment,
        reason: '',
      })),
    };

    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('usable');
    expect(result.percentage).toBeLessThan(100);
    expect(result.hasCriticalMissing).toBe(false);
    expect(result.missingLabels).toEqual(
      expect.arrayContaining(['训练依据', '卡片安排原因'])
    );
  });

  it.each([
    ['训练阶段', { ...completeProposal, stages: [] }],
    [
      '卡片阶段归属',
      {
        ...completeProposal,
        cardAssignments: completeProposal.cardAssignments.slice(0, 1),
      },
    ],
    ['计划成功标准', { ...completeProposal, successCriteria: [] }],
  ])('blocks activation when %s is critically incomplete', (_, proposal) => {
    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('blocked');
    expect(result.hasCriticalMissing).toBe(true);
    expect(result.missingLabels).not.toHaveLength(0);
  });

  it('distinguishes an omitted optional collection from an explicit empty result', () => {
    const { newCardIntents: _omitted, ...proposal } = completeProposal;

    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('usable');
    expect(result.missingLabels).toContain('新卡需求判断');
  });

  it('blocks activation when two stages use the same order', () => {
    const proposal = {
      ...completeProposal,
      stages: completeProposal.stages.map(stage => ({ ...stage, order: 1 })),
      cardAssignments: completeProposal.cardAssignments.map(assignment => ({
        ...assignment,
        stageOrder: 1,
      })),
    };

    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('blocked');
    expect(result.missingLabels).toContain('训练阶段');
  });

  it('同一证据卡被重复分配到不同主阶段时阻止激活', () => {
    const proposal = {
      ...completeProposal,
      cardAssignments: [
        ...completeProposal.cardAssignments,
        {
          evidenceId: 'Q1',
          stageOrder: 2,
          priority: 'medium',
          reason: '重复分配',
        },
      ],
    };

    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('blocked');
    expect(result.hasCriticalMissing).toBe(true);
    expect(result.missingLabels).toContain('卡片阶段唯一归属');
  });

  it('主阶段缺少覆盖类或掌握类退出条件时阻止激活', () => {
    const proposal = {
      ...completeProposal,
      stages: completeProposal.stages.map(stage => ({
        ...stage,
        successCriteria: [successRule],
      })),
    };
    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('blocked');
    expect(result.hasCriticalMissing).toBe(true);
    expect(result.missingLabels).toContain('阶段退出条件');
  });

  it('新卡意图缺少有效阶段顺序时阻止激活', () => {
    const proposal = {
      ...completeProposal,
      newCardIntents: [
        {
          topic: '补偿机制对比',
          reason: '现有卡片未覆盖',
          difficulty: 'intermediate',
          evaluationFocus: ['适用边界'],
          suggestedCount: 1,
        },
      ],
    };

    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('blocked');
    expect(result.hasCriticalMissing).toBe(true);
    expect(result.missingLabels).toContain('新卡阶段归属');
  });

  it('不把缺少覆盖率或使用小数制分数的 AI 成功规则判为完整', () => {
    const invalidRule = {
      type: 'ai_score_threshold',
      score: 0.8,
    };
    const proposal = {
      ...completeProposal,
      stages: completeProposal.stages.map(stage => ({
        ...stage,
        successCriteria: [invalidRule],
      })),
      successCriteria: [invalidRule],
    };

    const result = calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2']);

    expect(result.level).toBe('blocked');
    expect(result.percentage).toBeLessThan(100);
    expect(result.missingLabels).toEqual(
      expect.arrayContaining(['训练阶段', '计划成功标准'])
    );
  });

  it('新阶段策略模式不要求 AI 唯一分配全部卡片或返回执行规则', () => {
    const proposal = {
      title: '整体掌握训练',
      goal: '稳定完成全部卡片',
      rationale: '根据确定性阶段策略执行',
      stages: [
        {
          order: 1,
          title: '建立基线',
          objective: '覆盖并识别缺口',
          focusAreas: ['覆盖'],
          relatedEvidenceIds: [],
          successCriteria: [],
        },
        {
          order: 2,
          title: '稳定掌握',
          objective: '完成间隔回忆',
          focusAreas: ['回忆'],
          relatedEvidenceIds: ['Q1'],
          successCriteria: [],
        },
      ],
      newCardIntents: [],
    };

    expect(
      calculateReviewPlanCompleteness(proposal, ['Q1', 'Q2'], {
        mode: 'stage_policy',
      })
    ).toEqual({
      percentage: 100,
      level: 'complete',
      missingLabels: [],
      hasCriticalMissing: false,
    });
  });
});
