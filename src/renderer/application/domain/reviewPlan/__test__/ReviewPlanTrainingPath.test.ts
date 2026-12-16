// 训练路径状态推进必须复用阶段评估与掌握度事实，并保持考试记录可重放。
import { describe, expect, it } from 'vitest';
import type {
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  evaluateReviewPlanTrainingPath,
  settleReviewPlanExam,
  settleReviewPlanExamFromAttempts,
  toReviewPlanExamCardResults,
} from '../ReviewPlanTrainingPath';

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'training-plan',
    status: 'active',
    currentVersionId: 'training-version',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 2,
  },
  version: {
    id: 'training-version',
    planId: 'training-plan',
    versionNumber: 1,
    title: '训练路径测试计划',
    goal: '稳定回答',
    rationale: '领域状态测试',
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
      planVersionId: 'training-version',
      order: 1,
      title: '基线摸底',
      objective: '完成首次作答',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: {
        policyVersion: 'stage-policy-v1',
        template: 'baseline',
        scope: 'all_cards',
        minCoverage: 1,
        minMastery: 0,
        maxWeakCardRate: 1,
        minSpacedRecallCoverage: 0,
        requireRecentPassForRiskCards: false,
        provenance: 'system_policy',
      },
    },
    {
      id: 'focus-stage',
      planVersionId: 'training-version',
      order: 2,
      title: '重点强化',
      objective: '满足强化条件',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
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
    },
    {
      id: 'exam-stage',
      planVersionId: 'training-version',
      order: 3,
      title: '模拟考试',
      objective: '完成统一结算',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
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
  cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
    planVersionId: 'training-version',
    stageId: 'baseline-stage',
    cardId,
    priority: index === 0 ? ('high' as const) : ('medium' as const),
    reason: '测试卡',
    source: 'existing_card' as const,
  })),
  newCardIntents: [],
};

const attempt = (
  id: string,
  cardId: string,
  completedAt: number,
  selfRating: PracticeAttempt['selfRating'] = 'good',
  practiceMode: PracticeAttempt['practiceMode'] = undefined
): PracticeAttempt => ({
  id,
  cardId,
  planId: bundle.plan.id,
  practiceMode,
  planVersionId: bundle.version.id,
  answerText: `${cardId} answer`,
  audioBindings: [],
  selfRating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `${cardId} question`,
    capturedAt: completedAt - 1,
  },
  status: 'completed',
  startedAt: completedAt - 1,
  completedAt,
});

const fullAttempts = [
  attempt('attempt-1', 'card-1', 10),
  attempt('attempt-2', 'card-2', 20),
  attempt('attempt-3', 'card-3', 30),
];

const evaluate = (
  attempts: PracticeAttempt[],
  examResults: readonly ReviewPlanExamResult[] = []
) =>
  evaluateReviewPlanTrainingPath({
    bundle,
    attempts,
    reviewsByAttemptId: {},
    examResults,
    evaluatedAt: 200,
  });

