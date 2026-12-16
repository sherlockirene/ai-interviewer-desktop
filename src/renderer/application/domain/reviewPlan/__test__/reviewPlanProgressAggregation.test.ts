// 复习计划聚合必须区分正式复习、额外强化和巩固练习的统计口径。
import { describe, expect, it } from 'vitest';
import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { aggregateReviewPlanProgress } from '../reviewPlanProgressAggregation';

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
    title: '表达补强',
    goal: '稳定输出完整答案',
    rationale: '来源复盘',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [{ type: 'minimum_attempts', count: 1 }],
    createdBy: 'ai',
    createdAt: 1,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '第一阶段',
      objective: '补齐证据',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'minimum_attempts', count: 1 }],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-1',
      priority: 'high',
      reason: '薄弱卡',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
};

describe('aggregateReviewPlanProgress', () => {
  it('练习记录保留计划版本创建后的全部历史圆点，不受自然日过滤', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const yesterday = now - 86_400_000;
    const makeAttempt = (id: string, completedAt: number): PracticeAttempt => ({
      id,
      cardId: 'card-1',
      planId: 'plan-1',
      practiceMode: 'scheduled',
      answerText: id,
      audioBindings: [],
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 1,
        questionText: '问题',
        capturedAt: completedAt,
      },
      selfRating: 'good',
      status: 'completed',
      startedAt: completedAt,
      completedAt,
    });

    const result = aggregateReviewPlanProgress({
      bundle,
      now,
      attempts: [makeAttempt('attempt-yesterday', yesterday), makeAttempt('attempt-today', now)],
    });

    expect(result.practiceHistoryAttempts.map(item => item.id)).toEqual([
      'attempt-yesterday',
      'attempt-today',
    ]);
    expect(result.completedTodayAttempts.map(item => item.id)).toEqual([
      'attempt-today',
    ]);
  });

  it('模拟考试记录只进入今日历史，不推进基线覆盖或阶段条件', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const result = aggregateReviewPlanProgress({
      bundle,
      now,
      attempts: [
        {
          id: 'attempt-exam-only',
          cardId: 'card-1',
          planId: 'plan-1',
          practiceMode: 'exam',
          answerText: '考试回答',
          audioBindings: [],
          cardSnapshot: {
            cardId: 'card-1',
            contentVersion: 1,
            questionText: '问题',
            capturedAt: now,
          },
          selfRating: 'good',
          status: 'completed',
          startedAt: now,
          completedAt: now,
        },
      ],
    });

    expect(result.completedAttempts).toHaveLength(1);
    expect(result.completedTodayAttempts).toHaveLength(1);
    expect(result.practicedCardIds.size).toBe(0);
    expect(result.planProgress).toBe(0);
    expect(result.stageProgress[0]?.practicedCount).toBe(0);
    expect(result.stageProgress[0]?.ruleEvaluations[0]?.evaluation).toMatchObject({
      currentValue: 0,
      satisfied: false,
    });
    expect(result.completedTodayScheduledCardIds.size).toBe(0);
  });

  it('考试和强化练习不应标记正式队列卡为今日已完成', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const makeAttempt = (
      id: string,
      practiceMode: PracticeAttempt['practiceMode']
    ): PracticeAttempt => ({
      id,
      cardId: 'card-1',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode,
      answerText: id,
      audioBindings: [],
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 1,
        questionText: '问题',
        capturedAt: now,
      },
      selfRating: 'good',
      status: 'completed',
      startedAt: now,
      completedAt: now,
    });

    const result = aggregateReviewPlanProgress({
      bundle,
      now,
      attempts: [
        makeAttempt('attempt-exam', 'exam'),
        makeAttempt('attempt-reinforcement', 'reinforcement'),
      ],
    });

    expect(result.completedTodayCardIds).toEqual(new Set(['card-1']));
    expect(result.completedTodayScheduledCardIds).toEqual(new Set());
  });

  it('强化练习进入成长和阶段证据但不计入正式到期完成率', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const result = aggregateReviewPlanProgress({
      bundle,
      now,
      queue: {
        id: 'queue-1',
        queueDate: '2026-07-23',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        items: [
          {
            id: 'queue-card-1',
            queueDate: '2026-07-23',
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
      },
      attempts: [
        {
          id: 'attempt-reinforcement',
          cardId: 'card-1',
          planId: 'plan-1',
          practiceMode: 'reinforcement',
          answerText: '强化回答',
          audioBindings: [],
          cardSnapshot: {
            cardId: 'card-1',
            contentVersion: 1,
            questionText: '问题',
            capturedAt: now,
          },
          selfRating: 'good',
          aiReviewArtifactId: 'review-1',
          status: 'completed',
          startedAt: now,
          completedAt: now,
        },
      ],
      reviewsByAttemptId: {
        'attempt-reinforcement': {
          version: 2,
          status: 'ready',
          generatedAt: now,
          inputCompleteness: 'with_candidate_answer',
          inputHash: 'review-hash',
          intent: '考察完整表达',
          expectedCapabilities: [],
          reviewFocus: '补齐证据',
          scoreProfile: {
            rubricVersion: 1,
            dimensions: {} as never,
            contributions: {} as never,
            totalScore: 82,
            scoreBand: 'strong',
          },
        },
      },
    });

    expect(result.completedAttempts).toHaveLength(1);
    expect(result.growthPoints).toHaveLength(1);
    expect(result.stageProgress[0]?.practicedCount).toBe(1);
    expect(result.stageProgress[0]?.ruleEvaluations).toEqual([
      expect.objectContaining({
        rule: { type: 'minimum_attempts', count: 1 },
        evaluation: expect.objectContaining({
          currentValue: 1,
          targetValue: 1,
          satisfied: true,
        }),
      }),
    ]);
    expect(result.completedTodayCount).toBe(1);
    expect(result.completedTodayAttempts.map(item => item.id)).toEqual([
      'attempt-reinforcement',
    ]);
    expect(result.progressedTodayCriteriaCount).toBe(1);
    expect(result.todayScheduleCompletion).toBe(100);
  });

  it('巩固练习只记录今日活动，不把正式队列误记为已完成', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const result = aggregateReviewPlanProgress({
      bundle,
      now,
      queue: {
        id: 'queue-1',
        queueDate: '2026-07-23',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        items: [
          {
            id: 'queue-card-1',
            queueDate: '2026-07-23',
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
      },
      attempts: [
        {
          id: 'attempt-consolidation',
          cardId: 'card-1',
          planId: 'plan-1',
          practiceMode: 'consolidation',
          answerText: '巩固回答',
          audioBindings: [],
          cardSnapshot: {
            cardId: 'card-1',
            contentVersion: 1,
            questionText: '问题',
            capturedAt: now,
          },
          selfRating: 'good',
          status: 'completed',
          startedAt: now,
          completedAt: now,
        },
      ],
    });

    expect(result.completedTodayAttempts.map(item => item.id)).toEqual([
      'attempt-consolidation',
    ]);
    expect(result.completedTodayCardIds.size).toBe(0);
    expect(result.completedTodayCount).toBe(0);
    expect(result.todayScheduleCompletion).toBe(0);
  });

  it('没有文字或音频证据的完成态记录不应进入任何计划进度', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const result = aggregateReviewPlanProgress({
      bundle,
      now,
      attempts: [
        {
          id: 'attempt-empty',
          cardId: 'card-1',
          planId: 'plan-1',
          practiceMode: 'scheduled',
          answerText: '   ',
          audioBindings: [],
          cardSnapshot: {
            cardId: 'card-1',
            contentVersion: 1,
            questionText: '问题',
            capturedAt: now,
          },
          selfRating: 'easy',
          status: 'completed',
          startedAt: now,
          completedAt: now,
        },
      ],
    });

    expect(result.completedAttempts).toHaveLength(0);
    expect(result.practicedCardIds.size).toBe(0);
    expect(result.completedTodayCardIds.size).toBe(0);
    expect(result.planProgress).toBe(0);
    expect(result.completedTodayCount).toBe(0);
    expect(result.aiCoverage).toBe(0);
  });

  it('新计划只聚合版本创建后的共享作答且保留入口计划审计信息', () => {
    const versionCreatedAt = Date.parse('2026-07-23T08:00:00+08:00');
    const sharedAttempt = {
      id: 'attempt-shared-after-version',
      cardId: 'card-1',
      planId: 'plan-source',
      planVersionId: 'version-source',
      practiceMode: 'scheduled' as const,
      answerText: '共享卡的新回答',
      audioBindings: [],
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 1,
        questionText: '问题',
        capturedAt: versionCreatedAt,
      },
      selfRating: 'good' as const,
      status: 'completed' as const,
      startedAt: versionCreatedAt + 1_000,
      completedAt: versionCreatedAt + 2_000,
    };
    const result = aggregateReviewPlanProgress({
      bundle: {
        ...bundle,
        version: { ...bundle.version, createdAt: versionCreatedAt },
      },
      now: versionCreatedAt + 3_000,
      attempts: [
        {
          ...sharedAttempt,
          id: 'attempt-shared-before-version',
          startedAt: versionCreatedAt - 2_000,
          completedAt: versionCreatedAt - 1_000,
        },
        sharedAttempt,
      ],
    });

    expect(result.completedAttempts.map(item => item.id)).toEqual([
      'attempt-shared-after-version',
    ]);
    expect(result.completedAttempts[0]).toMatchObject({
      planId: 'plan-source',
      planVersionId: 'version-source',
    });
    expect(result.planProgress).toBe(100);
    expect(result.stageProgress[0]?.practicedCount).toBe(1);
  });

  it('新阶段策略总览提供全卡覆盖、掌握度、弱卡比例并显示当前阶段', () => {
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
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          policy,
        },
        {
          ...bundle.stages[0]!,
          id: 'stage-2',
          order: 2,
          title: '第二阶段',
          policy: { ...policy, template: 'stabilize', minMastery: 75 },
        },
      ],
      cards: [
        bundle.cards[0]!,
        {
          ...bundle.cards[0]!,
          cardId: 'card-2',
          stageId: 'stage-2',
        },
      ],
    };
    const now = new Date(2026, 6, 23, 12).getTime();
    const attempts = ['card-1', 'card-2'].map((cardId, index) => ({
      id: `attempt-${cardId}`,
      cardId,
      planId: 'plan-1',
      practiceMode: 'scheduled' as const,
      answerText: `回答 ${cardId}`,
      audioBindings: [],
      cardSnapshot: {
        cardId,
        contentVersion: 1,
        questionText: '问题',
        capturedAt: now,
      },
      selfRating: index === 0 ? ('good' as const) : ('again' as const),
      aiReviewArtifactId: `review-${cardId}`,
      status: 'completed' as const,
      startedAt: now + index,
      completedAt: now + index,
    }));
    const result = aggregateReviewPlanProgress({
      bundle: policyBundle,
      now,
      attempts,
      reviewsByAttemptId: {
        'attempt-card-1': {
          version: 1,
          status: 'ready',
          generatedAt: now,
          inputCompleteness: 'with_candidate_answer',
          inputHash: 'hash-1',
          intent: '测试',
          expectedCapabilities: [],
          reviewFocus: '补齐证据',
          scoreProfile: {
            rubricVersion: 1,
            dimensions: {} as never,
            contributions: {} as never,
            totalScore: 80,
            scoreBand: 'strong',
          },
        },
        'attempt-card-2': {
          version: 1,
          status: 'ready',
          generatedAt: now,
          inputCompleteness: 'with_candidate_answer',
          inputHash: 'hash-2',
          intent: '测试',
          expectedCapabilities: [],
          reviewFocus: '补齐基础',
          scoreProfile: {
            rubricVersion: 1,
            dimensions: {} as never,
            contributions: {} as never,
            totalScore: 40,
            scoreBand: 'partial',
          },
        },
      },
    });

    expect(result.masterySnapshot.coverage).toBe(1);
    expect(result.masterySnapshot.mastery).toBe(55);
    expect(result.masterySnapshot.weakCardRate).toBe(0.5);
    expect(result.stageProgress[0]).toMatchObject({
      cardCount: 2,
      practicedCount: 2,
      status: 'completed',
    });
    expect(result.stageProgress[0]?.policyEvaluations).toHaveLength(5);
    expect(result.stageProgress[1]?.status).toBe('active');
  });

  it('阶段到期门控使用 FSRS 记忆状态而不是被截断的今日队列', () => {
    const transferBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'transfer',
            scope: 'all_cards',
            minCoverage: 0,
            minMastery: 0,
            maxWeakCardRate: 1,
            minSpacedRecallCoverage: 0,
            requireRecentPassForRiskCards: false,
            provenance: 'system_policy',
          },
        },
      ],
    };
    const now = new Date(2026, 6, 23, 12).getTime();
    const dueMemory: CardMemoryState = {
      cardId: 'card-1',
      state: 'review',
      dueAt: now - 60_000,
      stability: 2,
      difficulty: 5,
      elapsedDays: 1,
      scheduledDays: 1,
      learningSteps: 0,
      repetitions: 2,
      lapses: 0,
      schedulerVersion: 'fsrs-v1',
      version: 2,
    };
    const result = aggregateReviewPlanProgress({
      bundle: transferBundle,
      now,
      memoryStates: [dueMemory],
      queue: {
        id: 'truncated-queue',
        queueDate: '2026-07-23',
        items: [],
        candidateCount: 1,
        deferredCount: 1,
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
      },
    });

    expect(
      result.stageProgress[0]?.policyEvaluations.find(
        evaluation => evaluation.gate === 'due_completion'
      )
    ).toMatchObject({
      satisfied: false,
      currentValue: 0,
      targetValue: 1,
    });
  });

  it('强化练习即使存在异常日志也不能完成正式到期门控', () => {
    const transferBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'transfer',
            scope: 'all_cards',
            minCoverage: 0,
            minMastery: 0,
            maxWeakCardRate: 1,
            minSpacedRecallCoverage: 0,
            requireRecentPassForRiskCards: false,
            provenance: 'system_policy',
          },
        },
      ],
    };
    const now = new Date(2026, 6, 23, 12).getTime();
    const dueAt = now - 60_000;
    const reinforcementAttempt: PracticeAttempt = {
      id: 'reinforcement-attempt',
      cardId: 'card-1',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'reinforcement',
      answerText: '强化回答',
      audioBindings: [],
      selfRating: 'good',
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 1,
        questionText: '问题',
        capturedAt: now - 1_000,
      },
      status: 'completed',
      startedAt: now - 1_000,
      completedAt: now,
    };
    const malformedLog: CardReviewLog = {
      id: 'reinforcement-log',
      cardId: 'card-1',
      attemptId: reinforcementAttempt.id,
      rating: 'good',
      reviewedAt: now,
      stateBefore: {
        cardId: 'card-1',
        state: 'review',
        dueAt,
        stability: 2,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 1,
        learningSteps: 0,
        repetitions: 2,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 2,
      },
      stateAfter: {
        cardId: 'card-1',
        state: 'review',
        dueAt: now + 86_400_000,
        stability: 2,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 2,
        learningSteps: 0,
        repetitions: 3,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 3,
      },
      schedulerVersion: 'fsrs-v1',
    };
    const result = aggregateReviewPlanProgress({
      bundle: transferBundle,
      now,
      memoryStates: [
        {
          ...malformedLog.stateBefore,
          dueAt,
        },
      ],
      attempts: [reinforcementAttempt],
      reviewLogs: [malformedLog],
    });

    expect(
      result.stageProgress[0]?.policyEvaluations.find(
        evaluation => evaluation.gate === 'due_completion'
      )
    ).toMatchObject({ satisfied: false, currentValue: 0 });
  });
});
