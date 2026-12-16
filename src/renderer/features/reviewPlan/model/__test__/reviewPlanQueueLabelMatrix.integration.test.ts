// 复习阶段队列标签矩阵：从真实队列事实验证展示标签、推荐和练习模式。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { buildReviewScoreProfile } from 'renderer/application/domain/replay/scoring';
import type {
  CardMemoryState,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  aggregateReviewPlanProgress,
} from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import { evaluateReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import { generateDailyReviewQueue } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import { mapReviewPlanQueue } from '../reviewPlanQueueMapper';

const NOW = Date.parse('2026-08-20T09:00:00+08:00');
const DAY_START = Date.parse('2026-08-20T00:00:00+08:00');
const DAY_END = Date.parse('2026-08-20T23:59:59+08:00');
const CARD_IDS = ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'];

const createPolicy = (template: 'baseline' | 'stabilize' | 'transfer') => ({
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

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'queue-label-matrix',
    status: 'active',
    currentVersionId: 'queue-label-matrix-version',
    graphSchemaVersion: 1,
    createdAt: DAY_START,
    updatedAt: DAY_START,
  },
  version: {
    id: 'queue-label-matrix-version',
    planId: 'queue-label-matrix',
    versionNumber: 1,
    title: '队列标签矩阵',
    goal: '验证每个阶段的卡片来源展示',
    rationale: '确定性测试夹具',
    durationDays: 3,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'system',
    createdAt: DAY_START,
  },
  stages: [
    {
      id: 'queue-label-matrix-baseline',
      planVersionId: 'queue-label-matrix-version',
      order: 1,
      title: '基线摸底',
      objective: '完成首次作答',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: createPolicy('baseline'),
    },
    {
      id: 'queue-label-matrix-focus',
      planVersionId: 'queue-label-matrix-version',
      order: 2,
      title: '重点强化',
      objective: '清除阶段缺口',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: createPolicy('stabilize'),
    },
    {
      id: 'queue-label-matrix-exam',
      planVersionId: 'queue-label-matrix-version',
      order: 3,
      title: '模拟考试',
      objective: '完成全卡考试',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
      policy: createPolicy('transfer'),
    },
  ],
  cards: CARD_IDS.map(cardId => ({
    planVersionId: 'queue-label-matrix-version',
    stageId: 'queue-label-matrix-baseline',
    cardId,
    priority: cardId === 'card-1' ? 'high' : 'medium',
    reason: '队列标签矩阵卡',
    source: 'existing_card' as const,
  })),
  newCardIntents: [],
};

// 后续阶段场景需要存在于计划创建日之后、当天之前的真实首答事实。
// 将场景计划起点放到前一天，避免用不可能的“创建前练习”伪造生命周期。
const laterStageBundle: ReviewPlanVersionBundle = {
  ...bundle,
  plan: {
    ...bundle.plan,
    createdAt: DAY_START - 86_400_000,
    updatedAt: DAY_START - 86_400_000,
  },
  version: {
    ...bundle.version,
    createdAt: DAY_START - 86_400_000,
  },
};

const createAttempt = (
  cardId: string,
  completedAt: number,
  selfRating: PracticeAttempt['selfRating'],
  practiceMode: PracticeAttempt['practiceMode'] = 'scheduled'
): PracticeAttempt => ({
  id: `${practiceMode}:${cardId}:${completedAt}`,
  cardId,
  planId: bundle.plan.id,
  planVersionId: bundle.version.id,
  practiceMode,
  answerText: `回答 ${cardId}`,
  audioBindings: [],
  selfRating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `问题 ${cardId}`,
    capturedAt: completedAt - 1,
  },
  status: 'completed',
  startedAt: completedAt - 1,
  completedAt,
});

