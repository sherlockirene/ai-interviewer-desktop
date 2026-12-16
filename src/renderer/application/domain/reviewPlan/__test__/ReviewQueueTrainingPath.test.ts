// 训练路径与 FSRS 队列来源必须互斥、去重，并把考试动作留在路径模型中。
import { describe, expect, it } from 'vitest';
import type {
  CardMemoryState,
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { generateDailyReviewQueue } from '../ReviewQueueService';
import { settleReviewPlanExam } from '../ReviewPlanTrainingPath';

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

const buildAttempt = (
  /** 练习记录标识。 */ id: string,
  /** 被练习的卡片标识。 */ cardId: string,
  /** 完成态时间。 */ completedAt: number,
  /** 用户最终自评。 */ selfRating: PracticeAttempt['selfRating'] = 'good'
): PracticeAttempt => ({
  id,
  cardId,
  planId: 'plan-1',
  planVersionId: 'plan-1-version',
  answerText: `${cardId} 的有效回答`,
  audioBindings: [],
  selfRating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `${cardId} 的问题`,
    capturedAt: completedAt - 1,
  },
  status: 'completed',
  startedAt: completedAt - 1,
  completedAt,
});

const addExamStage = (bundle: ReviewPlanVersionBundle): ReviewPlanVersionBundle => ({
  ...bundle,
  stages: [
    ...bundle.stages,
    {
      ...bundle.stages[1]!,
      id: `${bundle.plan.id}-stage-3`,
      order: 3,
      policy: {
        policyVersion: 'stage-policy-v1',
        template: 'transfer',
        scope: 'all_cards',
        minCoverage: 1,
        minMastery: 0,
        maxWeakCardRate: 1,
        minSpacedRecallCoverage: 0,
        requireRecentPassForRiskCards: false,
        provenance: 'system_policy',
      },
    },
  ],
});

const queueInput = (
  bundles: ReviewPlanVersionBundle[],
  overrides: Partial<Parameters<typeof generateDailyReviewQueue>[0]> = {}
) =>
  generateDailyReviewQueue({
    queueDate: '2026-07-23',
    generatedAt: Date.parse('2026-07-23T08:00:00+08:00'),
    dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
    dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
    bundles,
    memoryStates: [],
    ...overrides,
  });

