// 今日复习队列必须由计划、阶段和记忆状态确定性生成。
import { describe, expect, it } from 'vitest';
import type {
  CardMemoryState,
  ReviewPlan,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { generateDailyReviewQueue } from '../ReviewQueueService';

const buildBundle = (
  /** 计划标识。 */ planId: string,
  /** 当前版本引用的卡片标识。 */ cardIds: string[],
  /** 当前计划生命周期状态。 */ status: ReviewPlan['status'] = 'active'
): ReviewPlanVersionBundle => ({
  plan: {
    id: planId,
    status,
    currentVersionId: `${planId}-version`,
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 2,
  },
  version: {
    id: `${planId}-version`,
    planId,
    versionNumber: 1,
    title: '复习计划',
    goal: '稳定掌握',
    rationale: '真实复盘证据',
    durationDays: 14,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'ai',
    createdAt: 2,
  },
  stages: [
    {
      id: `${planId}-stage-1`,
      planVersionId: `${planId}-version`,
      order: 1,
      title: '当前阶段',
      objective: '完成现有卡复习',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'minimum_attempts', count: 1 }],
      kind: 'main',
    },
    {
      id: `${planId}-stage-2`,
      planVersionId: `${planId}-version`,
      order: 2,
      title: '后续阶段',
      objective: '稍后处理',
      focusAreas: ['清晰度'],
      successCriteria: [{ type: 'minimum_attempts', count: 1 }],
      kind: 'main',
    },
  ],
  cards: cardIds.map((cardId, index) => ({
    planVersionId: `${planId}-version`,
    stageId: index === 0 ? `${planId}-stage-1` : `${planId}-stage-2`,
    cardId,
    priority: index === 0 ? 'high' : 'medium',
    reason: '来自真实复盘',
    source: 'existing_card',
  })),
  newCardIntents: [],
});

const buildMemory = (
  /** 卡片标识。 */ cardId: string,
  /** 下次到期时间。 */ dueAt: number
): CardMemoryState => ({
  cardId,
  state: 'review',
  dueAt,
  stability: 2,
  difficulty: 5,
  elapsedDays: 1,
  scheduledDays: 2,
  learningSteps: 0,
  repetitions: 1,
  lapses: 0,
  schedulerVersion: 'fsrs-v1',
  version: 1,
});

/** 将旧测试夹具升级为新阶段策略计划，验证阶段只作为重点提示。 */
const buildPolicyBundle = (
  /** 计划标识。 */ planId: string,
  /** 当前版本的真实卡片标识。 */ cardIds: string[]
): ReviewPlanVersionBundle => {
  const base = buildBundle(planId, cardIds);
  return {
    ...base,
    stages: base.stages.map((stage, index) => ({
      ...stage,
      policy: {
        policyVersion: 'stage-policy-v1',
        template: index === 0 ? 'baseline' : 'stabilize',
        scope: 'all_cards',
        minCoverage: 1,
        minMastery: index === 0 ? 55 : 75,
        maxWeakCardRate: index === 0 ? 1 : 0.25,
        minSpacedRecallCoverage: index === 0 ? 0 : 0.6,
        requireRecentPassForRiskCards: index > 0,
        provenance: 'system_policy',
      },
    })),
  };
};