describe('evaluateReviewPlanTrainingPath', () => {
  it('把考试练习的最终自评映射为逐卡结算事实，不影响 FSRS', () => {
    expect(
      toReviewPlanExamCardResults(
        [
          attempt('exam-1', 'card-1', 101, 'good', 'exam'),
          attempt('scheduled-later', 'card-1', 102, 'again', 'scheduled'),
          attempt('exam-2', 'card-2', 103, 'again', 'exam'),
          attempt('reinforcement-later', 'card-2', 104, 'good', 'reinforcement'),
        ],
        ['card-1', 'card-2', 'card-3']
      )
    ).toEqual([
      { cardId: 'card-1', passed: true },
      { cardId: 'card-2', passed: false },
      { cardId: 'card-3', passed: false },
    ]);
  });

  it('同卡来自其他计划或上一次考试的记录不能污染当前考试结算', () => {
    const previousExamAttempt = attempt(
      'previous-exam-1',
      'card-1',
      50,
      'good',
      'exam'
    );
    const currentPlanAttempt = attempt(
      'current-exam-1',
      'card-1',
      101,
      'again',
      'exam'
    );
    const otherPlanAttempt = {
      ...attempt('other-exam-1', 'card-1', 202, 'good', 'exam'),
      planId: 'other-plan',
      planVersionId: 'other-version',
    };

    expect(
      toReviewPlanExamCardResults(
        [previousExamAttempt, currentPlanAttempt, otherPlanAttempt],
        ['card-1'],
        {
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          sessionStartedAt: 100,
        }
      )
    ).toEqual([{ cardId: 'card-1', passed: false }]);
  });

  it('统一考试结算入口必须按当前会话时间过滤旧考试记录', () => {
    const result = settleReviewPlanExamFromAttempts({
      examId: 'exam-scoped',
      completedAt: 210,
      examCardIds: ['card-1'],
      planCardIds: ['card-1'],
      highPriorityCardIds: ['card-1'],
      attempts: [
        attempt('old-exam', 'card-1', 100, 'good', 'exam'),
        attempt('current-exam', 'card-1', 200, 'again', 'exam'),
      ],
      scope: {
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        sessionStartedAt: 150,
      },
    });

    expect(result).toMatchObject({
      attemptedCardIds: ['card-1'],
      passedCardIds: [],
      failedCardIds: ['card-1'],
      passed: false,
    });
  });

  it('基线只有全部计划卡完成首次作答后才推进重点强化', () => {
    expect(evaluate(fullAttempts.slice(0, 2))).toMatchObject({
      stage: 'baseline',
      action: 'practice',
      baselineComplete: false,
      baselineCompletedCardCount: 2,
      cardCount: 3,
      activeStageId: 'baseline-stage',
    });
    expect(evaluate([
      attempt('attempt-1', 'card-1', 10, 'again'),
      ...fullAttempts.slice(1),
    ])).toMatchObject({
      stage: 'focus',
      action: 'practice',
      baselineComplete: true,
      activeStageId: 'focus-stage',
      focusCardIds: ['card-1'],
    });
  });

  it('首次完成基线且三项强化门槛满足后直接解锁模拟考试', () => {
    const result = evaluate(fullAttempts);

    expect(result).toMatchObject({
      stage: 'exam',
      action: 'exam',
      activeStageId: 'exam-stage',
      focusCardIds: [],
      examCardIds: ['card-1', 'card-2', 'card-3'],
    });
    expect(result.focusGates.allSatisfied).toBe(true);
    expect(result.focusGates.focusRoundComplete).toBe(false);
    expect(result.focusGates).toMatchObject({
      againRemainingCount: 0,
      highPriorityPassedCount: 1,
      highPriorityCardCount: 1,
      passedCardCount: 3,
      cardCount: 3,
    });
  });

  it('真实五卡计划三项门槛满足时考试范围锁定计划全集且不回填重点卡', () => {
    const fiveCardBundle: ReviewPlanVersionBundle = {
      ...bundle,
      cards: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'].map(
        cardId => ({
          ...bundle.cards[0]!,
          cardId,
        })
      ),
    };
    const result = evaluateReviewPlanTrainingPath({
      bundle: fiveCardBundle,
      attempts: [
        ...fiveCardBundle.cards.map((card, index) =>
          attempt(`five-${index + 1}`, card.cardId, 10 + index)
        ),
        ...fiveCardBundle.cards.map((card, index) =>
          attempt(
            `five-focus-${index + 1}`,
            card.cardId,
            100 + index,
            'good',
            'reinforcement'
          )
        ),
      ],
      reviewsByAttemptId: {},
      evaluatedAt: 200,
    });

    expect(result).toMatchObject({
      stage: 'exam',
      action: 'exam',
      focusCardIds: [],
      examCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
    });
  });

  it('重点强化完成一轮后仍返回完整计划卡模拟考试动作', () => {
    const result = evaluate([
      ...fullAttempts,
      attempt('focus-1', 'card-1', 40, 'good', 'reinforcement'),
      attempt('focus-2', 'card-2', 50, 'good', 'reinforcement'),
      attempt('focus-3', 'card-3', 60, 'good', 'reinforcement'),
    ]);
    expect(result).toMatchObject({
      stage: 'exam',
      action: 'exam',
      activeStageId: 'exam-stage',
      examCardIds: ['card-1', 'card-2', 'card-3'],
    });
    expect(result.focusGates.focusRoundComplete).toBe(true);
  });

  it('本轮队尾补强再次选择重来不计入重点强化覆盖', () => {
    const result = evaluate([
      attempt('baseline-again', 'card-1', 10, 'again'),
      attempt('baseline-good-2', 'card-2', 20, 'good'),
      attempt('baseline-good-3', 'card-3', 30, 'good'),
      attempt('tail-again', 'card-1', 40, 'again', 'reinforcement'),
    ]);

    expect(result.focusGates.focusRoundComplete).toBe(false);
    expect(result.stage).toBe('focus');
  });

  it('重来判定检查每张卡最近两次有效练习，不能被一次补强好评立即清除', () => {
    const result = evaluate([
      ...fullAttempts,
      attempt('again-1', 'card-1', 40, 'again'),
      attempt('reinforcement-good', 'card-1', 50, 'good', 'reinforcement'),
    ]);

    expect(result.focusGates).toMatchObject({
      againRemainingCount: 1,
      againClear: false,
      focusRoundComplete: true,
      allSatisfied: false,
    });
    expect(result.focusCardIds).toContain('card-1');
  });

  it('考试结算由通过率与高优先级门槛计算，不接受调用方伪造 passed', () => {
    const result = settleReviewPlanExam({
      examId: 'exam-settled',
      completedAt: 105,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: false },
        { cardId: 'card-3', passed: true },
      ],
    });

    expect(result).toMatchObject({
      attemptedCardIds: ['card-1', 'card-2', 'card-3'],
      passedCardIds: ['card-1', 'card-3'],
      failedCardIds: ['card-2'],
      passRate: 2 / 3,
      minimumPassRate: 0.8,
      passed: false,
    });

    const highPriorityFailure = settleReviewPlanExam({
      examId: 'exam-high-priority',
      completedAt: 106,
      examCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: false },
        { cardId: 'card-2', passed: true },
        { cardId: 'card-3', passed: true },
        { cardId: 'card-4', passed: true },
        { cardId: 'card-5', passed: true },
      ],
    });
    expect(highPriorityFailure).toMatchObject({
      passRate: 0.8,
      minimumPassRate: 0.8,
      passed: false,
    });
  });

  it('再次考试只作答失败卡，并把此前通过成绩纳入统一结算', () => {
    const result = settleReviewPlanExam({
      examId: 'exam-retry',
      completedAt: 120,
      examCardIds: ['card-3'],
      planCardIds: ['card-1', 'card-2', 'card-3'],
      retainedPassedCardIds: ['card-1', 'card-2'],
      highPriorityCardIds: ['card-1'],
      results: [{ cardId: 'card-3', passed: true }],
    });

    expect(result).toMatchObject({
      attemptedCardIds: ['card-3'],
      passedCardIds: ['card-1', 'card-2', 'card-3'],
      failedCardIds: [],
      passRate: 1,
      passed: true,
    });
  });

  it('考试通过后进入完成态，失败回退后重新进入考试锁定全部计划卡', () => {
    const firstExam = settleReviewPlanExam({
      examId: 'exam-1',
      completedAt: 110,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: true },
        { cardId: 'card-3', passed: false },
      ],
    });
    const secondExam = settleReviewPlanExam({
      examId: 'exam-2',
      completedAt: 120,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: false },
        { cardId: 'card-3', passed: true },
      ],
    });
    const failed = evaluate(fullAttempts, [firstExam, secondExam]);
    expect(failed).toMatchObject({
      stage: 'focus',
      action: 'practice',
      activeStageId: 'focus-stage',
      focusCardIds: ['card-2'],
    });

    const passed = evaluate(fullAttempts, [
      firstExam,
      secondExam,
      settleReviewPlanExam({
        examId: 'exam-3',
        completedAt: 130,
        examCardIds: ['card-1', 'card-2', 'card-3'],
        highPriorityCardIds: [],
        results: [
          { cardId: 'card-1', passed: true },
          { cardId: 'card-2', passed: true },
          { cardId: 'card-3', passed: true },
        ],
      }),
    ]);
    expect(passed).toMatchObject({
      stage: 'completed',
      action: 'completed',
      examCardIds: [],
      focusCardIds: [],
    });

    const recovered = evaluate([
      ...fullAttempts,
      attempt('attempt-card-2-after-exam', 'card-2', 125),
    ], [secondExam]);
    expect(recovered).toMatchObject({
      stage: 'exam',
      action: 'exam',
      focusCardIds: [],
      examCardIds: ['card-1', 'card-2', 'card-3'],
    });

    const latestFailedExam = settleReviewPlanExam({
      examId: 'exam-latest-failed',
      completedAt: 140,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: false },
        { cardId: 'card-3', passed: false },
      ],
    });
    const partiallyRecovered = evaluate([
      ...fullAttempts,
      attempt('attempt-card-2-after-latest-exam', 'card-2', 145),
    ], [latestFailedExam]);
    expect(partiallyRecovered).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-3'],
    });
  });

  it('考试失败回退重点强化后，三项门槛改用未通过卡和累计考试结果重算', () => {
    const fiveCardBundle: ReviewPlanVersionBundle = {
      ...bundle,
      cards: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'].map(
        (cardId, index) => ({
          ...bundle.cards[0]!,
          cardId,
          priority: index === 0 ? ('high' as const) : ('medium' as const),
        })
      ),
    };
    const fiveCardAttempts = fiveCardBundle.cards.map((card, index) =>
      attempt(`baseline-five-${index + 1}`, card.cardId, 10 + index)
    );
    const failedExam = settleReviewPlanExam({
      examId: 'exam-focus-gates',
      completedAt: 100,
      examCardIds: fiveCardBundle.cards.map(card => card.cardId),
      planCardIds: fiveCardBundle.cards.map(card => card.cardId),
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: false },
        { cardId: 'card-2', passed: true },
        { cardId: 'card-3', passed: true },
        { cardId: 'card-4', passed: true },
        { cardId: 'card-5', passed: false },
      ],
    });

    const failed = evaluateReviewPlanTrainingPath({
      bundle: fiveCardBundle,
      attempts: fiveCardAttempts,
      reviewsByAttemptId: {},
      examResults: [failedExam],
      evaluatedAt: 200,
    });
    expect(failed).toMatchObject({
      stage: 'focus',
      focusCardIds: ['card-1', 'card-5'],
      focusGates: {
        againRemainingCount: 2,
        againClear: false,
        highPriorityPassedCount: 0,
        highPriorityPassed: false,
        passedCardCount: 3,
        overallPassRate: 0.6,
        allSatisfied: false,
      },
    });

    const partiallyRepaired = evaluateReviewPlanTrainingPath({
      bundle: fiveCardBundle,
      attempts: [
        ...fiveCardAttempts,
        attempt('repair-card-5-after-exam', 'card-5', 120, 'good', 'reinforcement'),
      ],
      reviewsByAttemptId: {},
      examResults: [failedExam],
      evaluatedAt: 200,
    });
    expect(partiallyRepaired).toMatchObject({
      stage: 'focus',
      focusCardIds: ['card-1'],
      focusGates: {
        againRemainingCount: 1,
        againClear: false,
        highPriorityPassedCount: 0,
        passedCardCount: 4,
        overallPassRate: 0.8,
        allSatisfied: false,
      },
    });
  });

  it('完整走通基线、强化、考试失败、回退修复、再次考试和完成', () => {
    expect(evaluate(fullAttempts.slice(0, 2)).stage).toBe('baseline');
    const reinforcedAttempts = [
      ...fullAttempts,
      ...fullAttempts.map((baseAttempt, index) =>
        attempt(
          `focus-${baseAttempt.cardId}`,
          baseAttempt.cardId,
          50 + index,
          'good',
          'reinforcement'
        )
      ),
    ];
    expect(evaluate(reinforcedAttempts)).toMatchObject({
      stage: 'exam',
      action: 'exam',
    });

    const failedExam = settleReviewPlanExam({
      examId: 'exam-flow-1', completedAt: 100,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      planCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: true },
        { cardId: 'card-3', passed: false },
      ],
    });
    expect(evaluate(reinforcedAttempts, [failedExam])).toMatchObject({
      stage: 'focus', action: 'practice', focusCardIds: ['card-3'],
    });

    const repairedAttempts = [
      ...reinforcedAttempts,
      attempt('repair-card-3', 'card-3', 120, 'good', 'reinforcement'),
    ];
    expect(evaluate(repairedAttempts, [failedExam])).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: ['card-1', 'card-2', 'card-3'],
    });

    const passedExam = settleReviewPlanExam({
      examId: 'exam-flow-2', completedAt: 130,
      examCardIds: ['card-1', 'card-2', 'card-3'],
      planCardIds: ['card-1', 'card-2', 'card-3'],
      highPriorityCardIds: ['card-1'],
      results: [
        { cardId: 'card-1', passed: true },
        { cardId: 'card-2', passed: true },
        { cardId: 'card-3', passed: true },
      ],
    });
    expect(evaluate(repairedAttempts, [failedExam, passedExam])).toMatchObject({
      stage: 'completed', action: 'completed', examCardIds: [], focusCardIds: [],
    });
  });
});
