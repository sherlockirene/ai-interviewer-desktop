import 'renderer/__test__/useChineseTestLanguage';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import i18n from 'i18n';
import { buildReviewScoreProfile } from 'renderer/application/domain/replay/scoring';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { ReviewPlanProgressAggregation } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { mapReviewPlanCompletionDelta } from '../reviewPlanCompletionDeltaMapper';

const mapperPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/reviewPlanCompletionDeltaMapper.ts'
);

const attempt = {
  id: 'attempt-1',
  cardId: 'card-1',
  practiceMode: 'reinforcement',
  selfRating: 'good',
  status: 'completed',
  startedAt: 1_000,
  completedAt: 2_000,
  cardSnapshot: { questionText: '如何解释幂等性？' },
} as unknown as PracticeAttempt;

const progress = {
  completedAttempts: [attempt],
  stageProgress: [],
} as unknown as ReviewPlanProgressAggregation;

const bundle = {
  cards: [{ cardId: 'card-1', baselineScore: 60 }],
  stages: [],
} as unknown as ReviewPlanVersionBundle;

describe('reviewPlanCompletionDeltaMapper', () => {
  it('按当前语言格式化最近阶段的规则条件', async () => {
    await i18n.changeLanguage('en');
    const result = mapReviewPlanCompletionDelta({
      bundle: {
        ...bundle,
        cards: [{ cardId: 'card-1', stageId: 'stage-1' }],
      } as unknown as ReviewPlanVersionBundle,
      memoryStates: [],
      now: 10_000,
      progress: {
        ...progress,
        completedAttempts: [{ ...attempt, practiceMode: 'scheduled' }],
        stageProgress: [
          {
            stage: { id: 'stage-1', title: 'Focused reinforcement' },
            attemptCount: 11,
            satisfiedRuleCount: 1,
            totalRuleCount: 2,
            progressPercent: 50,
            ruleEvaluations: [
              {
                rule: { type: 'minimum_attempts', count: 3 },
                evaluation: {
                  ruleIndex: 0,
                  satisfied: true,
                  currentValue: 11,
                  targetValue: 3,
                  explanation: '已完成 11 / 3 次有效练习',
                  evidenceAttemptIds: Array.from(
                    { length: 11 },
                    (_, index) => `attempt-${index}`
                  ),
                  evaluatedAt: 10_000,
                },
              },
              {
                rule: {
                  type: 'ai_score_threshold',
                  score: 75,
                  minimumCoverage: 0.8,
                },
                evaluation: {
                  ruleIndex: 1,
                  satisfied: false,
                  currentValue: 60,
                  targetValue: 75,
                  explanation:
                    'AI 平均分 60 / 75，复盘覆盖 100% / 80%',
                  evidenceAttemptIds: Array.from(
                    { length: 11 },
                    (_, index) => `attempt-${index}`
                  ),
                  evaluatedAt: 10_000,
                },
              },
            ],
            policyEvaluations: [],
          },
        ] as unknown as ReviewPlanProgressAggregation['stageProgress'],
      },
    });

    expect(result?.stageCriteria).toEqual([
      { label: 'Completed 11 / 3 valid practices', satisfied: true },
      {
        label: 'Average AI score 60 / 75; review coverage 100% / 80%',
        satisfied: false,
      },
    ]);
  });

  it('把最近一次完成记录映射成独立的完成变化模型', () => {
    expect(existsSync(mapperPath)).toBe(true);
    const source = readFileSync(mapperPath, 'utf8');
    expect(source).toContain('mapReviewPlanCompletionDelta');
    expect(source).not.toContain("from 'react'");

    const result = mapReviewPlanCompletionDelta({
      bundle,
      cardTitles: { 'card-1': '幂等性' },
      freshAttemptId: 'attempt-1',
      memoryStates: [],
      now: 10_000,
      progress,
      reviewsByAttemptId: {},
      reviewLogs: [],
    });

    expect(result).toMatchObject({
      cardTitle: '幂等性',
      practiceMode: 'reinforcement',
      selfRating: 'good',
      selfRatingLabel: '掌握',
      completedAtTimestamp: 2_000,
      nextReviewAtTimestamp: undefined,
      memoryTransitionLabel: '额外强化 · 不改变 FSRS',
      nextReviewLabel: '保持原正式排期不变',
      stageImpactLabel: '本次练习未关联可计算阶段',
      isFresh: true,
    });
  });

  it('没有完成记录时不生成虚假的完成变化', () => {
    const result = mapReviewPlanCompletionDelta({
      bundle,
      memoryStates: [],
      now: 10_000,
      progress: {
        ...progress,
        completedAttempts: [],
      },
    });

    expect(result).toBeUndefined();
  });

  it('仅从真实 FSRS 日志提供可视化所需的迁移前后状态', () => {
    const result = mapReviewPlanCompletionDelta({
      memoryStates: [
        {
          cardId: 'card-1',
          state: 'review',
          dueAt: 12_000,
          scheduledDays: 2,
        } as CardMemoryState,
      ],
      now: 10_000,
      bundle: {
        ...bundle,
        cards: [{ cardId: 'card-1', stageId: 'stage-1' }],
      } as unknown as ReviewPlanVersionBundle,
      progress: {
        ...progress,
        completedAttempts: [{ ...attempt, practiceMode: 'scheduled' }],
        stageProgress: [
          {
            stage: {
              id: 'stage-1',
              title: '重点强化',
            } as ReviewPlanVersionBundle['stages'][number],
            satisfiedRuleCount: 2,
            totalRuleCount: 5,
            progressPercent: 40,
          },
        ] as unknown as ReviewPlanProgressAggregation['stageProgress'],
      },
      reviewLogs: [
        {
          attemptId: 'attempt-1',
          stateBefore: { state: 'learning', stability: 1.5, difficulty: 6.4 },
          stateAfter: {
            state: 'review',
            stability: 2.5,
            difficulty: 5.9,
            scheduledDays: 2,
          },
        } as CardReviewLog,
      ],
    });

    expect(result).toMatchObject({
      memoryTransitionLabel: '学习阶段 → 复习阶段',
      memoryStateBeforeLabel: '学习阶段',
      memoryStateAfterLabel: '复习阶段',
      memoryStabilityBeforeDays: 1.5,
      memoryStabilityAfterDays: 2.5,
      memoryDifficultyBefore: 6.4,
      memoryDifficultyAfter: 5.9,
      completedAtTimestamp: 2_000,
      nextReviewAtTimestamp: 12_000,
      nextReviewIntervalDays: 2,
      stageLabel: '重点强化',
      stageSatisfiedRuleCount: 2,
      stageTotalRuleCount: 5,
    });
  });

  it('映射真实五维评分依据与阶段逐条条件结果', () => {
    const scoreProfile = buildReviewScoreProfile({
      relevance: { score: 80, evidence: '回答紧扣问题目标' },
      reliability: { score: 80, evidence: '结论有事实支撑' },
      coverage: { score: 80, evidence: '覆盖主要方案' },
      substantiation: { score: 75, evidence: '补充了验证方式' },
      clarity: { score: 75 },
    });
    const result = mapReviewPlanCompletionDelta({
      bundle: {
        ...bundle,
        cards: [{ cardId: 'card-1', stageId: 'stage-1', baselineScore: 60 }],
      } as unknown as ReviewPlanVersionBundle,
      memoryStates: [],
      now: 10_000,
      progress: {
        ...progress,
        completedAttempts: [{ ...attempt, practiceMode: 'scheduled' }],
        stageProgress: [
          {
            stage: { id: 'stage-1', title: '重点强化' },
            satisfiedRuleCount: 2,
            totalRuleCount: 3,
            progressPercent: 67,
            ruleEvaluations: [
              {
                rule: { type: 'minimum_attempts', count: 3 },
                evaluation: {
                  ruleIndex: 0,
                  satisfied: true,
                  currentValue: 2,
                  targetValue: 3,
                  evidenceAttemptIds: [],
                  explanation: '完成关键练习',
                },
              },
              {
                rule: { type: 'card_coverage', rate: 0.75 },
                evaluation: {
                  ruleIndex: 1,
                  satisfied: false,
                  currentValue: 0.5,
                  targetValue: 0.75,
                  evidenceAttemptIds: [],
                  explanation: '补足验证证据',
                },
              },
              {
                rule: { type: 'rating_streak', rating: 'easy', count: 2 },
                evaluation: {
                  ruleIndex: 2,
                  satisfied: true,
                  currentValue: 1,
                  targetValue: 2,
                  evidenceAttemptIds: [],
                  explanation: '通过复习检查',
                },
              },
            ],
            policyEvaluations: [],
          },
        ] as unknown as ReviewPlanProgressAggregation['stageProgress'],
      },
      reviewsByAttemptId: {
        'attempt-1': { scoreProfile } as NonNullable<
          Parameters<typeof mapReviewPlanCompletionDelta>[0]['reviewsByAttemptId']
        >[string],
      },
    });

    expect(result).toMatchObject({
      aiScore: 78,
      scoreDimensions: [
        { id: 'relevance', score: 80 },
        { id: 'reliability', score: 80 },
        { id: 'coverage', score: 80 },
        { id: 'substantiation', score: 75 },
        { id: 'clarity', score: 75 },
      ],
      stageCriteria: [
        { label: '已完成 2 / 3 次有效练习', satisfied: true },
        { label: '已覆盖 50% / 75% 的计划卡片', satisfied: false },
        { label: '已连续 1 / 2 次达到“轻松”', satisfied: true },
      ],
    });
    expect(result?.scoreDimensions).toEqual([
      { id: 'relevance', score: 80 },
      { id: 'reliability', score: 80 },
      { id: 'coverage', score: 80 },
      { id: 'substantiation', score: 75 },
      { id: 'clarity', score: 75 },
    ]);
  });

  it('旧复盘缺少维度明细时保留总分并省略维度图表数据', () => {
    const review = {
      scoreProfile: { totalScore: 82 },
    } as unknown as CardReviewMetadata;
    const result = mapReviewPlanCompletionDelta({
      bundle,
      memoryStates: [],
      now: 10_000,
      progress,
      reviewsByAttemptId: { 'attempt-1': review },
    });

    expect(result?.aiScore).toBe(82);
    expect(result?.scoreDimensions).toBeUndefined();
  });
});