const createMemory = (
  cardId: string,
  dueAt: number,
  version = 1
): CardMemoryState => ({
  cardId,
  state: 'review',
  dueAt,
  stability: 2,
  difficulty: 5,
  elapsedDays: 1,
  scheduledDays: 2,
  learningSteps: 0,
  repetitions: version,
  lapses: 0,
  lastReviewedAt: NOW - 86_400_000,
  schedulerVersion: 'fsrs-v1',
  version,
});

const createReview = (score = 80): CardReviewMetadata => ({
  version: 2,
  status: 'ready',
  intent: '验证阶段掌握度',
  expectedCapabilities: ['回答核心问题'],
  reviewFocus: '保留有效证据',
  inputCompleteness: 'with_candidate_answer',
  inputHash: `queue-label-matrix-${score}`,
  scoreProfile: buildReviewScoreProfile({
    relevance: { score },
    reliability: { score },
    coverage: { score },
    substantiation: { score },
    clarity: { score },
  }),
});

const passedBaselineAttempts = (rating: PracticeAttempt['selfRating'] = 'good') =>
  CARD_IDS.map((cardId, index) =>
    createAttempt(cardId, NOW - 86_400_000 - 10_000 + index, rating)
  );

const baselineReviews = (
  attempts: readonly PracticeAttempt[]
): Readonly<Record<string, CardReviewMetadata>> =>
  Object.fromEntries(
    attempts
      .filter(attempt => attempt.practiceMode !== 'reinforcement')
      .map(attempt => [attempt.id, createReview()])
  );

const createExamResult = (
  result: Pick<ReviewPlanExamResult, 'passed' | 'failedCardIds'>
): ReviewPlanExamResult => ({
  id: 'exam-label-matrix',
  planVersionId: bundle.version.id,
  completedAt: NOW - 1_000,
  attemptedCardIds: CARD_IDS,
  passedCardIds: CARD_IDS.filter(cardId => !result.failedCardIds.includes(cardId)),
  failedCardIds: result.failedCardIds,
  passRate: (CARD_IDS.length - result.failedCardIds.length) / CARD_IDS.length,
  minimumPassRate: 0.8,
  passed: result.passed,
});

const mapQueue = (input: {
  bundle?: ReviewPlanVersionBundle;
  attempts?: PracticeAttempt[];
  memoryStates?: CardMemoryState[];
  examResults?: ReviewPlanExamResult[];
  reviewsByAttemptId?: Readonly<Record<string, CardReviewMetadata>>;
}) => {
  const activeBundle = input.bundle ?? bundle;
  const attempts = input.attempts ?? [];
  const memoryStates = input.memoryStates ?? [];
  const reviewsByAttemptId = input.reviewsByAttemptId ?? {};
  const queue = generateDailyReviewQueue({
    queueDate: '2026-08-20',
    dayStartsAt: DAY_START,
    dayEndsAt: DAY_END,
    generatedAt: NOW,
    bundles: [activeBundle],
    attempts,
    memoryStates,
    reviewsByAttemptId,
    examResultsByPlanId: { [activeBundle.plan.id]: input.examResults ?? [] },
    maximumCards: 20,
    maximumNewCards: 20,
  });
  const trainingPath = evaluateReviewPlanTrainingPath({
    bundle: activeBundle,
    attempts,
    reviewsByAttemptId,
    examResults: input.examResults,
    evaluatedAt: NOW,
  });
  const progress = aggregateReviewPlanProgress({
    bundle: activeBundle,
    queue,
    attempts,
    memoryStates,
    now: NOW,
  });
  return mapReviewPlanQueue({
    bundle: activeBundle,
    availableBundles: [activeBundle],
    queue,
    memoryStates,
    progress,
    trainingPath,
    cardTitles: Object.fromEntries(CARD_IDS.map(cardId => [cardId, cardId])),
    now: NOW,
  });
};

