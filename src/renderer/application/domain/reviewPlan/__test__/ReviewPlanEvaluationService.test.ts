// 复习计划确定性诊断的触发、证据与去重行为测试。
import { describe, expect, it } from 'vitest';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { evaluateReviewPlanDeterministically } from '../ReviewPlanEvaluationService';

const NOW = Date.parse('2026-07-29T10:00:00+08:00');

/** 构造一份包含两张卡的可执行计划。 */
const buildBundle = (): ReviewPlanVersionBundle => ({
  plan: {
    id: 'plan-1',
    status: 'active',
    currentVersionId: 'version-1',
    graphSchemaVersion: 1,
    createdAt: NOW - 7 * 86_400_000,
    updatedAt: NOW,
  },
  version: {
    id: 'version-1',
    planId: 'plan-1',
    versionNumber: 1,
    title: '表达补强',
    goal: '稳定讲清完整闭环',
    rationale: '来自真实复盘证据',
    durationDays: 14,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'ai',
    createdAt: NOW - 7 * 86_400_000,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '失败闭环',
      objective: '讲清异常恢复',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'rating_streak', rating: 'good', count: 2 }],
      kind: 'main',
    },
  ],
  cards: ['card-1', 'card-2'].map(cardId => ({
    planVersionId: 'version-1',
    stageId: 'stage-1',
    cardId,
    priority: 'high' as const,
    reason: '关键训练证据',
    source: 'existing_card' as const,
  })),
  newCardIntents: [],
});

/** 构造一条完成态正式练习。 */
const buildAttempt = (
  /** 练习标识。 */ id: string,
  /** 用户最终自评。 */ selfRating: 'again' | 'hard' | 'good' | 'easy',
  /** 相对当前时间的完成偏移。 */ offsetMs: number,
  /** 被练习的卡片。 */ cardId = 'card-1'
): PracticeAttempt => ({
  id,
  cardId,
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled',
  answerText: '真实回答',
  audioBindings: [],
  selfRating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: '如何处理失败窗口？',
    capturedAt: NOW + offsetMs - 1_000,
  },
  status: 'completed',
  startedAt: NOW + offsetMs - 1_000,
  completedAt: NOW + offsetMs,
});

/** 构造一份存在顺延候选的真实队列。 */
const buildQueue = (): DailyQueueSnapshot => ({
  id: 'queue-1',
  queueDate: '2026-07-29',
  items: [
    {
      id: 'queue-card-1',
      queueDate: '2026-07-29',
      cardId: 'card-1',
      planIds: ['plan-1'],
      stageIds: ['stage-1'],
      reasonCodes: ['new_card'],
      availability: 'ready',
      rank: 1,
      estimatedMinutes: 4,
      memoryVersion: 0,
      ruleVersion: 'review-queue-v1',
    },
  ],
  candidateCount: 5,
  deferredCount: 3,
  generatedAt: NOW,
  ruleVersion: 'review-queue-v1',
});

