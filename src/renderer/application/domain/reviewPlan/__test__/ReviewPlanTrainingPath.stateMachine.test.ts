// 锁定复习计划三阶段状态机的阶段迁移与通关门槛。
import { describe, expect, it } from 'vitest';
import type {
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  evaluateReviewPlanTrainingPath,
  orderReviewPlanCards,
  settleReviewPlanExam,
} from '../ReviewPlanTrainingPath';

const CARD_IDS = ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'];
type SelfRating = NonNullable<PracticeAttempt['selfRating']>;

const createRatings = (
  overrides: Partial<Record<string, SelfRating>> = {}
): Record<string, SelfRating> =>
  Object.fromEntries(
    CARD_IDS.map(cardId => [cardId, overrides[cardId] ?? 'good'])
  ) as Record<string, SelfRating>;

const createPolicy = (
  template: 'baseline' | 'stabilize' | 'transfer'
) => ({
  policyVersion: 'stage-policy-v1' as const,
  template,
  scope: 'all_cards' as const,
  minCoverage: 1,
  minMastery: 0,
  maxWeakCardRate: 1,
  minSpacedRecallCoverage: 0,
  requireRecentPassForRiskCards: false,
  provenance: 'system_policy' as const,
});

const createBundle = (
  highPriorityCardIds: readonly string[] = ['card-1']
): ReviewPlanVersionBundle => ({
  plan: {
    id: 'state-machine-plan',
    status: 'active',
    currentVersionId: 'state-machine-version',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 2,
  },
  version: {
    id: 'state-machine-version',
    planId: 'state-machine-plan',
    versionNumber: 1,
    title: '阶段状态机测试计划',
    goal: '验证阶段迁移',
    rationale: '锁定基线、强化和考试规则',
    durationDays: 14,
    dailyMinutes: 40,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'system',
    createdAt: 2,
  },
  stages: [
    {
      id: 'baseline-stage',
      planVersionId: 'state-machine-version',
      order: 1,
      title: '基线摸底',
      objective: '完成首次作答',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: createPolicy('baseline'),
    },
    {
      id: 'focus-stage',
      planVersionId: 'state-machine-version',
      order: 2,
      title: '重点强化',
      objective: '满足强化条件',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: createPolicy('stabilize'),
    },
    {
      id: 'exam-stage',
      planVersionId: 'state-machine-version',
      order: 3,
      title: '模拟考试',
      objective: '通过统一结算',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: createPolicy('transfer'),
    },
  ],
  cards: CARD_IDS.map(cardId => ({
    planVersionId: 'state-machine-version',
    stageId: 'baseline-stage',
    cardId,
    priority: highPriorityCardIds.includes(cardId) ? 'high' : 'medium',
    reason: '状态机测试卡',
    source: 'existing_card' as const,
  })),
  newCardIntents: [],
});

const createAttempt = (
  bundle: ReviewPlanVersionBundle,
  cardId: string,
  completedAt: number,
  selfRating: PracticeAttempt['selfRating'],
  practiceMode?: PracticeAttempt['practiceMode']
): PracticeAttempt => ({
  id: `${practiceMode ?? 'scheduled'}:${cardId}:${completedAt}`,
  cardId,
  planId: bundle.plan.id,
  planVersionId: bundle.version.id,
  practiceMode,
  answerText: `${cardId} answer`,
  audioBindings: [],
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `${cardId} question`,
    capturedAt: completedAt - 1,
  },
  status: 'completed',
  selfRating,
  startedAt: completedAt - 1,
  completedAt,
});

const createAttempts = (
  bundle: ReviewPlanVersionBundle,
  ratings: Readonly<Record<string, SelfRating>>,
  practiceMode?: PracticeAttempt['practiceMode'],
  startsAt = 10
): PracticeAttempt[] =>
  CARD_IDS.map((cardId, index) =>
    createAttempt(
      bundle,
      cardId,
      startsAt + index,
      ratings[cardId] ?? 'good',
      practiceMode
    )
  );

const evaluate = (
  bundle: ReviewPlanVersionBundle,
  attempts: readonly PracticeAttempt[],
  examResults: readonly ReviewPlanExamResult[] = []
) =>
  evaluateReviewPlanTrainingPath({
    bundle,
    attempts,
    reviewsByAttemptId: {},
    examResults,
    evaluatedAt: 1_000,
  });

