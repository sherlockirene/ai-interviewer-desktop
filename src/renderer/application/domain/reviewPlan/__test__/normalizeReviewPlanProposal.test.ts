// 复习计划阶段语义归一化与程序骨架边界测试。
import { describe, expect, it } from 'vitest';
import type { ReviewPlanCreationDirection } from 'shared/review-plan/types';
import { normalizeReviewPlanProposal } from '../normalizeReviewPlanProposal';

const direction: ReviewPlanCreationDirection = {
  title: '回答证据强化',
  reason: '多题缺少可核对依据',
  expectedOutcome: '能够完整说明结论和边界',
  focusDimensions: ['可靠性'],
  priority: 'high',
  provenance: 'deterministic',
};

describe('normalizeReviewPlanProposal', () => {
  it('按程序骨架固定阶段数量，允许重点卡跨阶段建议并过滤未知重复 ID', () => {
    const result = normalizeReviewPlanProposal({
      proposal: {
        title: '证据训练',
        goal: '稳定回答',
        rationale: '真实练习缺口',
        suggestedDurationDays: 7,
        suggestedDailyMinutes: 30,
        stages: [
          {
            order: 1,
            title: '基线补齐',
            objective: '建立回答基线',
            focusAreas: ['证据'],
            relatedEvidenceIds: ['Q1', 'Q1', 'UNKNOWN'],
            successCriteria: [],
          },
          {
            order: 3,
            title: 'AI 不应新增的阶段',
            objective: '不能进入结果',
            focusAreas: [],
            relatedEvidenceIds: ['Q2'],
            successCriteria: [],
          },
        ],
        cardAssignments: [],
        newCardIntents: [],
        successCriteria: [],
      },
      evidence: [
        {
          evidenceId: 'Q1',
          questionTitle: '问题一',
          reviewFocus: '补齐证据',
          priority: 'high',
        },
        {
          evidenceId: 'Q2',
          questionTitle: '问题二',
          reviewFocus: '补齐边界',
          priority: 'medium',
        },
      ],
      direction,
      stageSkeleton: [
        {
          order: 1,
          template: 'baseline',
          policySummary: '建立基线',
        },
        {
          order: 2,
          template: 'stabilize',
          policySummary: '稳定掌握',
        },
      ],
    });

    expect(result.stages).toHaveLength(2);
    expect(result.stages.map(stage => stage.order)).toEqual([1, 2]);
    expect(result.stages[0]?.relatedEvidenceIds).toEqual(['Q1']);
    expect(result.stages[1]?.relatedEvidenceIds).toEqual([]);
    expect(
      result.cardAssignments.map(assignment => assignment.evidenceId)
    ).toEqual(['Q1']);
    expect(result.stages[0]?.successCriteria).toEqual([]);
    expect(result.normalizationWarnings).toEqual([
      { code: 'duplicate_evidence_id', evidenceId: 'Q1', stageOrder: 1 },
      { code: 'unknown_evidence_id', evidenceId: 'UNKNOWN', stageOrder: 1 },
      { code: 'unknown_stage_order', stageOrder: 3 },
    ]);
  });

  it('程序派生的周期和每日投入覆盖旧 AI 建议与旧用户分钟输入', () => {
    const result = normalizeReviewPlanProposal({
      proposal: {
        title: '证据训练',
        goal: '稳定回答',
        rationale: '真实练习缺口',
        suggestedDurationDays: 14,
        suggestedDailyMinutes: 90,
        stages: [],
        cardAssignments: [],
        newCardIntents: [],
        successCriteria: [],
      },
      evidence: [],
      direction,
      userOverrides: {
        durationDays: 10,
        dailyMinutes: 5,
        intensity: 'standard',
      },
      recommendation: {
        durationDays: 7,
        dailyMinutes: 32,
      },
    } as Parameters<typeof normalizeReviewPlanProposal>[0] & {
      recommendation: { durationDays: number; dailyMinutes: number };
    });

    expect(result.suggestedDurationDays).toBe(7);
    expect(result.suggestedDailyMinutes).toBe(32);
  });
});
