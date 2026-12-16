// 复习计划评估计算、幂等保存与最新结果恢复测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  CardMemoryState,
  CardReviewLog,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { refreshReviewPlanEvaluation } from '../ReviewPlanEvaluationCoordinator';
import {
  buildLifecycleAttempt,
  buildLifecycleBundle,
  LIFECYCLE_NOW,
} from './reviewPlanLifecycleScenario';

const bundle = {
  plan: { id: 'plan-1' },
  version: { id: 'version-1', createdAt: 1 },
  cards: [],
  stages: [],
} as unknown as ReviewPlanVersionBundle;

describe('refreshReviewPlanEvaluation', () => {
  it('把 FSRS 记忆状态和迁移日志传给确定性评估', async () => {
    const memoryStates = [
      {
        cardId: 'card-1',
        state: 'review',
        dueAt: 20,
        stability: 2,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 2,
        learningSteps: 0,
        repetitions: 2,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 1,
      } satisfies CardMemoryState,
    ];
    const reviewLogs = [
      {
        id: 'log-1',
        cardId: 'card-1',
        attemptId: 'attempt-1',
        rating: 'good',
        reviewedAt: 10,
        stateBefore: memoryStates[0],
        stateAfter: { ...memoryStates[0], version: 2 },
        schedulerVersion: 'fsrs-v1',
      } satisfies CardReviewLog,
    ];
    const generated = {
      id: 'evaluation-facts',
      planId: 'plan-1',
      planVersionId: 'version-1',
      windowStartAt: 1,
      windowEndAt: 20,
      evaluatedAttemptIds: [],
      diagnoses: [],
      triggerMode: 'automatic' as const,
      triggerReasons: [],
      aiStatus: 'not_requested' as const,
      inputFingerprint: 'facts',
      createdAt: 20,
    };
    const evaluate = vi.fn(() => generated);

    await refreshReviewPlanEvaluation({
      bundle,
      attempts: [],
      reviewsByAttemptId: {},
      memoryStates,
      reviewLogs,
      now: 20,
      getLatestEvaluation: vi.fn(async () => null),
      saveEvaluation: vi.fn(async () => generated),
      evaluate,
    });

    expect(evaluate).toHaveBeenCalledWith(
      expect.objectContaining({ memoryStates, reviewLogs })
    );
  });

  it('相同输入复用已持久化评估而不覆盖未来AI增强结果', async () => {
    const existing = {
      id: 'evaluation-existing',
      planId: 'plan-1',
      planVersionId: 'version-1',
      windowStartAt: 1,
      windowEndAt: 10,
      evaluatedAttemptIds: [],
      diagnoses: [],
      triggerMode: 'automatic' as const,
      triggerReasons: [],
      aiStatus: 'ready' as const,
      aiArtifactId: 'artifact-ai-1',
      inputFingerprint: 'same-fingerprint',
      createdAt: 10,
    };
    const saveEvaluation = vi.fn();

    const result = await refreshReviewPlanEvaluation({
      bundle,
      attempts: [],
      reviewsByAttemptId: {},
      now: 20,
      getLatestEvaluation: vi.fn(async () => existing),
      saveEvaluation,
      evaluate: () => ({
        ...existing,
        id: 'evaluation-local',
        aiStatus: 'not_requested',
        aiArtifactId: undefined,
      }),
    });

    expect(result).toBe(existing);
    expect(saveEvaluation).not.toHaveBeenCalled();
  });

  it('输入事实改变后保存并返回新的确定性评估', async () => {
    const generated = {
      id: 'evaluation-new',
      planId: 'plan-1',
      planVersionId: 'version-1',
      windowStartAt: 1,
      windowEndAt: 20,
      evaluatedAttemptIds: ['attempt-1'],
      diagnoses: [],
      triggerMode: 'automatic' as const,
      triggerReasons: [],
      aiStatus: 'not_requested' as const,
      inputFingerprint: 'new-fingerprint',
      createdAt: 20,
    };
    const saveEvaluation = vi.fn(async () => generated);

    const result = await refreshReviewPlanEvaluation({
      bundle,
      attempts: [],
      reviewsByAttemptId: {},
      now: 20,
      getLatestEvaluation: vi.fn(async () => ({
        ...generated,
        id: 'evaluation-old',
        inputFingerprint: 'old-fingerprint',
      })),
      saveEvaluation,
      evaluate: () => generated,
    });

    expect(saveEvaluation).toHaveBeenCalledWith(generated);
    expect(result).toEqual(generated);
  });

  it('保存确定性评估后交给可选AI增强端口且返回增强结果', async () => {
    const generated = {
      id: 'evaluation-new',
      planId: 'plan-1',
      planVersionId: 'version-1',
      windowStartAt: 1,
      windowEndAt: 20,
      evaluatedAttemptIds: [],
      diagnoses: [],
      triggerMode: 'automatic' as const,
      triggerReasons: [],
      aiStatus: 'not_requested' as const,
      inputFingerprint: 'new-fingerprint',
      createdAt: 20,
    };
    const enhanced = {
      ...generated,
      aiStatus: 'ready' as const,
      aiArtifactId: 'artifact-1',
    };
    const enhanceEvaluation = vi.fn(async () => enhanced);

    await expect(
      refreshReviewPlanEvaluation({
        bundle,
        attempts: [],
        reviewsByAttemptId: {},
        now: 20,
        getLatestEvaluation: vi.fn(async () => null),
        saveEvaluation: vi.fn(async () => generated),
        evaluate: () => generated,
        enhanceEvaluation,
      })
    ).resolves.toEqual(enhanced);
    expect(enhanceEvaluation).toHaveBeenCalledWith(generated, null);
  });

  it('重启后同指纹pending评估仍交给增强端口恢复', async () => {
    const pending = createEvaluationForRecovery();
    const enhanceEvaluation = vi.fn(async value => ({
      ...value,
      aiStatus: 'failed' as const,
    }));

    await refreshReviewPlanEvaluation({
      bundle,
      attempts: [],
      reviewsByAttemptId: {},
      now: 30,
      getLatestEvaluation: vi.fn(async () => pending),
      saveEvaluation: vi.fn(),
      evaluate: () => ({ ...pending, aiStatus: 'not_requested' }),
      enhanceEvaluation,
    });

    expect(enhanceEvaluation).toHaveBeenCalledWith(pending, pending);
  });

  it('完成一次练习后刷新诊断并在重新创建协调端口后复用结果', async () => {
    const lifecycleBundle = buildLifecycleBundle({
      planId: 'plan-lifecycle',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 1_000,
      cardIds: ['card-1'],
    });
    const values = new Map<string, ReviewPlanEvaluation>();
    const saveEvaluation = vi.fn(async (value: ReviewPlanEvaluation) => {
      values.set(value.planId, value);
      return value;
    });
    const ports = {
      getLatestEvaluation: async (planId: string) =>
        values.get(planId) ?? null,
      saveEvaluation,
    };
    const initial = await refreshReviewPlanEvaluation({
      ...ports,
      bundle: lifecycleBundle,
      attempts: [],
      reviewsByAttemptId: {},
      now: LIFECYCLE_NOW,
    });
    const completed = buildLifecycleAttempt({
      id: 'attempt-lifecycle',
      cardId: 'card-1',
      planId: lifecycleBundle.plan.id,
      planVersionId: lifecycleBundle.version.id,
      completedAt: LIFECYCLE_NOW + 1_000,
    });
    const refreshed = await refreshReviewPlanEvaluation({
      ...ports,
      bundle: lifecycleBundle,
      attempts: [completed],
      reviewsByAttemptId: {},
      now: LIFECYCLE_NOW + 1_000,
    });
    const saveCountBeforeRestart = saveEvaluation.mock.calls.length;
    const restored = await refreshReviewPlanEvaluation({
      getLatestEvaluation: ports.getLatestEvaluation,
      saveEvaluation,
      bundle: lifecycleBundle,
      attempts: [completed],
      reviewsByAttemptId: {},
      now: LIFECYCLE_NOW + 2_000,
    });

    expect(initial.diagnoses).toEqual([]);
    expect(refreshed.diagnoses.map(item => item.id)).toEqual([
      'progress-checkpoint',
    ]);
    expect(restored).toBe(refreshed);
    expect(saveEvaluation).toHaveBeenCalledTimes(saveCountBeforeRestart);
  });
});

const createEvaluationForRecovery = (): ReviewPlanEvaluation => ({
  id: 'evaluation-pending',
  planId: 'plan-1',
  planVersionId: 'version-1',
  windowStartAt: 1,
  windowEndAt: 20,
  evaluatedAttemptIds: [],
  diagnoses: [],
  triggerMode: 'automatic',
  triggerReasons: [
    { code: 'queue_overload', tone: 'watch', evidence: [] },
  ],
  aiStatus: 'pending',
  inputFingerprint: 'pending-fingerprint',
  createdAt: 20,
});