describe('evaluateReviewPlanDeterministically', () => {
  it('连续两次困难或重来时生成带真实 Attempt 证据的重点诊断', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [
        buildAttempt('attempt-1', 'hard', -2_000),
        buildAttempt('attempt-2', 'again', -1_000),
      ],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(evaluation.triggerReasons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'repeated_difficulty' }),
      ])
    );
    expect(evaluation.diagnoses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'repeated-difficulty:card-1',
          tone: 'focus',
          source: 'aggregate',
          evidence: [
            { kind: 'practice_attempt', attemptId: 'attempt-1' },
            { kind: 'practice_attempt', attemptId: 'attempt-2' },
            { kind: 'card', cardId: 'card-1' },
          ],
        }),
      ])
    );
  });

  it('共享卡在当前版本创建后可消费其他计划来源的同卡练习', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [
        {
          ...buildAttempt('attempt-other-1', 'hard', -2_000),
          planId: 'plan-other',
          planVersionId: 'version-other',
        },
        {
          ...buildAttempt('attempt-other-2', 'again', -1_000),
          planId: 'plan-other',
          planVersionId: 'version-other',
        },
      ],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(evaluation.evaluatedAttemptIds).toEqual([
      'attempt-other-1',
      'attempt-other-2',
    ]);
    expect(evaluation.diagnoses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'repeated-difficulty:card-1' }),
      ])
    );
  });

  it('其他计划卡片的 FSRS 状态不改变当前计划评估指纹', () => {
    const unrelatedMemoryState = {
      cardId: 'card-other',
      state: 'review',
      dueAt: NOW,
      stability: 2,
      difficulty: 5,
      elapsedDays: 1,
      scheduledDays: 2,
      learningSteps: 0,
      repetitions: 2,
      lapses: 0,
      schedulerVersion: 'fsrs-v1',
      version: 1,
    } satisfies CardMemoryState;
    const baseInput = {
      bundle: buildBundle(),
      attempts: [],
      reviewsByAttemptId: {},
      now: NOW,
    };

    expect(
      evaluateReviewPlanDeterministically(baseInput).inputFingerprint
    ).toBe(
      evaluateReviewPlanDeterministically({
        ...baseInput,
        memoryStates: [unrelatedMemoryState],
      }).inputFingerprint
    );
  });

  it('没有文字或音频证据的完成态记录不触发计划诊断', () => {
    const emptyAttempt = {
      ...buildAttempt('attempt-empty', 'again', -2_000),
      answerText: '   ',
      audioBindings: [],
    };
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [
        emptyAttempt,
        {
          ...emptyAttempt,
          id: 'attempt-empty-2',
          startedAt: NOW - 1_000,
          completedAt: NOW - 500,
        },
      ],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(evaluation.evaluatedAttemptIds).toEqual([]);
    expect(evaluation.diagnoses).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'repeated-difficulty:card-1' }),
      ])
    );
  });

  it('队列发生顺延时生成调度诊断并记录顺延数量', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [],
      reviewsByAttemptId: {},
      queue: buildQueue(),
      now: NOW,
    });

    expect(evaluation.diagnoses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'queue-overload',
          tone: 'watch',
          source: 'scheduler',
          evidence: [
            { kind: 'metric', metricId: 'deferred_card_count', value: 3 },
          ],
        }),
      ])
    );
  });

  it('全局队列顺延不归因给没有入队项目的其他计划', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [],
      reviewsByAttemptId: {},
      queue: {
        ...buildQueue(),
        items: buildQueue().items.map(item => ({
          ...item,
          planIds: ['plan-other'],
        })),
      },
      now: NOW,
    });

    expect(evaluation.diagnoses).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'queue-overload' }),
      ])
    );
  });

  it('多次练习但AI复盘覆盖不足时只报告真实覆盖率', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [
        buildAttempt('attempt-1', 'good', -3_000),
        buildAttempt('attempt-2', 'good', -2_000, 'card-2'),
        buildAttempt('attempt-3', 'good', -1_000),
      ],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(evaluation.diagnoses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'ai-coverage-gap',
          tone: 'watch',
          source: 'aggregate',
          evidence: [
            { kind: 'metric', metricId: 'ai_review_coverage', value: 0 },
          ],
        }),
      ])
    );
  });

  it('当前阶段已有练习但连续三天没有新证据时报告阶段停滞', () => {
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts: [buildAttempt('attempt-old', 'hard', -4 * 86_400_000)],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(evaluation.diagnoses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'stage-stagnation:stage-1',
          tone: 'watch',
          source: 'aggregate',
          evidence: expect.arrayContaining([
            { kind: 'practice_attempt', attemptId: 'attempt-old' },
            { kind: 'metric', metricId: 'inactive_days', value: 4 },
          ]),
        }),
      ])
    );
  });

  it('计划超过原定周期且仍有活动时生成计划逾期诊断', () => {
    const bundle = buildBundle();
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: {
        ...bundle,
        version: { ...bundle.version, durationDays: 5 },
      },
      attempts: [buildAttempt('attempt-overdue', 'good', -1_000)],
      reviewsByAttemptId: {},
      now: NOW,
    });

    expect(evaluation.triggerReasons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'plan_overdue' }),
      ])
    );
    const diagnosis = evaluation.diagnoses.find(
      item => item.id === 'plan-overdue'
    );
    expect(diagnosis?.detail).toContain('超过原定周期');
  });

  it('最近两次AI评分均值比前两次下降至少十分时报告趋势下降', () => {
    const attempts = [1, 2, 3, 4].map(index =>
      buildAttempt(`attempt-${index}`, 'good', index * 1_000 - 5_000)
    );
    const reviewsByAttemptId = Object.fromEntries(
      [86, 82, 68, 66].map((score, index) => [
        `attempt-${index + 1}`,
        {
          status: 'ready',
          scoreProfile: { totalScore: score },
        } as CardReviewMetadata,
      ])
    );
    const evaluation = evaluateReviewPlanDeterministically({
      bundle: buildBundle(),
      attempts,
      reviewsByAttemptId,
      now: NOW,
    });

    expect(evaluation.diagnoses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'ai-score-decline',
          tone: 'focus',
          source: 'aggregate',
          evidence: expect.arrayContaining([
            { kind: 'metric', metricId: 'ai_score_decline', value: 17 },
          ]),
        }),
      ])
    );
  });

  it('相同事实产生稳定指纹，新增练习后产生新评估输入', () => {
    const input = {
      bundle: buildBundle(),
      attempts: [buildAttempt('attempt-1', 'good', -1_000)],
      reviewsByAttemptId: {},
      now: NOW,
    };
    const first = evaluateReviewPlanDeterministically(input);
    const repeated = evaluateReviewPlanDeterministically(input);
    const changed = evaluateReviewPlanDeterministically({
      ...input,
      attempts: [
        ...input.attempts,
        buildAttempt('attempt-2', 'hard', -500),
      ],
    });

    expect(repeated.inputFingerprint).toBe(first.inputFingerprint);
    expect(changed.inputFingerprint).not.toBe(first.inputFingerprint);
    expect(first.aiStatus).toBe('not_requested');
    expect(first.triggerMode).toBe('automatic');
  });
});
