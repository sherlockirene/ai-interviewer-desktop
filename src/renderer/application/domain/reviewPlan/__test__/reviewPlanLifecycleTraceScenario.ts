// 真实链路场景投影：把领域队列和阶段结果映射为报告快照。
import { aggregateReviewPlanProgress } from '../reviewPlanProgressAggregation';
import { evaluateReviewPlanTrainingPath } from '../ReviewPlanTrainingPath';
import { generateDailyReviewQueue } from '../ReviewQueueService';
import { resolveReviewEntryAction } from 'renderer/features/reviewPlan/model/reviewActionDescriptor';
import { mapReviewPlanQueue } from 'renderer/features/reviewPlan/model/reviewPlanQueueMapper';
import type {
  ReviewPlanLifecycleTraceAssertion,
  ReviewPlanLifecycleTraceCard,
  ReviewPlanLifecycleTraceSession,
  ReviewPlanLifecycleTraceScenario,
} from './reviewPlanLifecycleTraceTypes';
import {
  STAGE_LABEL,
  joinCardIds,
  toTraceCards,
} from './reviewPlanLifecycleTraceCard';
import {
  TRACE_CARD_IDS,
  TRACE_DAY_END,
  TRACE_DAY_START,
  TRACE_NOW,
  cardLabel,
  createTraceAttempt,
  createTraceBundle,
  createTraceExamResult,
  createTraceFsrsFacts,
} from './reviewPlanLifecycleTraceFixture';

const buttonForEntryAction = (
  action: ReturnType<typeof resolveReviewEntryAction>
): string => {
  const labels: Record<
    ReturnType<typeof resolveReviewEntryAction>,
    string
  > = {
    'start-today': '开始复习',
    'start-ahead': '提前开始后续复习',
    'continue-today': '继续本轮复习',
    'continue-ahead': '继续后续复习',
  };
  return labels[action];
};

interface TraceScenarioSnapshot {
  stage: string;
  stageLabel: string;
  button: string;
  examCards: string[];
  queues: ReviewPlanLifecycleTraceScenario['queues'];
  cards: ReviewPlanLifecycleTraceCard[];
}

export interface TraceAssertionDefinition {
  label: string;
  expected: string;
  actual: (snapshot: TraceScenarioSnapshot) => string;
}

export const createTraceScenario = (input: {
  id: string;
  title: string;
  bundle: ReturnType<typeof createTraceBundle>;
  attempts: ReturnType<typeof createTraceAttempt>[];
  examResults?: ReturnType<typeof createTraceExamResult>[];
  hasResumableSession?: boolean;
  resumableSessionSegment?: 'today' | 'ahead';
  session?: ReviewPlanLifecycleTraceSession;
  assertions: TraceAssertionDefinition[];
}): ReviewPlanLifecycleTraceScenario => {
  const fsrsFacts = createTraceFsrsFacts(input.attempts);
  const path = evaluateReviewPlanTrainingPath({
    bundle: input.bundle,
    attempts: input.attempts,
    reviewsByAttemptId: {},
    reviewLogs: fsrsFacts.reviewLogs,
    examResults: input.examResults,
    evaluatedAt: TRACE_NOW,
  });
  const queue = generateDailyReviewQueue({
    queueDate: '2026-08-20',
    dayStartsAt: TRACE_DAY_START,
    dayEndsAt: TRACE_DAY_END,
    generatedAt: TRACE_NOW,
    bundles: [input.bundle],
    attempts: input.attempts,
    memoryStates: fsrsFacts.memoryStates,
    reviewLogs: fsrsFacts.reviewLogs,
    examResultsByPlanId: input.examResults
      ? { [input.bundle.plan.id]: input.examResults }
      : undefined,
  });
  const progress = aggregateReviewPlanProgress({
    bundle: input.bundle,
    queue,
    attempts: input.attempts,
    memoryStates: fsrsFacts.memoryStates,
    reviewLogs: fsrsFacts.reviewLogs,
    now: TRACE_NOW,
  });
  const mappedQueue = mapReviewPlanQueue({
    bundle: input.bundle,
    availableBundles: [input.bundle],
    queue,
    progress,
    memoryStates: fsrsFacts.memoryStates,
    trainingPath: path,
    now: TRACE_NOW,
  });
  const nowQueue = mappedQueue.readyQueue.filter(
    item => item.recommendation?.kind !== 'ahead'
  );
  const aheadQueue = mappedQueue.readyQueue.filter(
    item => item.recommendation?.kind === 'ahead'
  );
  const entryAction = resolveReviewEntryAction({
    hasAheadReady: aheadQueue.length > 0,
    hasResumableAttempt: false,
    hasResumableSession: input.hasResumableSession ?? false,
    resumableSessionSegment: input.resumableSessionSegment,
    hasTodayReady: nowQueue.length > 0,
  });
  const button =
    path.action === 'exam'
      ? input.hasResumableSession
        ? '继续模拟考试'
        : '开始模拟考试'
      : path.action === 'completed'
        ? input.hasResumableSession
          ? '继续巩固练习'
          : '开始巩固练习'
        : buttonForEntryAction(entryAction);
  const latestExam = input.examResults?.at(-1);
  const examCardIds = latestExam?.attemptedCardIds.length
    ? latestExam.attemptedCardIds
    : path.examCardIds;
  const exam =
    examCardIds.length > 0
      ? {
          cardIds: examCardIds.map(cardLabel),
          resultByCardId: Object.fromEntries(
            examCardIds.map(cardId => [
              cardLabel(cardId),
              latestExam
                ? latestExam.failedCardIds.includes(cardId)
                  ? '考试结果：未通过'
                  : latestExam.passedCardIds.includes(cardId)
                    ? '考试结果：通过'
                    : '待考试'
                : '待考试',
            ])
          ),
          passRateLabel: latestExam
            ? `通过率 ${Math.round(latestExam.passRate * 100)}%`
            : '尚未结算',
          statusLabel: latestExam
            ? latestExam.passed
              ? '考试已通过'
              : '考试未通过，回到重点强化'
            : '待开始考试',
        }
      : undefined;
  const scenarioCards = toTraceCards({
    bundle: input.bundle,
    attempts: input.attempts,
    mappedQueue,
    exam,
    now: TRACE_NOW,
  });
  const scenario: ReviewPlanLifecycleTraceScenario = {
    id: input.id,
    title: input.title,
    planId: input.bundle.plan.id,
    stage: path.stage,
    stageLabel: STAGE_LABEL[path.stage] ?? '未知阶段',
    button,
    examCards: exam?.cardIds ?? [],
    ...(exam ? { exam } : {}),
    ...(input.session ? { session: input.session } : {}),
    queues: {
      now: nowQueue.map(item => cardLabel(item.cardId)),
      ahead: aheadQueue.map(item => cardLabel(item.cardId)),
      later: mappedQueue.laterQueue.map(item => cardLabel(item.cardId)),
    },
    cards: scenarioCards,
    assertions: input.assertions.map(assertion => assertion.label),
    assertionResults: [],
  };
  const snapshot: TraceScenarioSnapshot = {
    stage: scenario.stage,
    stageLabel: scenario.stageLabel,
    button: scenario.button,
    examCards: scenario.examCards,
    queues: scenario.queues,
    cards: scenario.cards,
  };
  scenario.assertionResults = input.assertions.map(assertion => {
    const actual = assertion.actual(snapshot);
    return {
      label: assertion.label,
      expected: assertion.expected,
      actual,
      passed: actual === assertion.expected,
    } satisfies ReviewPlanLifecycleTraceAssertion;
  });
  return scenario;
};