describe('generateDailyReviewQueue', () => {
  it.each([
    'generating',
    'generation_failed',
    'paused',
    'completed',
    'archived',
  ] as const)('计划状态为 %s 时不产生可执行队列', status => {
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [buildBundle('plan-status', ['card-current'], status)],
      memoryStates: [],
    });

    expect(snapshot.items).toEqual([]);
    expect(snapshot.candidateCount).toBe(0);
    expect(snapshot.deferredCount).toBe(0);
  });

  it('基线未完成时一次锁定计划内全部首次作答卡', () => {
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [buildBundle('plan-1', ['card-current', 'card-later'])],
      memoryStates: [],
    });

    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-current',
      planIds: ['plan-1'],
      reasonCodes: ['new_card', 'stage_priority'],
      memoryVersion: 0,
      availability: 'ready',
      stageIds: ['plan-1-stage-1'],
    });
    expect(snapshot.items.some(item => item.cardId === 'card-later')).toBe(
      true
    );
  });

  it('新阶段策略计划按全卡预算排队，AI 重点阶段不锁死其他未练卡', () => {
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [buildPolicyBundle('policy-plan', ['card-1', 'card-2', 'card-3'])],
      memoryStates: [],
      maximumNewCards: 2,
    });

    expect(snapshot.items.map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
    expect(snapshot.items[1]?.stageIds).toEqual(['policy-plan-stage-2']);
    expect(snapshot.deferredCount).toBe(1);
  });

  it('基线未首答时今天稍后到期的卡进入当前队列并保留排期', () => {
    const generatedAt = Date.parse('2026-07-23T08:00:00+08:00');
    const dueAt = Date.parse('2026-07-23T08:10:00+08:00');
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt,
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [
        {
          ...buildBundle('plan-1', ['card-current']),
          cards: buildBundle('plan-1', ['card-current']).cards.map(card => ({
            ...card,
            stageId: 'plan-1-stage-2',
          })),
        },
      ],
      memoryStates: [buildMemory('card-current', dueAt)],
    });

    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-current',
      reasonCodes: ['stage_priority', 'near_due'],
      availability: 'ready',
      availableAt: dueAt,
      practiceMode: 'reinforcement',
    });
  });

  it('按计划日释放当前阶段新卡，已进入 FSRS 的卡不占用后续首次练习槽位', () => {
    const base = buildBundle('plan-1', [
      'card-1',
      'card-2',
      'card-3',
      'card-4',
    ]);
    const bundle: ReviewPlanVersionBundle = {
      ...base,
      version: {
        ...base.version,
        durationDays: 2,
        dailyMinutes: 8,
        createdAt: Date.parse('2026-07-23T00:00:00+08:00'),
      },
      cards: base.cards.map(card => ({
        ...card,
        stageId: 'plan-1-stage-1',
      })),
    };
    const firstDay = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [bundle],
      memoryStates: [],
      maximumNewCards: 2,
    });
    const secondDay = generateDailyReviewQueue({
      queueDate: '2026-07-24',
      generatedAt: Date.parse('2026-07-24T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-24T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-24T23:59:59+08:00'),
      bundles: [bundle],
      memoryStates: [
        buildMemory(
          'card-1',
          Date.parse('2026-07-30T09:00:00+08:00')
        ),
        buildMemory(
          'card-2',
          Date.parse('2026-07-30T09:00:00+08:00')
        ),
      ],
      maximumNewCards: 2,
    });

    expect(firstDay.items.map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
    expect(secondDay.items.map(item => item.cardId)).toEqual([
      'card-3',
      'card-4',
      'card-1',
      'card-2',
    ]);
  });

  it('正式到期任务先占用每日预算，剩余预算才用于首次引入', () => {
    const base = buildBundle('plan-1', [
      'card-due',
      'card-new-1',
      'card-new-2',
    ]);
    const bundle: ReviewPlanVersionBundle = {
      ...base,
      version: { ...base.version, dailyMinutes: 8 },
      cards: base.cards.map(card => ({
        ...card,
        stageId: 'plan-1-stage-1',
      })),
    };
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [bundle],
      memoryStates: [
        buildMemory(
          'card-due',
          Date.parse('2026-07-22T09:00:00+08:00')
        ),
      ],
      maximumNewCards: 3,
    });

    expect(snapshot.items.map(item => item.cardId)).toEqual([
      'card-due',
      'card-new-1',
    ]);
    expect(snapshot.deferredCount).toBe(1);
  });

  it('跨计划按卡片去重并优先排列逾期卡', () => {
    const first = buildBundle('plan-1', ['shared-card']);
    const second = buildBundle('plan-2', ['shared-card']);
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [first, second],
      memoryStates: [
        buildMemory(
          'shared-card',
          Date.parse('2026-07-22T12:00:00+08:00')
        ),
      ],
    });

    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]).toMatchObject({
      cardId: 'shared-card',
      planIds: ['plan-1', 'plan-2'],
      reasonCodes: ['overdue', 'stage_priority'],
      rank: 1,
    });
  });

  it('计划创建前的旧练习不会抑制当前版本首次入队', () => {
    const bundle = buildBundle('plan-1', ['card-new']);
    const oldAttempt = {
      id: 'old-attempt',
      cardId: 'card-new',
      planId: 'other-plan',
      planVersionId: 'other-version',
      answerText: '旧计划回答',
      audioBindings: [],
      selfRating: 'good' as const,
      cardSnapshot: {
        cardId: 'card-new',
        contentVersion: 1,
        questionText: '题目',
        capturedAt: 1,
      },
      status: 'completed' as const,
      startedAt: 1,
      completedAt: 1,
    };
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [bundle],
      attempts: [oldAttempt],
      memoryStates: [],
    });

    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-new',
      reasonCodes: ['new_card', 'stage_priority'],
      availability: 'ready',
    });
  });

  it('显式记录受每日上限顺延的候选卡数', () => {
    const bundle = buildBundle('plan-1', ['card-1', 'card-2', 'card-3']);
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [
        {
          ...bundle,
          cards: bundle.cards.map(card => ({
            ...card,
            stageId: 'plan-1-stage-1',
          })),
        },
      ],
      memoryStates: [],
      maximumNewCards: 3,
      maximumCards: 2,
    });

    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.candidateCount).toBe(3);
    expect(snapshot.deferredCount).toBe(1);
  });

  it('已练过的高风险到期卡保留风险重点原因，但不绕过 FSRS 提前入队', () => {
    const bundle = buildPolicyBundle('risk-plan', ['card-risk']);
    const generatedAt = Date.parse('2026-07-23T08:00:00+08:00');
    const review = {
      version: 2 as const,
      status: 'ready' as const,
      intent: '验证能力',
      expectedCapabilities: ['能力'],
      reviewFocus: '补足证据',
      inputCompleteness: 'with_candidate_answer' as const,
      inputHash: 'risk-hash',
      scoreProfile: {
        rubricVersion: 1 as const,
        dimensions: {
          relevance: { score: 40 },
          reliability: { score: 40 },
          coverage: { score: 40 },
          substantiation: { score: 40 },
          clarity: { score: 40 },
        },
        contributions: {
          relevance: 8,
          reliability: 8,
          coverage: 8,
          substantiation: 8,
          clarity: 8,
        },
        totalScore: 40,
        scoreBand: 'critical' as const,
      },
    };
    const attempt = {
      id: 'risk-attempt',
      cardId: 'card-risk',
      planId: 'risk-plan',
      planVersionId: 'risk-plan-version',
      answerText: '回答',
      audioBindings: [],
      selfRating: 'again' as const,
      cardSnapshot: {
        cardId: 'card-risk',
        contentVersion: 1,
        questionText: '风险题',
        capturedAt: 10,
      },
      status: 'completed' as const,
      startedAt: 10,
      completedAt: 20,
    };
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt,
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [bundle],
      attempts: [attempt],
      reviewsByAttemptId: { 'risk-attempt': review },
      memoryStates: [
        buildMemory('card-risk', Date.parse('2026-07-23T07:50:00+08:00')),
      ],
    });

    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-risk',
      reasonCodes: ['due', 'stage_priority'],
    });
  });

  it('未练过的高优先级卡同时保留新卡和阶段重点原因', () => {
    const bundle = buildPolicyBundle('focus-plan', ['card-focus']);
    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-23',
      generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      bundles: [bundle],
      memoryStates: [],
    });

    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-focus',
      reasonCodes: ['new_card', 'stage_priority'],
    });
  });
});
