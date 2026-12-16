// 复习计划六类确定性诊断的时间、阈值、组合与状态隔离矩阵。
import { describe, expect, it } from 'vitest';
import type { DailyQueueSnapshot } from 'shared/review-plan/types';
import { evaluateReviewPlanDeterministically } from '../ReviewPlanEvaluationService';
import {
  attempt,
  bundle,
  DAY_MS,
  diagnosisIds,
  NOW,
  review,
} from './reviewPlanEvaluationTestFixtures';

describe('复习计划确定性诊断矩阵', () => {
  it('阶段停滞在三天边界前不触发、到达三天后触发', () => {
    const before = attempt('attempt-before', 'card-1', NOW - 3 * DAY_MS + 1);
    const atBoundary = attempt('attempt-boundary', 'card-1', NOW - 3 * DAY_MS);

    expect(
      diagnosisIds({
        bundle: bundle(),
        attempts: [before],
        reviewsByAttemptId: {},
        now: NOW,
      })
    ).not.toContain('stage-stagnation:stage-1');
    expect(
      diagnosisIds({
        bundle: bundle(),
        attempts: [atBoundary],
        reviewsByAttemptId: {},
        now: NOW,
      })
    ).toContain('stage-stagnation:stage-1');
  });

  it('全卡策略阶段的停滞诊断使用计划内全部卡片证据', () => {
    const base = bundle();
    const policy = {
      policyVersion: 'stage-policy-v1' as const,
      template: 'baseline' as const,
      scope: 'all_cards' as const,
      minCoverage: 1,
      minMastery: 55,
      maxWeakCardRate: 1,
      minSpacedRecallCoverage: 0,
      requireRecentPassForRiskCards: false,
      provenance: 'system_policy' as const,
    };
    const policyBundle = {
      ...base,
      stages: [
        { ...base.stages[0]!, successCriteria: [], policy },
        {
          ...base.stages[0]!,
          id: 'stage-2',
          order: 2,
          title: '强化阶段',
          policy,
        },
      ],
      cards: [
        { ...base.cards[0]!, stageId: 'stage-1' },
        { ...base.cards[1]!, stageId: 'stage-2' },
      ],
    };

    expect(
      diagnosisIds({
        bundle: policyBundle,
        attempts: [
          attempt('attempt-other-stage', 'card-2', NOW - 4 * DAY_MS),
        ],
        reviewsByAttemptId: {},
        now: NOW,
      })
    ).toContain('stage-stagnation:stage-1');
  });

  it.each(['paused', 'completed', 'archived'] as const)(
    '%s 计划不产生阶段停滞诊断',
    status => {
      expect(
        diagnosisIds({
          bundle: bundle(status),
          attempts: [attempt('attempt-old', 'card-1', NOW - 4 * DAY_MS)],
          reviewsByAttemptId: {},
          now: NOW,
        })
      ).not.toContain('stage-stagnation:stage-1');
    }
  );

  it('AI评分下降九分不触发、下降十分触发', () => {
    const attempts = [1, 2, 3, 4].map(index =>
      attempt(`attempt-${index}`, 'card-1', NOW - (5 - index) * 1_000)
    );
    const idsForScores = (/** 四次真实 AI 分数。 */ scores: number[]) =>
      diagnosisIds({
        bundle: bundle(),
        attempts,
        reviewsByAttemptId: Object.fromEntries(
          scores.map((score, index) => [`attempt-${index + 1}`, review(score)])
        ),
        now: NOW,
      });

    expect(idsForScores([80, 80, 71, 71])).not.toContain('ai-score-decline');
    expect(idsForScores([80, 80, 70, 70])).toContain('ai-score-decline');
  });

  it('AI复盘覆盖率低于七成触发、达到七成不触发', () => {
    const attempts = Array.from({ length: 10 }, (_, index) =>
      attempt(`attempt-${index + 1}`, `card-${(index % 2) + 1}`, NOW + index)
    );
    const idsWithReadyCount = (/** 可用 AI 复盘数量。 */ readyCount: number) =>
      diagnosisIds({
        bundle: bundle(),
        attempts,
        reviewsByAttemptId: Object.fromEntries(
          attempts.slice(0, readyCount).map(item => [item.id, review(80)])
        ),
        now: NOW + 20,
      });

    expect(idsWithReadyCount(6)).toContain('ai-coverage-gap');
    expect(idsWithReadyCount(7)).not.toContain('ai-coverage-gap');
  });

  it('两张卡连续困难时保留两条独立卡片证据', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: bundle(),
      attempts: [
        attempt('attempt-1', 'card-1', NOW - 4_000, 'hard'),
        attempt('attempt-2', 'card-2', NOW - 3_000, 'again'),
        attempt('attempt-3', 'card-1', NOW - 2_000, 'again'),
        attempt('attempt-4', 'card-2', NOW - 1_000, 'hard'),
      ],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(
      evaluation.diagnoses
        .filter(item => item.id.startsWith('repeated-difficulty:'))
        .map(item => item.id)
    ).toEqual([
      'repeated-difficulty:card-1',
      'repeated-difficulty:card-2',
    ]);
  });

  it('多个风险同时成立时全部保留，稳定结论不混入风险结果', () => {
    const queue: DailyQueueSnapshot = {
      id: 'queue-1',
      queueDate: '2026-07-29',
      items: [
        {
          id: 'queue-card-1',
          queueDate: '2026-07-29',
          cardId: 'card-1',
          planIds: ['plan-1'],
          stageIds: ['stage-1'],
          reasonCodes: ['due'],
          availability: 'ready',
          rank: 1,
          estimatedMinutes: 4,
          memoryVersion: 1,
          ruleVersion: 'review-queue-v1',
        },
      ],
      deferredCount: 2,
      generatedAt: NOW,
      ruleVersion: 'review-queue-v1',
    };
    const ids = diagnosisIds({
      bundle: bundle(),
      attempts: [
        attempt('attempt-1', 'card-1', NOW - 2_000, 'hard'),
        attempt('attempt-2', 'card-1', NOW - 1_000, 'again'),
        attempt('attempt-3', 'card-2', NOW, 'good'),
      ],
      reviewsByAttemptId: {},
      queue,
      now: NOW,
    });

    expect(ids).toEqual(
      expect.arrayContaining([
        'repeated-difficulty:card-1',
        'queue-overload',
        'ai-coverage-gap',
      ])
    );
    expect(ids).not.toContain('progress-checkpoint');
  });

  it('没有风险时明确生成稳定推进诊断', () => {
    expect(
      diagnosisIds({
        bundle: bundle(),
        attempts: [attempt('attempt-good', 'card-1', NOW, 'good')],
        reviewsByAttemptId: {},
        now: NOW,
      })
    ).toEqual(['progress-checkpoint']);
  });

  it('其他计划的顺延数量变化不应改变当前计划评估指纹', () => {
    const unrelatedQueue = (
      /** 全局顺延数量。 */ deferredCount: number
    ): DailyQueueSnapshot => ({
      id: `queue-${deferredCount}`,
      queueDate: '2026-07-29',
      items: [
        {
          id: 'queue-other',
          queueDate: '2026-07-29',
          cardId: 'other-card',
          planIds: ['plan-other'],
          stageIds: ['other-stage'],
          reasonCodes: ['new_card'],
          availability: 'ready',
          rank: 1,
          estimatedMinutes: 4,
          memoryVersion: 0,
          ruleVersion: 'review-queue-v1',
        },
      ],
      deferredCount,
      generatedAt: NOW,
      ruleVersion: 'review-queue-v1',
    });
    const evaluate = (/** 全局顺延数量。 */ deferredCount: number) =>
      evaluateReviewPlanDeterministically({
        bundle: bundle(),
        attempts: [],
        reviewsByAttemptId: {},
        queue: unrelatedQueue(deferredCount),
        now: NOW,
      });

    expect(evaluate(1).inputFingerprint).toBe(evaluate(9).inputFingerprint);
  });

  it('没有新练习但跨过三天停滞边界时产生新的评估指纹', () => {
    const completed = attempt(
      'attempt-time-boundary',
      'card-1',
      NOW - 2 * DAY_MS,
      'hard'
    );
    const before = evaluateReviewPlanDeterministically({
      bundle: bundle(),
      attempts: [completed],
      reviewsByAttemptId: {},
      now: NOW,
    });
    const after = evaluateReviewPlanDeterministically({
      bundle: bundle(),
      attempts: [completed],
      reviewsByAttemptId: {},
      now: NOW + DAY_MS,
    });

    expect(before.diagnoses.map(item => item.id)).not.toContain(
      'stage-stagnation:stage-1'
    );
    expect(after.diagnoses.map(item => item.id)).toContain(
      'stage-stagnation:stage-1'
    );
    expect(after.inputFingerprint).not.toBe(before.inputFingerprint);
  });
});
