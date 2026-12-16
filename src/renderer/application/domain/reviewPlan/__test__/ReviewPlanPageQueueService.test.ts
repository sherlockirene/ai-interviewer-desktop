// 页面只能从当前可立即执行的稳定队列继续复习。
import { describe, expect, it, vi } from 'vitest';
import type {
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanExamResult,
} from 'shared/review-plan/types';
import { compileReviewPlanStagePolicies } from '../ReviewPlanStagePolicyCompiler';
import { calculateReviewPlanRecommendationSchedule } from '../ReviewPlanRecommendationSchedule';
import {
  getActionableQueueCardIds,
  loadReviewPlanPageQueue,
  mergeDailyQueueSnapshots,
} from '../ReviewPlanPageQueueService';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';

const queue: DailyQueueSnapshot = {
  id: 'review-queue:2026-07-23',
  queueDate: '2026-07-23',
  generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
  ruleVersion: 'review-queue-v1',
  items: [
    {
      id: 'later-card',
      queueDate: '2026-07-23',
      cardId: 'card-1',
      planIds: ['plan-1'],
      stageIds: ['stage-1'],
      reasonCodes: ['near_due'],
      availability: 'later',
      availableAt: Date.parse('2026-07-23T08:10:00+08:00'),
      rank: 1,
      estimatedMinutes: 4,
      memoryVersion: 1,
      ruleVersion: 'review-queue-v1',
    },
    {
      id: 'ready-card-2',
      queueDate: '2026-07-23',
      cardId: 'card-2',
      planIds: ['plan-1'],
      stageIds: ['stage-2'],
      reasonCodes: ['stage_priority'],
      availability: 'ready',
      rank: 2,
      estimatedMinutes: 4,
      memoryVersion: 0,
      ruleVersion: 'review-queue-v1',
    },
    {
      id: 'ready-card-3',
      queueDate: '2026-07-23',
      cardId: 'card-3',
      planIds: ['plan-1'],
      stageIds: ['stage-3'],
      reasonCodes: ['stage_priority'],
      availability: 'ready',
      rank: 3,
      estimatedMinutes: 4,
      memoryVersion: 0,
      ruleVersion: 'review-queue-v1',
    },
  ],
};

const createRealCreationBundle = (): ReviewPlanVersionBundle => {
  const cardCount = 30;
  const planId = 'created-and-reloaded';
  const versionId = `${planId}-version`;
  const createdAt = Date.parse('2026-08-19T00:00:00+08:00');
  const cardIds = Array.from({ length: cardCount }, (_, index) => `card-${index + 1}`);
  const schedule = calculateReviewPlanRecommendationSchedule({
    startAt: createdAt,
    durationDays: 21,
    cardIds,
  });
  const compiled = compileReviewPlanStagePolicies({
    cardCount,
    durationDays: 21,
    dailyMinutes: schedule.dailyMinutes,
    intensity: 'standard',
  });
  const templates = ['baseline', 'stabilize', 'transfer'] as const;
  return {
    plan: {
      id: planId,
      status: 'active',
      currentVersionId: versionId,
      graphSchemaVersion: 1,
      createdAt,
      updatedAt: createdAt,
    },
    version: {
      id: versionId,
      planId,
      versionNumber: 1,
      title: '创建后重载计划',
      goal: '验证创建后的完整队列',
      rationale: '使用真实创建策略和建议排期',
      durationDays: 21,
      dailyMinutes: schedule.dailyMinutes,
      intensity: 'standard',
      successCriteria: [{ type: 'card_coverage', rate: 1 }],
      createdBy: 'ai',
      createdAt,
    },
    stages: templates.map((template, index) => ({
      id: `${versionId}-${template}`,
      planVersionId: versionId,
      order: index + 1,
      title:
        template === 'baseline'
          ? '基线摸底'
          : template === 'stabilize'
            ? '重点强化'
            : '模拟考试',
      objective: '完成当前阶段目标',
      focusAreas: [],
      successCriteria: [],
      kind: 'main' as const,
      policy: compiled.stages[index]?.policy,
    })),
    cards: cardIds.map((cardId, index) => ({
      planVersionId: versionId,
      stageId: `${versionId}-baseline`,
      cardId,
      priority: index < 2 ? 'high' as const : 'medium' as const,
      reason: '创建计划时纳入',
      source: 'existing_card' as const,
    })),
    newCardIntents: [],
  };
};

