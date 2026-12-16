// 复习计划真实链路追踪：组合现有领域服务，形成可断言的状态快照。
import { settleReviewPlanExam } from '../ReviewPlanExamSettlement';
import {
  calculateReviewPlanRecommendationSchedule,
  getReviewPlanRecommendationCardsForDay,
} from '../ReviewPlanRecommendationSchedule';
import { insertReviewPracticeReinforcement } from '../ReviewPracticeSessionService';
import type { ReviewPracticeQueueItem } from 'shared/review-plan/types';
import { renderReviewPlanLifecycleTraceHtml } from './reviewPlanLifecycleTraceHtml';
import type {
  ReviewPlanLifecycleTrace,
  ReviewPlanLifecycleTraceSession,
  ReviewPlanLifecycleTraceScenario,
} from './reviewPlanLifecycleTraceTypes';
import {
  createTraceScenario,
} from './reviewPlanLifecycleTraceScenario';
import type { TraceAssertionDefinition } from './reviewPlanLifecycleTraceScenario';
import { createTracePlanSummary } from './reviewPlanLifecycleTracePlan';
import {
  TRACE_CARD_IDS,
  TRACE_NOW,
  cardLabel,
  createTraceAttempt,
  createTraceBundle,
} from './reviewPlanLifecycleTraceFixture';

const queueIds = (cardIds: readonly string[]): string =>
  cardIds.length > 0 ? cardIds.join('、') : '无';

const assertion = (
  label: string,
  expected: string,
  actual: TraceAssertionDefinition['actual']
): TraceAssertionDefinition => ({ label, expected, actual });

const createFrozenAgainSession = (
  cardIds: readonly string[]
): ReviewPlanLifecycleTraceSession => {
  const initialQueue: ReviewPracticeQueueItem[] = cardIds.map(
    (cardId, index) => ({
      id: `scheduled:${cardId}`,
      cardId: cardId.replace(/^Q/, 'card-'),
      practiceMode: 'scheduled',
      recommendation: {
        kind: index === 0 ? 'today' : 'ahead',
        dayIndex: index === 0 ? 1 : 2,
      },
    })
  );
  const queueAfterAgain = insertReviewPracticeReinforcement({
    queueItems: initialQueue,
    currentIndex: 0,
    practiceMode: 'scheduled',
    completedAttempt: {
      id: 'scheduled:card-1:again',
      cardId: 'card-1',
      selfRating: 'again',
    },
  });
  return {
    modeLabel: '正式复习',
    statusLabel: '进行中',
    currentIndex: 1,
    totalCount: queueAfterAgain.length,
    orderedCardIds: queueAfterAgain.map(
      item => `Q${item.cardId.replace(/^card-/, '')}`
    ),
    remainingCardIds: queueAfterAgain
      .slice(1)
      .map(item => `Q${item.cardId.replace(/^card-/, '')}`),
    frozen: true,
    reinforcementLabel: '重来补到队尾：Q1（位于可提前复习卡之前）',
  };
};

const createResumeSession = (input: {
  modeLabel: string;
  orderedCardIds: string[];
  currentIndex: number;
}): ReviewPlanLifecycleTraceSession => ({
  modeLabel: input.modeLabel,
  statusLabel: '进行中',
  currentIndex: input.currentIndex,
  totalCount: input.orderedCardIds.length,
  orderedCardIds: input.orderedCardIds,
  remainingCardIds: input.orderedCardIds.slice(input.currentIndex),
  frozen: true,
});