describe('generateDailyReviewQueue 训练路径分支', () => {
  it('基线首日释放全部卡片，但只给当天建议卡标记建议今日完成', () => {
    const base = buildBundle(
      'baseline-recommendation',
      Array.from({ length: 30 }, (_, index) => `card-${index + 1}`)
    );
    const snapshot = queueInput([
      {
        ...base,
        version: {
          ...base.version,
          durationDays: 7,
          createdAt: Date.parse('2026-07-23T00:00:00+08:00'),
        },
      },
    ]);

    expect(snapshot.items).toHaveLength(30);
    expect(snapshot.items.every(item => item.availability === 'ready')).toBe(
      true
    );
    expect(
      snapshot.items.filter(item => item.recommendation?.kind === 'today')
    ).toHaveLength(8);
    expect(
      snapshot.items.filter(item => item.recommendation?.kind === 'ahead')
    ).toHaveLength(22);
    expect(snapshot.items.slice(0, 8).every(item => item.recommendation?.kind === 'today')).toBe(
      true
    );
  });

  it('基线摸底首次会话一次释放全部尚未作答的计划卡', () => {
    const snapshot = queueInput([
      buildBundle('baseline-all-cards', [
        'card-1',
        'card-2',
        'card-3',
        'card-4',
        'card-5',
      ]),
    ]);

    expect(snapshot.items.map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
      'card-3',
      'card-4',
      'card-5',
    ]);
    expect(snapshot.items.every(item => item.availability === 'ready')).toBe(
      true
    );
  });

  it('基线首次作答应进入正式复习以初始化 FSRS 记忆', () => {
    const snapshot = queueInput([
      buildBundle('baseline-initializes-fsrs', ['card-1', 'card-2']),
    ]);

    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.items.map(item => item.practiceMode)).toEqual([
      'scheduled',
      'scheduled',
    ]);
  });

  it('重点强化按计划剩余天数标记建议卡，但仍允许提前复习全部补强卡', () => {
    const base = addExamStage(
      buildBundle(
        'focus-recommendation',
        Array.from({ length: 15 }, (_, index) => `card-${index + 1}`)
      )
    );
    const snapshot = queueInput(
      [
        {
          ...base,
          version: {
            ...base.version,
            durationDays: 5,
            createdAt: Date.parse('2026-07-21T00:00:00+08:00'),
          },
        },
      ],
      {
        attempts: base.cards.map((card, index) => ({
          ...buildAttempt(
            `baseline-${index}`,
            card.cardId,
            Date.parse('2026-07-21T08:00:00+08:00') + index * 60_000,
            'again'
          ),
          planId: base.plan.id,
          planVersionId: base.version.id,
        })),
      }
    );

    expect(snapshot.items).toHaveLength(15);
    expect(
      snapshot.items.filter(item => item.recommendation?.kind === 'today')
    ).toHaveLength(5);
    expect(
      snapshot.items.filter(item => item.recommendation?.kind === 'ahead')
    ).toHaveLength(10);
    expect(snapshot.items.every(item => item.availability === 'ready')).toBe(
      true
    );
  });

  it.each([
    {
      label: '提前完成',
      dayStartsAt: Date.parse('2026-07-21T00:00:00+08:00'),
      generatedAt: Date.parse('2026-07-21T08:00:00+08:00'),
      expectedTodayCount: 3,
    },
    {
      label: '延后完成',
      dayStartsAt: Date.parse('2026-07-28T00:00:00+08:00'),
      generatedAt: Date.parse('2026-07-28T08:00:00+08:00'),
      expectedTodayCount: 15,
    },
  ])(
    '重点强化在$label时按实际剩余天数重新计算建议量',
    ({ dayStartsAt, generatedAt, expectedTodayCount }) => {
      const base = addExamStage(
        buildBundle(
          'focus-recommendation-timing',
          Array.from({ length: 15 }, (_, index) => `card-${index + 1}`)
        )
      );
      const snapshot = queueInput(
        [
          {
            ...base,
            version: {
              ...base.version,
              durationDays: 5,
              createdAt: Date.parse('2026-07-21T00:00:00+08:00'),
            },
          },
        ],
        {
          dayStartsAt,
          generatedAt,
          attempts: base.cards.map((card, index) => ({
            ...buildAttempt(
              `baseline-timing-${index}`,
              card.cardId,
              Date.parse('2026-07-21T08:00:00+08:00') + index * 60_000,
              'again'
            ),
            planId: base.plan.id,
            planVersionId: base.version.id,
          })),
        }
      );

      expect(snapshot.items).toHaveLength(15);
      expect(
        snapshot.items.filter(item => item.recommendation?.kind === 'today')
      ).toHaveLength(expectedTodayCount);
    }
  );

  it('FSRS 已到期且仍需当前阶段时合并正式到期与阶段来源', () => {
    const snapshot = queueInput([buildBundle('stage-due', ['card-stage'])], {
      memoryStates: [
        buildMemory('card-stage', Date.parse('2026-07-22T09:00:00+08:00')),
      ],
    });

    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-stage',
      reasonCodes: ['overdue', 'stage_priority'],
      availability: 'ready',
      practiceMode: 'scheduled',
    });
  });

  it('FSRS 尚未到期但仍需当前阶段时进入当前队列并保留排期时间', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput([buildBundle('stage-pending', ['card-stage'])], {
      memoryStates: [buildMemory('card-stage', dueAt)],
    });

    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]).toMatchObject({
      cardId: 'card-stage',
      reasonCodes: ['stage_priority', 'scheduled'],
      availability: 'ready',
      availableAt: dueAt,
      practiceMode: 'reinforcement',
    });
  });

  it('不属于当前阶段的正式未来卡只在 FSRS 到期后转入现在复习', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const base = addExamStage(
      buildBundle('stage-pending-boundary', ['card-stage', 'card-later'])
    );
    const bundle: ReviewPlanVersionBundle = {
      ...base,
      cards: base.cards.map((card, index) => ({
        ...card,
        stageId: index === 0 ? 'stage-pending-boundary-stage-1' : 'stage-pending-boundary-stage-3',
      })),
    };
    const attempts = [
      buildAttempt('baseline-stage', 'card-stage', 10),
      buildAttempt('baseline-later', 'card-later', 11),
      buildAttempt('focus-stage', 'card-stage', 20, 'again'),
      buildAttempt('focus-later', 'card-later', 21, 'good'),
    ];
    const beforeDue = queueInput([bundle], {
      generatedAt: Date.parse('2026-07-25T08:59:59+08:00'),
      attempts,
      memoryStates: [buildMemory('card-later', dueAt)],
    });
    const atDue = queueInput([bundle], {
      generatedAt: dueAt,
      attempts,
      memoryStates: [buildMemory('card-later', dueAt)],
    });

    expect(beforeDue.items.find(item => item.cardId === 'card-later')?.availability).toBe('later');
    expect(atDue.items.find(item => item.cardId === 'card-later')?.availability).toBe('ready');
  });

  it('FSRS 已到期但不属于当前阶段时只保留正式到期来源', () => {
    const base = addExamStage(
      buildBundle('formal-only', ['card-current', 'card-later'])
    );
    const bundle: ReviewPlanVersionBundle = {
      ...base,
      cards: base.cards.map((card, index) => ({
        ...card,
        stageId:
          index === 0
            ? 'formal-only-stage-2'
            : 'formal-only-stage-3',
      })),
    };
    const snapshot = queueInput([bundle], {
      attempts: [
        buildAttempt('baseline-current', 'card-current', 10, 'again'),
        buildAttempt('baseline-later', 'card-later', 11, 'good'),
        buildAttempt('focus-current', 'card-current', 20, 'again'),
      ],
      memoryStates: [
        buildMemory('card-later', Date.parse('2026-07-22T09:00:00+08:00')),
      ],
    });

    expect(snapshot.items.find(item => item.cardId === 'card-later')).toMatchObject({
      reasonCodes: ['overdue'],
      availability: 'ready',
      practiceMode: 'scheduled',
    });
  });

  it('重点强化解锁考试时仍保留 FSRS 后续排期，不让考试动作清空队列', () => {
    const bundle = addExamStage(
      buildBundle('exam-later', ['card-1', 'card-2', 'card-3'])
    );
    const attempts = [
      buildAttempt('baseline-1', 'card-1', 10),
      buildAttempt('baseline-2', 'card-2', 11),
      buildAttempt('baseline-3', 'card-3', 12),
      buildAttempt('focus-1', 'card-1', 20),
      buildAttempt('focus-2', 'card-2', 21),
      buildAttempt('focus-3', 'card-3', 22),
    ];
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput([bundle], {
      attempts,
      memoryStates: [buildMemory('card-1', dueAt), buildMemory('card-2', dueAt)],
    });

    expect(snapshot.items.map(item => item.cardId)).toEqual(['card-1', 'card-2']);
    expect(snapshot.candidateCount).toBe(2);
    expect(new Set(snapshot.items.map(item => item.cardId)).size).toBe(2);
    expect(snapshot.items.every(item => item.availability === 'later')).toBe(true);
    expect(snapshot.items).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        reasonCodes: ['scheduled'],
        availableAt: dueAt,
      }),
      expect.objectContaining({
        cardId: 'card-2',
        reasonCodes: ['scheduled'],
        availableAt: dueAt,
      }),
    ]);
  });

  it('训练路径完成后仍保留 FSRS 后续排期', () => {
    const bundle = addExamStage(
      buildBundle('completed-later', ['card-1', 'card-2'])
    );
    const attempts = [
      buildAttempt('baseline-1', 'card-1', 10),
      buildAttempt('baseline-2', 'card-2', 11),
      buildAttempt('focus-1', 'card-1', 20),
      buildAttempt('focus-2', 'card-2', 21),
    ];
    const examResult = settleReviewPlanExam({
      examId: 'exam-completed',
      completedAt: 30,
      examCardIds: ['card-1', 'card-2'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: true },
      ],
    });
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput([bundle], {
      attempts,
      examResultsByPlanId: { 'completed-later': [examResult] },
      memoryStates: [buildMemory('card-1', dueAt), buildMemory('card-2', dueAt)],
    });

    expect(snapshot.items.map(item => item.cardId)).toEqual(['card-1', 'card-2']);
    expect(snapshot.items.every(item => item.availability === 'later')).toBe(true);
  });

  it('考试作答不遮蔽同日正式到期卡，FSRS 到期仍保留当前入口', () => {
    const bundle = addExamStage(
      buildBundle('exam-does-not-hide-due', ['card-1'])
    );
    const now = Date.parse('2026-07-23T08:00:00+08:00');
    const attempts = [
      buildAttempt('baseline', 'card-1', 10),
      buildAttempt('focus', 'card-1', 20),
      {
        ...buildAttempt('exam-today', 'card-1', now),
        practiceMode: 'exam' as const,
      },
    ];
    const snapshot = queueInput([bundle], {
      generatedAt: now,
      dayStartsAt: Date.parse('2026-07-23T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-23T23:59:59+08:00'),
      attempts,
      memoryStates: [buildMemory('card-1', now - 1)],
      examResultsByPlanId: {
        'exam-does-not-hide-due': [
          settleReviewPlanExam({
            examId: 'exam-passed',
            completedAt: now,
            examCardIds: ['card-1'],
            highPriorityCardIds: ['card-1'],
            results: [{ cardId: 'card-1', passed: true }],
          }),
        ],
      },
    });

    expect(snapshot.items).toMatchObject([
      expect.objectContaining({
        cardId: 'card-1',
        availability: 'ready',
        reasonCodes: ['due'],
      }),
    ]);
  });

  it('基线未首答时已有未来 FSRS 记忆的卡也进入当前队列', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput([buildBundle('future-formal', ['card-current', 'card-later'])], {
      memoryStates: [buildMemory('card-later', dueAt)],
    });

    const baselineCard = snapshot.items.find(item => item.cardId === 'card-later');
    expect(baselineCard).toMatchObject({
      reasonCodes: ['stage_priority', 'scheduled'],
      availability: 'ready',
      availableAt: dueAt,
      practiceMode: 'reinforcement',
    });
    expect(snapshot.items.filter(item => item.availability === 'ready')).toHaveLength(2);
    expect(snapshot.items.filter(item => item.availability === 'later')).toHaveLength(0);
  });

  it('基线未首答时巩固练习历史不应遮蔽当前阶段任务', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput(
      [buildBundle('baseline-consolidation-history', ['card-later'])],
      {
        attempts: [
          {
            ...buildAttempt(
              'consolidation-history',
              'card-later',
              Date.parse('2026-07-22T09:00:00+08:00')
            ),
            practiceMode: 'consolidation',
          },
        ],
        memoryStates: [buildMemory('card-later', dueAt)],
      }
    );

    expect(snapshot.items).toMatchObject([
      {
        cardId: 'card-later',
        reasonCodes: ['stage_priority', 'scheduled'],
        availability: 'ready',
        availableAt: dueAt,
        practiceMode: 'reinforcement',
      },
    ]);
  });

  it('重点强化中的非阶段未来卡进入后续排期而不提前执行', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const base = addExamStage(
      buildBundle('future-focus', ['card-focus', 'card-later'])
    );
    const bundle: ReviewPlanVersionBundle = {
      ...base,
      cards: base.cards.map((card, index) => ({
        ...card,
        stageId:
          index === 0
            ? 'future-focus-stage-1'
            : 'future-focus-stage-3',
        priority: index === 0 ? 'high' : 'medium',
      })),
    };
    const snapshot = queueInput([bundle], {
      attempts: [
        buildAttempt(
          'focus-again',
          'card-focus',
          Date.parse('2026-07-22T07:00:00+08:00'),
          'again'
        ),
        buildAttempt(
          'later-good',
          'card-later',
          Date.parse('2026-07-22T07:30:00+08:00'),
          'good'
        ),
      ],
      memoryStates: [buildMemory('card-later', dueAt)],
    });

    expect(snapshot.items.find(item => item.cardId === 'card-focus')).toMatchObject({
      reasonCodes: ['stage_priority'],
      availability: 'ready',
      practiceMode: 'reinforcement',
    });
    expect(snapshot.items.find(item => item.cardId === 'card-later')).toMatchObject({
      reasonCodes: ['scheduled'],
      availability: 'later',
      availableAt: dueAt,
      practiceMode: 'scheduled',
    });
  });

  it('五卡首轮结束后按最新自评分成三张当前补强和两张后续排期', () => {
    const base = addExamStage(
      buildBundle('five-card-focus', [
        'card-1', 'card-2', 'card-3', 'card-4', 'card-5',
      ])
    );
    const attempts = [
      buildAttempt('attempt-1', 'card-1', 10, 'again'),
      buildAttempt('attempt-2', 'card-2', 20, 'hard'),
      buildAttempt('attempt-3', 'card-3', 30, 'good'),
      buildAttempt('attempt-4', 'card-4', 40, 'good'),
      buildAttempt('attempt-5', 'card-5', 50, 'again'),
    ];
    const memoryStates = base.cards.map((card, index) =>
      buildMemory(
        card.cardId,
        Date.parse(`2026-07-${25 + index}T09:00:00+08:00`)
      )
    );

    const snapshot = queueInput([base], { attempts, memoryStates });
    const readyIds = snapshot.items
      .filter(item => item.availability === 'ready')
      .map(item => item.cardId)
      .sort();
    const laterIds = snapshot.items
      .filter(item => item.availability === 'later')
      .map(item => item.cardId)
      .sort();

    expect(snapshot.items).toHaveLength(5);
    expect(readyIds).toEqual(['card-1', 'card-2', 'card-5']);
    expect(laterIds).toEqual(['card-3', 'card-4']);
    expect(readyIds.filter(cardId => laterIds.includes(cardId))).toEqual([]);
  });

  it('当前与后续排期的卡片集合保持互斥', () => {
    const snapshot = queueInput([buildBundle('queue-partition', ['card-current', 'card-later'])], {
      memoryStates: [
        buildMemory('card-current', Date.parse('2026-07-22T09:00:00+08:00')),
        buildMemory('card-later', Date.parse('2026-07-25T09:00:00+08:00')),
      ],
    });

    const readyIds = new Set(
      snapshot.items.filter(item => item.availability === 'ready').map(item => item.cardId)
    );
    const laterIds = new Set(
      snapshot.items.filter(item => item.availability === 'later').map(item => item.cardId)
    );
    expect([...readyIds].filter(cardId => laterIds.has(cardId))).toEqual([]);
  });

  it('当天完成后仍未通过的阶段卡进入下一轮当前队列且保留未来正式时间', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput([buildBundle('completed-boundary', ['card-stage'])], {
      attempts: [
        buildAttempt(
          'reinforcement-today',
          'card-stage',
          Date.parse('2026-07-23T09:00:00+08:00'),
          'again'
        ),
      ],
      memoryStates: [buildMemory('card-stage', dueAt)],
    });

    expect(snapshot.items).toMatchObject([
      {
        cardId: 'card-stage',
        reasonCodes: ['stage_priority', 'scheduled'],
        availability: 'ready',
        availableAt: dueAt,
        practiceMode: 'reinforcement',
      },
    ]);
  });

  it('当天完成后仍未通过且没有正式排期时也生成下一轮阶段任务', () => {
    const snapshot = queueInput([buildBundle('completed-reinforcement', ['card-stage'])], {
      attempts: [
        buildAttempt(
          'reinforcement-today',
          'card-stage',
          Date.parse('2026-07-23T09:00:00+08:00'),
          'again'
        ),
      ],
    });

    expect(snapshot.items).toMatchObject([
      {
        cardId: 'card-stage',
        reasonCodes: ['stage_priority'],
        availability: 'ready',
        practiceMode: 'reinforcement',
      },
    ]);
  });

  it('同日正式到期卡选重来后仍保留阶段补强入口', () => {
    const now = Date.parse('2026-07-23T09:00:00+08:00');
    const snapshot = queueInput([buildBundle('same-day-again', ['card-stage'])], {
      generatedAt: now,
      attempts: [buildAttempt('scheduled-again', 'card-stage', now, 'again')],
      memoryStates: [buildMemory('card-stage', now - 1)],
    });

    expect(snapshot.items).toMatchObject([
      {
        cardId: 'card-stage',
        reasonCodes: ['stage_priority'],
        availability: 'ready',
        practiceMode: 'reinforcement',
      },
    ]);
  });

  it('跨计划共享未来卡时合并阶段补强与后续排期来源', () => {
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput(
      [
        buildBundle('scheduled-plan', ['other-card', 'shared-card']),
        buildBundle('focus-plan', ['shared-card']),
      ],
      { memoryStates: [buildMemory('shared-card', dueAt)] }
    );

    expect(snapshot.items.find(item => item.cardId === 'shared-card')).toMatchObject({
      planIds: ['focus-plan', 'scheduled-plan'],
      reasonCodes: ['stage_priority', 'scheduled'],
      availability: 'ready',
      availableAt: dueAt,
    });
  });

  it('同一卡片的多次今日完成历史只保留一个当前队列项', () => {
    const snapshot = queueInput([buildBundle('history-plan', ['card-current'])], {
      memoryStates: [
        buildMemory('card-current', Date.parse('2026-07-22T09:00:00+08:00')),
      ],
      attempts: [
        buildAttempt('attempt-1', 'card-current', 10),
        buildAttempt('attempt-2', 'card-current', 20),
      ],
    });

    expect(snapshot.items.filter(item => item.cardId === 'card-current')).toHaveLength(1);
  });

  it('考试动作和完成态都不产生 DailyQueueItem', () => {
    const base = addExamStage(buildBundle('action-plan', ['card-current']));
    const attempts = [
      buildAttempt('attempt-baseline', 'card-current', 10),
      buildAttempt('attempt-focus', 'card-current', 20),
    ];
    const examSnapshot = queueInput([base], { attempts });
    const completedSnapshot = queueInput([base], {
      attempts,
      examResultsByPlanId: {
        'action-plan': [
          settleReviewPlanExam({
            examId: 'exam-1',
            completedAt: 20,
            examCardIds: ['card-current'],
            highPriorityCardIds: ['card-current'],
            results: [{ cardId: 'card-current', passed: true }],
          }),
        ],
      },
    });

    expect(examSnapshot.items).toEqual([]);
    expect(completedSnapshot.items).toEqual([]);
  });

  it('考试失败部分恢复时只为尚未修复的失败卡生成阶段任务', () => {
    const base = addExamStage(
      buildBundle('partial-recovery', ['card-1', 'card-2', 'card-3'])
    );
    const failedExam = settleReviewPlanExam({
      examId: 'exam-partial-recovery',
      completedAt: 100,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: false },
        { cardId: 'card-3', passed: false },
      ],
    });
    const snapshot = queueInput([base], {
      attempts: [
        buildAttempt('attempt-1', 'card-1', 10),
        buildAttempt('attempt-2', 'card-2', 20),
        buildAttempt('attempt-3', 'card-3', 30),
        buildAttempt('repair-card-2', 'card-2', 120),
      ],
      examResultsByPlanId: { 'partial-recovery': [failedExam] },
    });

    expect(snapshot.items.map(item => item.cardId)).toEqual(['card-3']);
    expect(snapshot.items[0]).toMatchObject({
      reasonCodes: ['exam_failed', 'stage_priority'],
      practiceMode: 'reinforcement',
    });
  });

  it('考试失败回退后把未通过卡按剩余天数重算建议批次', () => {
    const base = addExamStage(
      buildBundle('exam-failed-recovery', [
        'card-1',
        'card-2',
        'card-3',
        'card-4',
        'card-5',
      ])
    );
    const bundle = {
      ...base,
      version: {
        ...base.version,
        createdAt: Date.parse('2026-07-22T00:00:00+08:00'),
        durationDays: 3,
      },
    };
    const attempts = bundle.cards.map((card, index) => ({
      ...buildAttempt(`baseline-${index + 1}`, card.cardId, 10 + index),
      planId: bundle.plan.id,
      planVersionId: bundle.version.id,
    }));
    const failedExam = settleReviewPlanExam({
      examId: 'exam-failed-recovery-result',
      completedAt: 100,
      examCardIds: bundle.cards.map(card => card.cardId),
      planCardIds: bundle.cards.map(card => card.cardId),
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: false },
        { cardId: 'card-2', passed: false },
        { cardId: 'card-3', passed: false },
        { cardId: 'card-4', passed: true },
        { cardId: 'card-5', passed: true },
      ],
    });
    const dueAt = Date.parse('2026-07-25T09:00:00+08:00');
    const snapshot = queueInput([bundle], {
      attempts,
      examResultsByPlanId: { 'exam-failed-recovery': [failedExam] },
      memoryStates: bundle.cards.map(card => buildMemory(card.cardId, dueAt)),
    });
    const failedItems = snapshot.items.filter(item =>
      ['card-1', 'card-2', 'card-3'].includes(item.cardId)
    );

    expect(failedItems).toHaveLength(3);
    expect(failedItems.every(item => item.availability === 'ready')).toBe(true);
    expect(failedItems.every(item => item.reasonCodes.includes('exam_failed'))).toBe(
      true
    );
    expect(
      failedItems.filter(item => item.recommendation?.kind === 'today')
    ).toHaveLength(2);
    expect(
      failedItems.filter(item => item.recommendation?.kind === 'ahead')
    ).toHaveLength(1);
  });
});