describe('getActionableQueueCardIds', () => {
  it('重新进入时跳过稍后到期卡并从第一张可立即练习卡继续', () => {
    expect(getActionableQueueCardIds(queue, 'plan-1')).toEqual([
      'card-2',
      'card-3',
    ]);
  });
});

describe('mergeDailyQueueSnapshots', () => {
  it('刷新记忆状态时保留当天既有卡片顺序，并把新卡追加到末尾', () => {
    const generated: DailyQueueSnapshot = {
      ...queue,
      generatedAt: Date.parse('2026-07-23T08:05:00+08:00'),
      candidateCount: 6,
      deferredCount: 2,
      items: [
        {
          ...queue.items[2],
          availability: 'ready',
          reasonCodes: ['new_card'],
          rank: 1,
        },
        {
          ...queue.items[0],
          availability: 'later',
          memoryVersion: 2,
          rank: 2,
        },
        {
          ...queue.items[1],
          rank: 3,
        },
        {
          ...queue.items[1],
          id: 'ready-card-4',
          cardId: 'card-4',
          rank: 4,
        },
      ],
    };

    const merged = mergeDailyQueueSnapshots(queue, generated);

    expect(merged.items.map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
      'card-3',
      'card-4',
    ]);
    expect(merged.items.map(item => item.rank)).toEqual([1, 2, 3, 4]);
    expect(merged.items[0]).toMatchObject({
      availability: 'later',
      memoryVersion: 2,
    });
    expect(merged).toMatchObject({ candidateCount: 6, deferredCount: 2 });
  });

  it('刷新阶段状态时仍保留已展示的后续排期，直到 availableAt 到达', () => {
    const availableAt = Date.parse('2026-07-25T09:00:00+08:00');
    const current: DailyQueueSnapshot = {
      ...queue,
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      items: [
        {
          ...queue.items[0]!,
          reasonCodes: ['scheduled'],
          availability: 'later',
          availableAt,
        },
      ],
    };
    const generated: DailyQueueSnapshot = {
      ...current,
      generatedAt: Date.parse('2026-07-23T08:05:00+08:00'),
      items: [
        {
          ...current.items[0]!,
          reasonCodes: ['stage_priority', 'scheduled'],
          availability: 'ready',
        },
      ],
    };

    expect(mergeDailyQueueSnapshots(current, generated).items[0]).toMatchObject({
      availability: 'later',
      availableAt,
    });
  });

  it('考试失败确认的阶段卡可以从旧后续排期回到当前复习', () => {
    const availableAt = Date.parse('2026-07-25T09:00:00+08:00');
    const current: DailyQueueSnapshot = {
      ...queue,
      items: [
        {
          ...queue.items[0]!,
          reasonCodes: ['scheduled'],
          availability: 'later',
          availableAt,
        },
      ],
    };
    const generated: DailyQueueSnapshot = {
      ...current,
      generatedAt: Date.parse('2026-07-23T08:05:00+08:00'),
      items: [
        {
          ...current.items[0]!,
          reasonCodes: ['exam_failed', 'stage_priority', 'scheduled'] as never,
          availability: 'ready',
          recommendation: { kind: 'today', dayIndex: 1 },
        },
      ],
    };

    expect(mergeDailyQueueSnapshots(current, generated).items[0]).toMatchObject({
      availability: 'ready',
      availableAt,
    });
  });

  it('当前阶段已接管的补强卡可以从旧后续排期回到当前复习', () => {
    const availableAt = Date.parse('2026-07-25T09:00:00+08:00');
    const current: DailyQueueSnapshot = {
      ...queue,
      items: [
        {
          ...queue.items[0]!,
          reasonCodes: ['scheduled'],
          availability: 'later',
          availableAt,
        },
      ],
    };
    const generated: DailyQueueSnapshot = {
      ...current,
      generatedAt: Date.parse('2026-07-23T08:05:00+08:00'),
      items: [
        {
          ...current.items[0]!,
          reasonCodes: ['stage_priority', 'scheduled'],
          availability: 'ready',
          recommendation: { kind: 'today', dayIndex: 1 },
        },
      ],
    };

    expect(mergeDailyQueueSnapshots(current, generated).items[0]).toMatchObject({
      availability: 'ready',
      availableAt,
    });
  });
});