const createPlanScenarios = (
  bundle: ReturnType<typeof createTraceBundle>,
  input?: { idPrefix?: string; includeAheadBranch?: boolean }
): ReviewPlanLifecycleTraceScenario[] => {
  const idPrefix = input?.idPrefix ?? '';
  const cardIds = bundle.cards.map(card => card.cardId);
  const cardLabels = cardIds.map(cardLabel);
  const failedCardIds = [cardIds[0], cardIds[Math.min(2, cardIds.length - 1)]];
  const failedCardLabels = failedCardIds.map(cardLabel);
  const planId = bundle.plan.id;
  const planVersionId = bundle.version.id;
  const scenarioId = (id: string): string => `${idPrefix}${id}`;
  const recommendationSchedule = calculateReviewPlanRecommendationSchedule({
    startAt: bundle.version.createdAt,
    durationDays: bundle.version.durationDays,
    cardIds,
  });
  const recommendationByCardId = getReviewPlanRecommendationCardsForDay(
    recommendationSchedule,
    TRACE_NOW
  );
  const initialNowLabels = cardLabels.filter(
    (_, index) => recommendationByCardId.get(cardIds[index])?.kind === 'today'
  );
  const initialAheadLabels = cardLabels.filter(
    (_, index) => recommendationByCardId.get(cardIds[index])?.kind === 'ahead'
  );
  const createAttempts = (
    ratingForCard: (cardId: string) => NonNullable<ReturnType<typeof createTraceAttempt>['selfRating']>,
    practiceMode?: ReturnType<typeof createTraceAttempt>['practiceMode']
  ) =>
    cardIds.map((cardId, index) =>
      createTraceAttempt({
        cardId,
        completedAt: TRACE_NOW - 10_000 + index * 100,
        rating: ratingForCard(cardId),
        ...(practiceMode ? { practiceMode } : {}),
        planId,
        planVersionId,
      })
    );
  const baselineAgainAttempts = createAttempts(
    cardId => (cardId === cardIds[0] ? 'again' : 'good')
  );
  const allGoodAttempts = createAttempts(() => 'good');
  const failedExam = settleReviewPlanExam({
    examId: `${planId}-failed-exam`,
    completedAt: TRACE_NOW + 100,
    examCardIds: cardIds,
    planCardIds: cardIds,
    highPriorityCardIds: bundle.cards
      .filter(card => card.priority === 'high')
      .map(card => card.cardId),
    results: cardIds.map(cardId => ({
      cardId,
      passed: !failedCardIds.includes(cardId),
    })),
  });
  const recoveredAttempts = [
    ...allGoodAttempts,
    ...failedCardIds.map((cardId, index) =>
      createTraceAttempt({
        cardId,
        completedAt: TRACE_NOW + 200 + index * 100,
        rating: 'good',
        practiceMode: 'reinforcement',
        planId,
        planVersionId,
      })
    ),
  ];
  const passedExam = settleReviewPlanExam({
    examId: `${planId}-passed-exam`,
    completedAt: TRACE_NOW + 400,
    examCardIds: cardIds,
    planCardIds: cardIds,
    highPriorityCardIds: bundle.cards
      .filter(card => card.priority === 'high')
      .map(card => card.cardId),
    results: cardIds.map(cardId => ({ cardId, passed: true })),
  });
  const commonAssertions = (): TraceAssertionDefinition[] => [
    assertion('三类队列覆盖全部卡且不重复', '通过', snapshot => {
      const queueCardIds = [
        ...snapshot.queues.now,
        ...snapshot.queues.ahead,
        ...snapshot.queues.later,
      ];
      return new Set(queueCardIds).size === queueCardIds.length &&
        [...queueCardIds].sort().join('、') === [...cardLabels].sort().join('、')
        ? '通过'
        : '失败';
    }),
    assertion('每张卡字段完整', '通过', snapshot =>
      snapshot.cards.length === cardLabels.length &&
      snapshot.cards.every(
        card =>
          card.stageLabel.length > 0 &&
          card.priorityLabel.length > 0 &&
          card.queueStateLabel.length > 0 &&
          card.scheduleLabel.length > 0
      )
        ? '通过'
        : '失败'
    ),
  ];
  const createExamOrder = (): string[] =>
    cardLabels.length <= 2
      ? [...cardLabels]
      : [cardLabels[0], cardLabels.at(-1)!, ...cardLabels.slice(1, -1)];
  const createAheadAttempts = (): ReturnType<typeof createTraceAttempt>[] => {
    const completedCount = Math.min(
      cardIds.length - 1,
      Math.max(1, Math.ceil(cardIds.length / 2))
    );
    return cardIds.slice(0, completedCount).map((cardId, index) =>
      createTraceAttempt({
        cardId,
        completedAt: TRACE_NOW - 10_000 + index * 100,
        rating: 'good',
        planId,
        planVersionId,
      })
    );
  };
  const scenarios: ReviewPlanLifecycleTraceScenario[] = [
    createTraceScenario({
      id: scenarioId('created'),
      title: '创建后：基线全部释放',
      bundle,
      attempts: [],
      assertions: [
        ...commonAssertions(),
        assertion('现在复习队列卡片', initialNowLabels.join('、'), snapshot =>
          queueIds(snapshot.queues.now)
        ),
        assertion(
          '可提前复习队列卡片',
          initialAheadLabels.slice().sort().join('、'),
          snapshot => [...snapshot.queues.ahead].sort().join('、')
        ),
        assertion('所有卡都带首次复习标签', '通过', snapshot =>
          snapshot.cards.every(card => card.queueLabels.includes('首次复习'))
            ? '通过'
            : '失败'
        ),
      ],
    }),
    createTraceScenario({
      id: scenarioId('baseline-again'),
      title: '基线完成：重来卡进入重点强化',
      bundle,
      attempts: baselineAgainAttempts,
      hasResumableSession: true,
      resumableSessionSegment: 'today',
      session: createFrozenAgainSession(cardLabels),
      assertions: [
        ...commonAssertions(),
        assertion('当前阶段是重点强化', '重点强化', snapshot =>
          snapshot.stageLabel
        ),
        assertion('Q1 保留阶段补强标签', '通过', snapshot =>
          snapshot.cards.some(
            card =>
              card.id === 'Q1' && card.queueLabels.includes('阶段补强')
          )
            ? '通过'
            : '失败'
        ),
        assertion('重来卡进入现在复习队列', 'Q1', snapshot =>
          queueIds(snapshot.queues.now)
        ),
      ],
    }),
    createTraceScenario({
      id: scenarioId('exam-ready'),
      title: '强化门槛满足：全卡模拟考试',
      bundle,
      attempts: allGoodAttempts,
      assertions: [
        ...commonAssertions(),
        assertion('考试范围是全计划卡', cardLabels.join('、'), snapshot =>
          queueIds(snapshot.examCards)
        ),
        assertion('考试入口已解锁', '开始模拟考试', snapshot =>
          snapshot.button
        ),
      ],
    }),
    createTraceScenario({
      id: scenarioId('exam-resume'),
      title: '模拟考试中途退出：继续原考试',
      bundle,
      attempts: allGoodAttempts,
      hasResumableSession: true,
      session: createResumeSession({
        modeLabel: '模拟考试',
        orderedCardIds: createExamOrder(),
        currentIndex: Math.min(2, cardLabels.length - 1),
      }),
      assertions: [
        ...commonAssertions(),
        assertion('中途退出仍锁定全卡', cardLabels.join('、'), snapshot =>
          queueIds(snapshot.examCards)
        ),
        assertion('恢复入口是继续模拟考试', '继续模拟考试', snapshot =>
          snapshot.button
        ),
      ],
    }),
  ];
  if (input?.includeAheadBranch) {
    const aheadAttempts = createAheadAttempts();
    const aheadQueueExpected = cardLabels.slice(aheadAttempts.length).sort();
    scenarios.push(
      createTraceScenario({
        id: 'baseline-ahead',
        title: '今日建议完成后：提前开始后续复习',
        bundle,
        attempts: aheadAttempts,
        assertions: [
          ...commonAssertions(),
          assertion(
            '今日建议完成后剩余可提前复习卡',
            aheadQueueExpected.join('、'),
            snapshot => [...snapshot.queues.ahead].sort().join('、')
          ),
          assertion('提前复习入口可用', '提前开始后续复习', snapshot =>
            snapshot.button
          ),
        ],
      }),
      createTraceScenario({
        id: 'baseline-ahead-resume',
        title: '提前复习中途退出：继续后续复习',
        bundle,
        attempts: aheadAttempts,
        hasResumableSession: true,
        resumableSessionSegment: 'ahead',
        assertions: [
          ...commonAssertions(),
          assertion('活动会话优先于普通入口', '继续后续复习', snapshot =>
            snapshot.button
          ),
          assertion(
            '提前队列未被日期阻断',
            aheadQueueExpected.join('、'),
            snapshot => [...snapshot.queues.ahead].sort().join('、')
          ),
        ],
      })
    );
  }
  scenarios.push(
    createTraceScenario({
      id: scenarioId('exam-failed'),
      title: '考试失败：仅失败卡回重点强化',
      bundle,
      attempts: allGoodAttempts,
      examResults: [failedExam],
      assertions: [
        ...commonAssertions(),
        assertion('考试未通过卡片', failedCardLabels.join('、'), snapshot =>
          queueIds(
            snapshot.cards
              .filter(card => card.examResultLabel === '考试结果：未通过')
              .map(card => card.id)
          )
        ),
        assertion('失败后入口回到复习', '开始复习', snapshot => snapshot.button),
      ],
    }),
    createTraceScenario({
      id: scenarioId('exam-recovered'),
      title: '失败卡补强完成：再次锁定全卡考试',
      bundle,
      attempts: recoveredAttempts,
      examResults: [failedExam],
      assertions: [
        ...commonAssertions(),
        assertion('补强后再次考试范围', cardLabels.join('、'), snapshot =>
          queueIds(snapshot.examCards)
        ),
        assertion('补强后入口恢复考试', '开始模拟考试', snapshot =>
          snapshot.button
        ),
      ],
    }),
    createTraceScenario({
      id: scenarioId('completed'),
      title: '考试通过：完成态保留 FSRS 排期',
      bundle,
      attempts: allGoodAttempts,
      examResults: [passedExam],
      assertions: [
        ...commonAssertions(),
        assertion('考试通过后不再重考', '开始巩固练习', snapshot => snapshot.button),
        assertion('通过后保留全部长期排期', cardLabels.join('、'), snapshot =>
          queueIds(snapshot.queues.later)
        ),
      ],
    }),
    createTraceScenario({
      id: scenarioId('completed-resume'),
      title: '巩固练习中途退出：继续巩固练习',
      bundle,
      attempts: allGoodAttempts,
      examResults: [passedExam],
      hasResumableSession: true,
      session: createResumeSession({
        modeLabel: '巩固练习',
        orderedCardIds: cardLabels,
        currentIndex: Math.min(3, cardLabels.length - 1),
      }),
      assertions: [
        ...commonAssertions(),
        assertion('巩固练习可恢复', '继续巩固练习', snapshot => snapshot.button),
        assertion('完成态仍保留长期排期', cardLabels.join('、'), snapshot =>
          queueIds(snapshot.queues.later)
        ),
      ],
    })
  );
  return scenarios;
};