describe('reviewPlan queue label matrix', () => {
  it('基线队列逐卡显示首次复习和建议日标签，不泄漏阶段补强内部原因', () => {
    const result = mapQueue({});

    expect(result.readyQueue).toHaveLength(CARD_IDS.length);
    for (const item of result.readyQueue) {
      expect(item.reasonLabels).toEqual(['首次复习']);
      expect(item.recommendation).toMatchObject({ kind: 'today', dayIndex: 1 });
      expect(item.mode).toBe('scheduled');
    }
  });

  it('重点强化阶段逐卡显示阶段补强标签和建议批次', () => {
    const result = mapQueue({
      bundle: laterStageBundle,
      attempts: [
        ...passedBaselineAttempts(),
        createAttempt(
          'card-1',
          NOW - 86_400_000 - 2_000,
          'again',
          'reinforcement'
        ),
      ],
      memoryStates: CARD_IDS.map(cardId =>
        createMemory(cardId, NOW + 2 * 86_400_000)
      ),
      reviewsByAttemptId: baselineReviews(passedBaselineAttempts()),
    });

    expect(result.readyQueue.map(item => item.cardId)).toEqual(['card-1']);
    expect(result.readyQueue[0]).toMatchObject({
      reasonLabels: ['阶段补强', '后续排期'],
      recommendation: { kind: 'today', dayIndex: 1 },
      mode: 'reinforcement',
      availability: 'ready',
    });
    expect(result.readyQueue[0]?.arrangementExplanation).toContain(
      '阶段任务现在可练'
    );
  });

  it('同卡正式到期和阶段补强合并为一张卡并显示两个来源标签', () => {
    const result = mapQueue({
      bundle: laterStageBundle,
      attempts: [
        ...passedBaselineAttempts(),
        createAttempt(
          'card-1',
          NOW - 86_400_000 - 2_000,
          'again',
          'reinforcement'
        ),
      ],
      memoryStates: CARD_IDS.map(cardId =>
        createMemory(cardId, cardId === 'card-1' ? NOW - 1 : NOW + 2 * 86_400_000)
      ),
      reviewsByAttemptId: baselineReviews(passedBaselineAttempts()),
    });

    expect(result.readyQueue).toHaveLength(1);
    expect(result.readyQueue[0]).toMatchObject({
      cardId: 'card-1',
      reasonLabels: ['建议现在复习', '阶段补强'],
      mode: 'scheduled',
      availability: 'ready',
      scheduleLabel: '现在可复习',
    });
  });

  it('考试失败回退阶段逐卡显示未通过、阶段补强和保留排期标签', () => {
    const result = mapQueue({
      bundle: laterStageBundle,
      attempts: passedBaselineAttempts(),
      memoryStates: CARD_IDS.map(cardId =>
        createMemory(cardId, NOW + 2 * 86_400_000)
      ),
      examResults: [createExamResult({ passed: false, failedCardIds: ['card-1'] })],
      reviewsByAttemptId: baselineReviews(passedBaselineAttempts()),
    });

    expect(result.readyQueue).toHaveLength(1);
    expect(result.readyQueue[0]).toMatchObject({
      cardId: 'card-1',
      reasonLabels: ['考试未通过', '阶段补强', '后续排期'],
      mode: 'reinforcement',
      availability: 'ready',
      scheduleLabel: '考试未通过 · 现在可复习',
    });
  });

  it('考试通过后不再展示阶段队列标签，只保留未来 FSRS 排期', () => {
    const result = mapQueue({
      bundle: laterStageBundle,
      attempts: passedBaselineAttempts(),
      memoryStates: CARD_IDS.map(cardId =>
        createMemory(cardId, NOW + 2 * 86_400_000)
      ),
      examResults: [createExamResult({ passed: true, failedCardIds: [] })],
      reviewsByAttemptId: baselineReviews(passedBaselineAttempts()),
    });

    expect(result.readyQueue).toEqual([]);
    expect(result.laterQueue.map(item => item.cardId)).toEqual(CARD_IDS);
    for (const item of result.laterQueue) {
      expect(item.reasonLabels).toEqual(['后续排期']);
      expect(item.mode).toBe('scheduled');
      expect(item.availability).toBe('later');
    }
  });
});