describe('loadReviewPlanPageQueue', () => {
  it('创建后首次加载与重新加载都保留全卡队列和来源标签', async () => {
    const bundle = createRealCreationBundle();
    let persistedQueue: DailyQueueSnapshot | null = null;
    const saveDailyQueueSnapshot = vi.fn(async (snapshot: DailyQueueSnapshot) => {
      persistedQueue = snapshot;
      return snapshot;
    });
    const facade = {
      listCardMemoryStates: vi.fn(async () => []),
      getDailyQueueSnapshot: vi.fn(async () => persistedQueue),
      saveDailyQueueSnapshot,
      getPracticeCard: vi.fn(async (cardId: string) => ({
        cardId,
        contentVersion: 1,
        questionText: `${cardId} 题目`,
        capturedAt: 1,
      })),
    } as unknown as ReviewPlanFacade;
    const now = Date.parse('2026-08-20T09:00:00+08:00');

    const firstLoad = await loadReviewPlanPageQueue(
      facade,
      [bundle],
      now
    );
    const secondLoad = await loadReviewPlanPageQueue(
      facade,
      [bundle],
      now
    );

    expect(firstLoad.queue.items).toHaveLength(30);
    expect(new Set(firstLoad.queue.items.map(item => item.cardId))).toEqual(
      new Set(bundle.cards.map(card => card.cardId))
    );
    expect(firstLoad.queue.items.every(item => item.availability === 'ready')).toBe(
      true
    );
    expect(firstLoad.queue.items.every(item =>
      item.reasonCodes.includes('new_card') &&
      item.reasonCodes.includes('stage_priority') &&
      item.practiceMode === 'scheduled'
    )).toBe(true);
    expect(secondLoad.queue.items).toEqual(firstLoad.queue.items);
    expect(saveDailyQueueSnapshot).toHaveBeenCalledOnce();
  });

  it('建议日变化时刷新旧快照中的建议标签', async () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-recommendation',
        status: 'active',
        currentVersionId: 'version-recommendation',
        graphSchemaVersion: 1,
        createdAt: Date.parse('2026-07-23T08:00:00+08:00'),
        updatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      },
      version: {
        id: 'version-recommendation',
        planId: 'plan-recommendation',
        versionNumber: 1,
        title: '建议标签计划',
        goal: '目标',
        rationale: '依据',
        durationDays: 3,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'ai',
        createdAt: Date.parse('2026-07-23T08:00:00+08:00'),
      },
      stages: [
        {
          id: 'stage-recommendation',
          planVersionId: 'version-recommendation',
          order: 1,
          title: '基线摸底',
          objective: '完成首次作答',
          focusAreas: [],
          successCriteria: [],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-recommendation',
          stageId: 'stage-recommendation',
          cardId: 'card-recommendation',
          priority: 'medium',
          reason: '首轮摸底',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const staleQueue: DailyQueueSnapshot = {
      id: 'review-queue:2026-07-23',
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      ruleVersion: 'review-queue-v1',
      candidateCount: 1,
      deferredCount: 0,
      items: [
        {
          id: '2026-07-23:card-recommendation',
          queueDate: '2026-07-23',
          cardId: 'card-recommendation',
          planIds: ['plan-recommendation'],
          stageIds: ['stage-recommendation'],
          reasonCodes: ['new_card', 'stage_priority'],
          availability: 'ready',
          rank: 1,
          estimatedMinutes: 4,
          recommendation: { kind: 'ahead', dayIndex: 2 },
          practiceMode: 'scheduled',
          memoryVersion: 0,
          ruleVersion: 'review-queue-v1',
        },
      ],
    };
    const saveDailyQueueSnapshot = vi.fn(async (snapshot: DailyQueueSnapshot) =>
      snapshot
    );
    const facade = {
      listCardMemoryStates: async () => [],
      getDailyQueueSnapshot: async () => staleQueue,
      saveDailyQueueSnapshot,
      getPracticeCard: async () => ({
        cardId: 'card-recommendation',
        contentVersion: 1,
        questionText: '建议标签题',
        capturedAt: 1,
      }),
    } as unknown as ReviewPlanFacade;

    const result = await loadReviewPlanPageQueue(
      facade,
      [bundle],
      Date.parse('2026-07-23T08:00:00+08:00')
    );

    expect(saveDailyQueueSnapshot).toHaveBeenCalledOnce();
    expect(result.queue.items[0]?.recommendation).toEqual({
      kind: 'today',
      dayIndex: 1,
    });
  });

  it('加载计划全部卡片标题，包括未进入今日队列的锁定阶段卡片', async () => {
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
        title: '计划',
        goal: '目标',
        rationale: '依据',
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
          title: '当前阶段',
          objective: '先练',
          focusAreas: [],
          successCriteria: [],
          kind: 'main',
        },
        {
          id: 'stage-2',
          planVersionId: 'version-1',
          order: 2,
          title: '锁定阶段',
          objective: '后练',
          focusAreas: [],
          successCriteria: [],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-1',
          stageId: 'stage-1',
          cardId: 'card-current',
          priority: 'high',
          reason: '当前重点',
          source: 'existing_card',
        },
        {
          planVersionId: 'version-1',
          stageId: 'stage-2',
          cardId: 'card-locked',
          priority: 'medium',
          reason: '后续重点',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const requestedCardIds: string[] = [];
    const facade = {
      listCardMemoryStates: async () => [],
      getDailyQueueSnapshot: async () => null,
      saveDailyQueueSnapshot: async (snapshot: DailyQueueSnapshot) => snapshot,
      getPracticeCard: async (cardId: string) => {
        requestedCardIds.push(cardId);
        return {
          cardId,
          contentVersion: 1,
          questionText: cardId === 'card-current' ? '当前题' : '锁定题',
          capturedAt: 1,
        };
      },
    } as unknown as ReviewPlanFacade;

    const result = await loadReviewPlanPageQueue(
      facade,
      [bundle],
      Date.parse('2026-07-23T08:00:00+08:00'),
      {
        attempts: [],
        reviewsByAttemptId: {},
        memoryStates: [
          {
            cardId: 'card-locked',
            state: 'review',
            dueAt: Date.parse('2026-08-02T08:00:00+08:00'),
            stability: 2,
            difficulty: 5,
            elapsedDays: 1,
            scheduledDays: 10,
            learningSteps: 0,
            repetitions: 1,
            lapses: 0,
            schedulerVersion: 'fsrs-v1',
            version: 1,
          },
        ],
        reviewLogs: [],
        examResultsByPlanId: { 'plan-1': [] },
      }
    );

    expect(requestedCardIds).toEqual(['card-current', 'card-locked']);
    expect(result.cardTitles).toEqual({
      'card-current': '当前题',
      'card-locked': '锁定题',
    });
  });

  it('把考试历史传入队列评估，失败后只生成补强卡而不误进考试空队列', async () => {
    const baseStages: ReviewPlanVersionBundle['stages'] = [
      {
        id: 'stage-1',
        planVersionId: 'version-1',
        order: 1,
        title: '基线摸底',
        objective: '完成首次作答',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
      },
      {
        id: 'stage-2',
        planVersionId: 'version-1',
        order: 2,
        title: '重点强化',
        objective: '满足强化条件',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
      },
    ];
    const baseBundle: ReviewPlanVersionBundle = {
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
        title: '计划',
        goal: '目标',
        rationale: '依据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'ai',
        createdAt: 1,
      },
      stages: baseStages,
      cards: [
        {
          planVersionId: 'version-1',
          stageId: 'stage-1',
          cardId: 'card-current',
          priority: 'high',
          reason: '当前重点',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const examStage: ReviewPlanVersionBundle['stages'][number] = {
      ...baseStages[1],
      id: 'stage-exam',
      title: '模拟考试',
      policy: {
        policyVersion: 'stage-policy-v1',
        template: 'transfer' as const,
        scope: 'all_cards' as const,
        minCoverage: 1,
        minMastery: 0,
        maxWeakCardRate: 1,
        minSpacedRecallCoverage: 0,
        requireRecentPassForRiskCards: false,
        provenance: 'system_policy' as const,
      },
    };
    const focusStage: ReviewPlanVersionBundle['stages'][number] = {
      ...baseStages[1],
      policy: {
        policyVersion: 'stage-policy-v1',
        template: 'stabilize',
        scope: 'all_cards',
        minCoverage: 1,
        minMastery: 0,
        maxWeakCardRate: 1,
        minSpacedRecallCoverage: 0,
        requireRecentPassForRiskCards: false,
        provenance: 'system_policy',
      },
    };
    const trainingBundle: ReviewPlanVersionBundle = {
      ...baseBundle,
      stages: [baseStages[0], focusStage, examStage],
    };
    const attempt: PracticeAttempt = {
      id: 'attempt-current',
      cardId: 'card-current',
      planId: 'plan-1',
      planVersionId: 'version-1',
      audioBindings: [],
      answerText: '当前题回答',
      cardSnapshot: {
        cardId: 'card-current',
        contentVersion: 1,
        questionText: '当前题',
        capturedAt: 1,
      },
      status: 'completed',
      selfRating: 'good',
      startedAt: 1,
      completedAt: 2,
    };
    const failedExam: ReviewPlanExamResult = {
      id: 'exam-1',
      attemptedCardIds: ['card-current'],
      passedCardIds: [],
      failedCardIds: ['card-current'],
      passRate: 0,
      minimumPassRate: 0.8,
      passed: false,
      completedAt: 3,
    };
    const facade = {
      listCardMemoryStates: async () => [
        {
          cardId: 'card-current',
          state: 'review',
          dueAt: Date.parse('2026-07-22T08:00:00+08:00'),
          stability: 1,
          difficulty: 5,
          elapsedDays: 1,
          scheduledDays: 1,
          learningSteps: 0,
          repetitions: 1,
          lapses: 0,
          schedulerVersion: 'fsrs-v1',
          version: 1,
        },
      ],
      getDailyQueueSnapshot: async () => null,
      saveDailyQueueSnapshot: async (snapshot: DailyQueueSnapshot) => snapshot,
      getPracticeCard: async () => ({
        cardId: 'card-current',
        contentVersion: 1,
        questionText: '当前题',
        capturedAt: 1,
      }),
    } as unknown as ReviewPlanFacade;

    const withoutExamHistory = await loadReviewPlanPageQueue(
      facade,
      [trainingBundle],
      Date.parse('2026-07-23T08:00:00+08:00'),
      {
        attempts: [attempt],
        reviewsByAttemptId: {
          'attempt-current': {
            status: 'ready',
            scoreProfile: { totalScore: 88 },
          } as CardReviewMetadata,
        },
        memoryStates: await facade.listCardMemoryStates([]),
        reviewLogs: [],
        examResultsByPlanId: { 'plan-1': [] },
      }
    );
    expect(withoutExamHistory.queue.items.map(item => item.cardId)).toEqual([
      'card-current',
    ]);

    const result = await loadReviewPlanPageQueue(
      facade,
      [trainingBundle],
      Date.parse('2026-07-23T08:00:00+08:00'),
      {
        attempts: [attempt],
        reviewsByAttemptId: {
          'attempt-current': {
            status: 'ready',
            scoreProfile: { totalScore: 88 },
          } as CardReviewMetadata,
        },
        memoryStates: await facade.listCardMemoryStates([]),
        reviewLogs: [],
        examResultsByPlanId: { 'plan-1': [failedExam] },
      }
    );

    expect(result.queue.items.map(item => item.cardId)).toEqual([
      'card-current',
    ]);
  });
});