const createDefaultScenarios = (
  bundle: ReturnType<typeof createTraceBundle>,
  aheadBundle: ReturnType<typeof createTraceBundle>
): ReviewPlanLifecycleTraceScenario[] => [
  ...createPlanScenarios(bundle),
  ...createPlanScenarios(aheadBundle, {
    idPrefix: 'ahead-',
    includeAheadBranch: true,
  }),
];

export const createReviewPlanLifecycleTrace = (input?: {
  cardCount?: number;
  durationDays?: number;
}): ReviewPlanLifecycleTrace => {
  const cardCount = input?.cardCount ?? TRACE_CARD_IDS.length;
  const durationDays = input?.durationDays ?? 3;
  const bundle = createTraceBundle({ cardCount, durationDays });
  const schedule = calculateReviewPlanRecommendationSchedule({
    startAt: bundle.version.createdAt,
    durationDays,
    cardIds: bundle.cards.map(card => card.cardId),
  });
  const plan = createTracePlanSummary({ bundle, schedule });
  const aheadBundle = createTraceBundle({
    cardCount: 15,
    durationDays: 7,
    planId: 'trace-plan-ahead',
    versionId: 'trace-plan-ahead-version',
  });
  const aheadSchedule = calculateReviewPlanRecommendationSchedule({
    startAt: aheadBundle.version.createdAt,
    durationDays: aheadBundle.version.durationDays,
    cardIds: aheadBundle.cards.map(card => card.cardId),
  });
  const aheadPlan = createTracePlanSummary({
    bundle: aheadBundle,
    schedule: aheadSchedule,
  });
  const isComparisonTrace =
    cardCount === TRACE_CARD_IDS.length && durationDays === 3;
  const scenarios = isComparisonTrace
    ? createDefaultScenarios(bundle, aheadBundle)
    : createPlanScenarios(bundle, {
        includeAheadBranch: cardCount > TRACE_CARD_IDS.length && durationDays > 3,
      });
  return {
    plan,
    plans: isComparisonTrace ? [plan, aheadPlan] : [plan],
    scenarios,
  };
};

export { renderReviewPlanLifecycleTraceHtml };
export type {
  ReviewPlanLifecycleTrace,
  ReviewPlanLifecycleTraceCard,
  ReviewPlanLifecycleTraceScenario,
} from './reviewPlanLifecycleTraceTypes';