describe('ReviewPlanTrainingPath state machine', () => {
  it('基线摸底必须完成全部首次作答后才进入重点强化', () => {
    const bundle = createBundle();
    const partial = evaluate(
      bundle,
      createAttempts(bundle, createRatings()).slice(0, 4)
    );

    expect(partial).toMatchObject({
      stage: 'baseline',
      action: 'practice',
      baselineComplete: false,
      baselineCompletedCardCount: 4,
      focusCardIds: ['card-5'],
    });

    const baselineComplete = evaluate(
      bundle,
      createAttempts(bundle, createRatings({ 'card-1': 'again' }))
    );
    expect(baselineComplete).toMatchObject({
      stage: 'focus',
      action: 'practice',
      baselineComplete: true,
      focusCardIds: ['card-1'],
      focusGates: {
        againRemainingCount: 1,
        againClear: false,
      },
    });
  });

  it.each([
    {
      name: '重来条件未清零',
      highPriorityCardIds: ['card-1'],
      ratings: createRatings({ 'card-1': 'again' }),
      expected: {
        againClear: false,
        highPriorityPassed: false,
        overallPassRate: 0.8,
      },
    },
    {
      name: '高优先级卡未通过',
      highPriorityCardIds: ['card-1'],
      ratings: createRatings({ 'card-1': 'hard' }),
      expected: {
        againClear: true,
        highPriorityPassed: false,
        overallPassRate: 0.8,
      },
    },
    {
      name: '整体通过率未达 80%',
      highPriorityCardIds: [],
      ratings: createRatings({ 'card-1': 'hard', 'card-2': 'hard' }),
      expected: {
        againClear: true,
        highPriorityPassed: true,
        overallPassRate: 0.6,
      },
    },
  ])('$name 未满足时停留在重点强化', ({
    highPriorityCardIds,
    ratings,
    expected,
  }) => {
    const bundle = createBundle(highPriorityCardIds);
    const result = evaluate(bundle, createAttempts(bundle, ratings));

    expect(result).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusGates: {
        ...expected,
        allSatisfied: false,
      },
    });
  });

  it('最近两次有效练习中仍有重来时，重点强化条件不会被一次掌握清零', () => {
    const bundle = createBundle(['card-1']);
    const result = evaluate(bundle, [
      ...createAttempts(bundle, createRatings()),
      createAttempt(bundle, 'card-1', 60, 'again', 'reinforcement'),
      createAttempt(bundle, 'card-1', 70, 'good', 'reinforcement'),
    ]);

    expect(result).toMatchObject({
      stage: 'focus',
      focusCardIds: ['card-1'],
      focusGates: {
        againRemainingCount: 1,
        againClear: false,
      },
    });
  });

  it('重来补强统计只把实际出现过重来的卡片计入总数', () => {
    const bundle = createBundle([]);
    const result = evaluate(bundle, [
      ...createAttempts(bundle, createRatings()),
      createAttempt(bundle, 'card-1', 30, 'again', 'reinforcement'),
      createAttempt(bundle, 'card-2', 40, 'again', 'reinforcement'),
      createAttempt(bundle, 'card-1', 50, 'good', 'reinforcement'),
      createAttempt(bundle, 'card-1', 60, 'good', 'reinforcement'),
      createAttempt(bundle, 'card-2', 70, 'good', 'reinforcement'),
    ]);

    expect(result.focusGates).toMatchObject({
      againCardCount: 2,
      againClearedCardCount: 1,
      againRemainingCount: 1,
    });
  });

  it('重来退出最近两次窗口后，不再阻塞重点强化解锁', () => {
    const bundle = createBundle(['card-1']);
    const result = evaluate(bundle, [
      ...createAttempts(bundle, createRatings()),
      createAttempt(bundle, 'card-1', 60, 'again', 'reinforcement'),
      createAttempt(bundle, 'card-1', 70, 'good', 'reinforcement'),
      createAttempt(bundle, 'card-1', 80, 'good', 'reinforcement'),
      ...CARD_IDS.slice(1).map((cardId, index) =>
        createAttempt(bundle, cardId, 90 + index, 'good', 'reinforcement')
      ),
    ]);

    expect(result).toMatchObject({
      stage: 'exam',
      focusGates: {
        againRemainingCount: 0,
        againClear: true,
      },
    });
  });

  it('基线完成且三项强化门槛满足时直接解锁模拟考试，不要求完整练一轮', () => {
    const bundle = createBundle(['card-1']);
    const result = evaluate(bundle, createAttempts(bundle, createRatings()));

    expect(result).toMatchObject({
      stage: 'exam',
      action: 'exam',
      activeStageId: 'exam-stage',
      focusGates: {
        focusRoundComplete: false,
        againClear: true,
        highPriorityPassed: true,
        overallPassRate: 1,
        allSatisfied: true,
      },
      examCardIds: CARD_IDS,
    });
  });

  it('重点强化三项门槛同时满足后才解锁模拟考试', () => {
    const bundle = createBundle(['card-1']);
    const result = evaluate(
      bundle,
      [
        ...createAttempts(bundle, createRatings()),
        ...CARD_IDS.map((cardId, index) =>
          createAttempt(bundle, cardId, 100 + index, 'good', 'reinforcement')
        ),
      ]
    );

    expect(result).toMatchObject({
      stage: 'exam',
      action: 'exam',
      activeStageId: 'exam-stage',
      focusGates: {
        againClear: true,
        highPriorityPassed: true,
        overallPassRate: 1,
        allSatisfied: true,
      },
      examCardIds: CARD_IDS,
    });
  });

  it('通关后不再生成模拟考试动作，巩固一轮使用全部计划卡的随机顺序', () => {
    const bundle = createBundle(['card-1']);
    const passedExam = settleReviewPlanExam({
      examId: 'exam-passed',
      completedAt: 90,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: CARD_IDS.map(cardId => ({ cardId, passed: true })),
    });

    const result = evaluate(bundle, createAttempts(bundle, createRatings()), [
      passedExam,
    ]);
    const firstRound = orderReviewPlanCards(CARD_IDS, 'consolidation-1');

    expect(result).toMatchObject({
      stage: 'completed',
      action: 'completed',
      examCardIds: [],
    });
    expect(firstRound).toEqual([
      'card-4',
      'card-5',
      'card-2',
      'card-3',
      'card-1',
    ]);
    expect(new Set(firstRound)).toEqual(new Set(CARD_IDS));
  });

  it('巩固练习的重来结果只进入今日记录，不改变训练路径判定', () => {
    const bundle = createBundle(['card-1']);
    const passedExam = settleReviewPlanExam({
      examId: 'exam-passed-consolidation',
      completedAt: 90,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: CARD_IDS.map(cardId => ({ cardId, passed: true })),
    });
    const consolidationAttempt = createAttempt(
      bundle,
      'card-1',
      100,
      'again',
      'consolidation'
    );

    expect(
      evaluate(bundle, [consolidationAttempt], [passedExam])
    ).toMatchObject({
      stage: 'completed',
      action: 'completed',
      examCardIds: [],
    });
  });

  it('评估新计划版本时不会读取旧版本已通过的考试结果', () => {
    const previousBundle = createBundle();
    const currentBundle: ReviewPlanVersionBundle = {
      ...previousBundle,
      version: {
        ...previousBundle.version,
        id: 'state-machine-version-v2',
        versionNumber: 2,
        createdAt: 100,
      },
      stages: previousBundle.stages.map(stage => ({
        ...stage,
        planVersionId: 'state-machine-version-v2',
      })),
      cards: previousBundle.cards.map(card => ({
        ...card,
        planVersionId: 'state-machine-version-v2',
      })),
    };
    const passedExam = settleReviewPlanExam({
      examId: 'old-version-exam',
      completedAt: 90,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: CARD_IDS.map(cardId => ({ cardId, passed: true })),
    });
    const oldVersionResult = {
      ...passedExam,
      planVersionId: previousBundle.version.id,
    };

    const result = evaluate(currentBundle, [], [oldVersionResult]);

    expect(result).toMatchObject({
      stage: 'baseline',
      action: 'practice',
      baselineComplete: false,
    });
    expect(result.latestExamResult).toBeUndefined();
  });

  it('考试必须同时满足通过率和高优先级卡通过，失败后回退并修复再进入全量考试', () => {
    const bundle = createBundle(['card-1']);
    const trainingAttempts = createAttempts(bundle, createRatings());
    const lowRateExam = settleReviewPlanExam({
      examId: 'exam-low-rate',
      completedAt: 90,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: false },
        { cardId: 'card-3', passed: false },
        { cardId: 'card-4', passed: true },
        { cardId: 'card-5', passed: true },
      ],
    });
    expect(lowRateExam).toMatchObject({
      passRate: 0.6,
      passed: false,
      failedCardIds: ['card-2', 'card-3'],
    });
    expect(evaluate(bundle, trainingAttempts, [lowRateExam])).toMatchObject({
      stage: 'focus',
      focusGates: {
        highPriorityPassed: true,
        overallPassRate: 0.6,
        allSatisfied: false,
      },
    });
    const failedExam = settleReviewPlanExam({
      examId: 'exam-failed',
      completedAt: 100,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: false },
        { cardId: 'card-2', passed: true },
        { cardId: 'card-3', passed: true },
        { cardId: 'card-4', passed: true },
        { cardId: 'card-5', passed: true },
      ],
    });
    expect(failedExam).toMatchObject({
      passRate: 0.8,
      passed: false,
      failedCardIds: ['card-1'],
    });

    const returnedToFocus = evaluate(bundle, trainingAttempts, [failedExam]);
    expect(returnedToFocus).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-1'],
      focusGates: {
        againClear: false,
        highPriorityPassed: false,
        overallPassRate: 0.8,
        allSatisfied: false,
      },
    });

    const repaired = evaluate(
      bundle,
      [
        ...trainingAttempts,
        createAttempt(bundle, 'card-1', 200, 'good', 'reinforcement'),
      ],
      [failedExam]
    );
    expect(repaired).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: CARD_IDS,
    });

    const passedExam = settleReviewPlanExam({
      examId: 'exam-passed',
      completedAt: 300,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: CARD_IDS.map(cardId => ({ cardId, passed: true })),
    });
    expect(evaluate(bundle, trainingAttempts, [failedExam, passedExam])).toMatchObject({
      stage: 'completed',
      action: 'completed',
      examCardIds: [],
    });
  });

  it('完整 mock 流程只允许按基线、强化、考试、通关顺序推进', () => {
    const bundle = createBundle(['card-1']);
    const partialBaseline = createAttempts(bundle, createRatings()).slice(0, 4);
    expect(evaluate(bundle, partialBaseline)).toMatchObject({
      stage: 'baseline',
      action: 'practice',
    });

    const baselineAttempts = createAttempts(
      bundle,
      createRatings({ 'card-1': 'again' })
    );
    expect(evaluate(bundle, baselineAttempts)).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-1'],
    });

    const examReadyAttempts = createAttempts(bundle, createRatings());
    expect(evaluate(bundle, examReadyAttempts)).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: CARD_IDS,
    });

    const failedExam = settleReviewPlanExam({
      examId: 'exam-flow-failed',
      completedAt: 200,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: CARD_IDS.map(cardId => ({
        cardId,
        passed: cardId !== 'card-1',
      })),
    });
    expect(evaluate(bundle, examReadyAttempts, [failedExam])).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-1'],
    });

    const repairedAttempts = [
      ...examReadyAttempts,
      createAttempt(bundle, 'card-1', 300, 'good', 'reinforcement'),
    ];
    expect(evaluate(bundle, repairedAttempts, [failedExam])).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: CARD_IDS,
    });

    const passedExam = settleReviewPlanExam({
      examId: 'exam-flow-passed',
      completedAt: 400,
      examCardIds: CARD_IDS,
      planCardIds: CARD_IDS,
      highPriorityCardIds: ['card-1'],
      results: CARD_IDS.map(cardId => ({ cardId, passed: true })),
    });
    expect(evaluate(bundle, repairedAttempts, [failedExam, passedExam])).toMatchObject({
      stage: 'completed',
      action: 'completed',
      examCardIds: [],
    });

    expect(
      evaluate(
        bundle,
        [
          ...repairedAttempts,
          createAttempt(bundle, 'card-1', 500, 'again', 'consolidation'),
        ],
        [failedExam, passedExam]
      )
    ).toMatchObject({
      stage: 'completed',
      action: 'completed',
    });
  });
});
