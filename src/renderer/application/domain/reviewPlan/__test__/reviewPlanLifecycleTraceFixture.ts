// 真实链路测试夹具：只构造确定性的计划与练习事实，不替代领域服务。
import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { ReviewFsrsScheduler } from '../ReviewFsrsScheduler';
import { compileReviewPlanStagePolicies } from '../ReviewPlanStagePolicyCompiler';
import { calculateReviewPlanRecommendationSchedule } from '../ReviewPlanRecommendationSchedule';

export const TRACE_NOW = Date.parse('2026-08-20T10:00:00+08:00');
const TRACE_CREATED_AT = TRACE_NOW - 86_400_000;
export const TRACE_DAY_START = Date.parse('2026-08-20T00:00:00+08:00');
export const TRACE_DAY_END = Date.parse('2026-08-20T23:59:59+08:00');
export const TRACE_CARD_IDS = ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'];

export const cardLabel = (cardId: string): string =>
  `Q${cardId.replace(/^card-/, '')}`;

export const createTraceBundle = (input?: {
  cardCount?: number;
  durationDays?: number;
  planId?: string;
  versionId?: string;
}): ReviewPlanVersionBundle => {
  const cardCount = input?.cardCount ?? TRACE_CARD_IDS.length;
  const durationDays = input?.durationDays ?? 3;
  const cardIds = Array.from(
    { length: cardCount },
    (_, index) => `card-${index + 1}`
  );
  const dailyMinutes = calculateReviewPlanRecommendationSchedule({
    startAt: TRACE_CREATED_AT,
    durationDays,
    cardIds,
  }).dailyMinutes;
  const compiled = compileReviewPlanStagePolicies({
    cardCount,
    durationDays,
    dailyMinutes,
    intensity: 'standard',
  });
  const planId = input?.planId ?? 'trace-plan';
  const versionId = input?.versionId ?? `${planId}-version`;
  const stages = compiled.stages.map(stage => ({
    id: `${planId}-stage-${stage.order}`,
    planVersionId: versionId,
    order: stage.order,
    title:
      stage.template === 'baseline'
        ? '基线摸底'
        : stage.template === 'stabilize'
          ? '重点强化'
          : '模拟考试',
    objective: '链路测试阶段',
    focusAreas: [],
    successCriteria: [],
    kind: 'main' as const,
    policy: stage.policy,
  }));
  const recommendationSchedule = calculateReviewPlanRecommendationSchedule({
    startAt: TRACE_CREATED_AT,
    durationDays,
    cardIds,
  });
  const stageIdByTemplate = new Map(
    stages.map(stage => [stage.policy?.template, stage.id])
  );
  const stageIdByCardId = new Map(
    recommendationSchedule.stageWindows.flatMap(window =>
      window.cardIds.map(cardId => [
        cardId,
        stageIdByTemplate.get(window.template) ?? stages[0]?.id ?? '',
      ])
    )
  );
  return {
    plan: {
      id: planId,
      status: 'active',
      currentVersionId: versionId,
      graphSchemaVersion: 1,
      createdAt: TRACE_CREATED_AT,
      updatedAt: TRACE_NOW,
    },
    version: {
      id: versionId,
      planId,
      versionNumber: 1,
      title: '复习计划链路测试',
      goal: '验证完整复习路径',
      rationale: '使用真实领域队列与阶段服务',
      durationDays,
      dailyMinutes,
      intensity: 'standard',
      successCriteria: [{ type: 'card_coverage', rate: 1 }],
      createdBy: 'system',
      createdAt: TRACE_CREATED_AT,
    },
    stages,
    cards: cardIds.map((cardId, index) => ({
      planVersionId: versionId,
      stageId:
        stageIdByCardId.get(cardId) ?? stages[0]?.id ?? '',
      cardId,
      priority: index < 2 ? ('high' as const) : ('medium' as const),
      reason: '链路测试卡',
      source: 'existing_card' as const,
    })),
    newCardIntents: [],
  };
};

export const createTraceAttempt = (input: {
  cardId: string;
  completedAt: number;
  rating: NonNullable<PracticeAttempt['selfRating']>;
  practiceMode?: PracticeAttempt['practiceMode'];
  planId?: string;
  planVersionId?: string;
  id?: string;
}): PracticeAttempt => ({
  id:
    input.id ??
    `${input.practiceMode ?? 'scheduled'}:${input.cardId}:${input.completedAt}`,
  cardId: input.cardId,
  planId: input.planId ?? 'trace-plan',
  planVersionId: input.planVersionId ?? 'trace-plan-version',
  practiceMode: input.practiceMode,
  answerText: `回答 ${cardLabel(input.cardId)}`,
  audioBindings: [],
  selfRating: input.rating,
  cardSnapshot: {
    cardId: input.cardId,
    contentVersion: 1,
    questionText: `${cardLabel(input.cardId)} 链路测试问题`,
    capturedAt: input.completedAt - 1_000,
  },
  status: 'completed',
  startedAt: input.completedAt - 500,
  completedAt: input.completedAt,
});

export const createTraceFsrsFacts = (
  attempts: readonly PracticeAttempt[]
): { memoryStates: CardMemoryState[]; reviewLogs: CardReviewLog[] } => {
  const scheduler = new ReviewFsrsScheduler();
  const memoryByCardId = new Map<string, CardMemoryState>();
  const reviewLogs: CardReviewLog[] = [];
  const scheduledAttempts = attempts
    .filter(
      attempt =>
        attempt.status === 'completed' &&
        (attempt.practiceMode ?? 'scheduled') === 'scheduled' &&
        Boolean(attempt.selfRating)
    )
    .sort(
      (left, right) =>
        (left.completedAt ?? left.startedAt) -
        (right.completedAt ?? right.startedAt)
    );
  for (const attempt of scheduledAttempts) {
    const rating = attempt.selfRating;
    if (!rating) continue;
    const reviewed = scheduler.review({
      cardId: attempt.cardId,
      attemptId: attempt.id,
      rating,
      reviewedAt: attempt.completedAt ?? attempt.startedAt,
      current: memoryByCardId.get(attempt.cardId),
    });
    memoryByCardId.set(attempt.cardId, reviewed.stateAfter);
    reviewLogs.push(reviewed.log);
  }
  return { memoryStates: [...memoryByCardId.values()], reviewLogs };
};

export const createTraceExamResult = (input: {
  id: string;
  completedAt: number;
  failedCardIds: readonly string[];
  cardIds?: readonly string[];
  planVersionId?: string;
}): ReviewPlanExamResult => {
  const failed = new Set(input.failedCardIds);
  const cardIds = [...(input.cardIds ?? TRACE_CARD_IDS)];
  const passedCardIds = cardIds.filter(cardId => !failed.has(cardId));
  return {
    id: input.id,
    planVersionId: input.planVersionId ?? 'trace-plan-version',
    attemptedCardIds: cardIds,
    passedCardIds,
    failedCardIds: [...input.failedCardIds],
    passRate: passedCardIds.length / cardIds.length,
    minimumPassRate: 0.8,
    passed: failed.size === 0,
    completedAt: input.completedAt,
  };
};
