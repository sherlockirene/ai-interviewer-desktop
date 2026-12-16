// 总览诊断控制器的数据装配、Graph 恢复和 Artifact 读取测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanAiDiagnosisResult,
  ReviewPlanArtifact,
  ReviewPlanEvaluation,
} from 'shared/review-plan/types';
import { createReviewPlanDiagnosisController } from '../useReviewPlanDiagnosisController';

const evaluation: ReviewPlanEvaluation = {
  id: 'evaluation-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  windowStartAt: 1,
  windowEndAt: 2,
  evaluatedAttemptIds: [],
  diagnoses: [],
  triggerMode: 'automatic',
  triggerReasons: [
    { code: 'queue_overload', tone: 'watch', evidence: [] },
  ],
  aiStatus: 'not_requested',
  inputFingerprint: 'fingerprint-1',
  createdAt: 2,
};

const aiResult: ReviewPlanAiDiagnosisResult = {
  status: 'ready',
  proposal: {
    summary: '需要降低今日负载。',
    confidence: { level: 'high', reason: '证据完整。' },
    insights: [],
    actionIntents: [],
  },
};

describe('createReviewPlanDiagnosisController', () => {
  it('手动重新生成时忽略旧诊断checkpoint并重新派发AI请求', async () => {
    const manualEvaluation: ReviewPlanEvaluation = {
      ...evaluation,
      triggerMode: 'manual',
      aiStatus: 'pending',
      aiArtifactId: 'artifact-old',
    };
    const diagnose = vi.fn(async () => ({
      ...manualEvaluation,
      aiStatus: 'ready' as const,
      aiArtifactId: 'artifact-new',
    }));
    const buildSnapshot = vi.fn(() => ({
      status: 'ready' as const,
      snapshot: {
        plan: {},
        execution: {},
        stages: [],
        triggers: [],
        evidenceCards: [],
        inputCompleteness: {},
      } as never,
      referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
      estimatedTokens: 10,
    }));
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => ({
          threadId: 'review-plan:evaluate:plan-1:fingerprint-1',
          graphSchemaVersion: 1,
          state: {
            planId: 'plan-1',
            baseVersionId: 'version-1',
            operation: 'evaluate',
            evaluationId: 'evaluation-old',
            inputFingerprint: 'fingerprint-1',
            aiArtifactId: 'artifact-old',
            retryCount: 0,
            graphSchemaVersion: 1,
          },
          updatedAt: 1,
        })),
        saveGraphCheckpoint: vi.fn(async (value: any) => value),
        saveEvaluation: vi.fn(async value => value),
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: { diagnose } as never,
      buildSnapshot,
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation: manualEvaluation,
      latestEvaluation: manualEvaluation,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      reviewLogs: [],
      now: 100,
    });

    expect(diagnose).toHaveBeenCalledTimes(1);
    expect(buildSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ reviewLogs: [] })
    );
    expect(result.aiArtifactId).toBe('artifact-new');
    expect(result.aiStatus).toBe('ready');
  });

  it('使用统一预算构建快照，经Graph执行诊断并保存轻量checkpoint', async () => {
    const diagnose = vi.fn(async () => ({
      ...evaluation,
      aiStatus: 'ready' as const,
      aiArtifactId: 'artifact-1',
    }));
    const saveGraphCheckpoint = vi.fn(async (value: any) => value);
    const buildSnapshot = vi.fn(() => ({
      status: 'ready' as const,
      snapshot: {
        plan: {},
        execution: {},
        stages: [],
        triggers: [],
        evidenceCards: [],
        inputCompleteness: {
          availableCardCount: 1,
          includedCardCount: 1,
          availableAttemptCount: 0,
          includedAttemptCount: 0,
          budgetLimited: false,
        },
      } as never,
      referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
      estimatedTokens: 10,
    }));
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => null),
        saveGraphCheckpoint,
        saveEvaluation: vi.fn(async value => value),
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: { diagnose } as never,
      buildSnapshot,
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation,
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(buildSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ inputBudgetTokens: 7_000 })
    );
    expect(diagnose).toHaveBeenCalledWith(
      expect.objectContaining({
        evaluation,
        referenceMap: expect.any(Object),
      })
    );
    expect(result.aiArtifactId).toBe('artifact-1');
    expect(saveGraphCheckpoint).toHaveBeenCalledWith(
      expect.objectContaining({
        threadId: 'review-plan:evaluate:plan-1:fingerprint-1',
        state: expect.not.objectContaining({ snapshot: expect.anything() }),
      })
    );
  });

  it('checkpoint 已有关联诊断产物时恢复产物状态而不返回过期评估', async () => {
    const checkpoint = {
      threadId: 'review-plan:evaluate:plan-1:fingerprint-1',
      graphSchemaVersion: 1,
      state: {
        planId: 'plan-1',
        baseVersionId: 'version-1',
        operation: 'evaluate' as const,
        evaluationId: evaluation.id,
        inputFingerprint: evaluation.inputFingerprint,
        aiArtifactId: 'artifact-recovered',
        retryCount: 0,
        graphSchemaVersion: 1,
        validationStatus: 'valid' as const,
      },
      updatedAt: 3,
    };
    const diagnose = vi.fn();
    const buildSnapshot = vi.fn(() => ({
      status: 'ready' as const,
      snapshot: {
        plan: {}, execution: {}, stages: [], triggers: [], evidenceCards: [],
        inputCompleteness: {},
      } as never,
      referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
      estimatedTokens: 10,
    }));
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => checkpoint),
        saveGraphCheckpoint: vi.fn(async (value: any) => value),
        saveEvaluation: vi.fn(async value => value),
        getArtifact: vi.fn(async id =>
          id === 'artifact-recovered'
            ? ({
                id,
                kind: 'plan_diagnosis',
                payload: aiResult,
                inputFingerprint: evaluation.inputFingerprint,
                createdAt: 3,
              } as ReviewPlanArtifact)
            : null
        ),
      } as never,
      diagnosisService: { diagnose } as never,
      buildSnapshot,
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation,
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(diagnose).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      aiArtifactId: 'artifact-recovered',
      aiStatus: 'ready',
    });
  });

  it('checkpoint 版本或评估身份不匹配时重新执行诊断而不复用旧产物', async () => {
    const nextEvaluation: ReviewPlanEvaluation = {
      ...evaluation,
      id: 'evaluation-2',
      planVersionId: 'version-2',
      aiStatus: 'pending',
    };
    const diagnose = vi.fn(async () => ({
      ...nextEvaluation,
      aiStatus: 'ready' as const,
      aiArtifactId: 'artifact-new',
    }));
    const buildSnapshot = vi.fn(() => ({
      status: 'ready' as const,
      snapshot: {
        plan: {},
        execution: {},
        stages: [],
        triggers: [],
        evidenceCards: [],
        inputCompleteness: {},
      } as never,
      referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
      estimatedTokens: 10,
    }));
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => ({
          threadId: 'review-plan:evaluate:plan-1:fingerprint-1',
          graphSchemaVersion: 1,
          state: {
            planId: 'plan-1',
            baseVersionId: 'version-1',
            operation: 'evaluate',
            evaluationId: 'evaluation-old',
            inputFingerprint: 'fingerprint-1',
            aiArtifactId: 'artifact-old',
            retryCount: 0,
            graphSchemaVersion: 1,
          },
          updatedAt: 1,
        })),
        saveGraphCheckpoint: vi.fn(async (value: any) => value),
        saveEvaluation: vi.fn(async value => value),
        getArtifact: vi.fn(async () => ({
          id: 'artifact-old',
          kind: 'plan_diagnosis',
          payload: aiResult,
          inputFingerprint: 'fingerprint-1',
          createdAt: 1,
        })),
      } as never,
      diagnosisService: { diagnose } as never,
      buildSnapshot,
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' }, version: { id: 'version-2' } } as never,
      evaluation: nextEvaluation,
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(diagnose).toHaveBeenCalledTimes(1);
    expect(result.aiArtifactId).toBe('artifact-new');
  });

  it('核心输入超预算时保存failed而不调用AI', async () => {
    const diagnose = vi.fn();
    const saveEvaluation = vi.fn(async value => value);
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => null),
        saveGraphCheckpoint: vi.fn(),
        saveEvaluation,
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: { diagnose } as never,
      buildSnapshot: vi.fn(() => ({
        status: 'budget_insufficient' as const,
        errorCode: 'diagnosis_input_budget_insufficient' as const,
        requiredTokens: 100,
        budgetTokens: 50,
      })),
      resolveInputBudgetTokens: () => 50,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation,
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(diagnose).not.toHaveBeenCalled();
    expect(result.aiStatus).toBe('failed');
    expect(result.aiErrorCode).toBe('diagnosis_input_budget_insufficient');
  });

  it('诊断 checkpoint 持久化异常时结束 pending 并返回 failed', async () => {
    const saveEvaluation = vi.fn(async value => value);
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => null),
        saveGraphCheckpoint: vi.fn(async () => {
          throw new Error('checkpoint_write_failed');
        }),
        saveEvaluation,
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: {
        diagnose: vi.fn(async () => ({
          ...evaluation,
          aiStatus: 'ready' as const,
          aiArtifactId: 'artifact-1',
        })),
      } as never,
      buildSnapshot: vi.fn(() => ({
        status: 'ready' as const,
        snapshot: {
          plan: {}, execution: {}, stages: [], triggers: [], evidenceCards: [],
          inputCompleteness: {},
        } as never,
        referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
        estimatedTokens: 10,
      })),
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation: { ...evaluation, aiStatus: 'pending' },
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(result.aiStatus).toBe('failed');
    expect(result.aiErrorCode).toBe('review_plan_diagnosis_persistence_failed');
    expect(saveEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({ aiStatus: 'failed' })
    );
  });

  it('诊断结果已经成功交付后 checkpoint 异常不得覆盖为 failed', async () => {
    let checkpointWrites = 0;
    const saveEvaluation = vi.fn(async value => value);
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => null),
        saveGraphCheckpoint: vi.fn(async () => {
          checkpointWrites += 1;
          if (checkpointWrites === 2) {
            throw new Error('completed_checkpoint_write_failed');
          }
        }),
        saveEvaluation,
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: {
        diagnose: vi.fn(async () => ({
          ...evaluation,
          aiStatus: 'ready' as const,
          aiArtifactId: 'artifact-1',
        })),
      } as never,
      buildSnapshot: vi.fn(() => ({
        status: 'ready' as const,
        snapshot: {
          plan: {}, execution: {}, stages: [], triggers: [], evidenceCards: [],
          inputCompleteness: {},
        } as never,
        referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
        estimatedTokens: 10,
      })),
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation: { ...evaluation, aiStatus: 'pending' },
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(result.aiStatus).toBe('ready');
    expect(result.aiArtifactId).toBe('artifact-1');
    expect(saveEvaluation).not.toHaveBeenCalled();
  });

  it('诊断失败已经交付后不得再次写入 failed', async () => {
    const saveEvaluation = vi.fn(async value => value);
    const diagnosedFailure: ReviewPlanEvaluation = {
      ...evaluation,
      aiStatus: 'failed',
      aiErrorCode: 'provider_error',
    };
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => null),
        saveGraphCheckpoint: vi.fn(async () => undefined),
        saveEvaluation,
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: {
        diagnose: vi.fn(async () => {
          // 中文：模拟诊断服务已经完成唯一的失败结果持久化。
          await saveEvaluation(diagnosedFailure);
          return diagnosedFailure;
        }),
      } as never,
      buildSnapshot: vi.fn(() => ({
        status: 'ready' as const,
        snapshot: {
          plan: {}, execution: {}, stages: [], triggers: [], evidenceCards: [],
          inputCompleteness: {},
        } as never,
        referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
        estimatedTokens: 10,
      })),
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation: { ...evaluation, aiStatus: 'pending' },
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(result.aiStatus).toBe('failed');
    expect(result.aiErrorCode).toBe('provider_error');
    expect(saveEvaluation).toHaveBeenCalledOnce();
  });

  it('Graph 内部诊断异常时也必须把 pending 收敛为 failed', async () => {
    const saveEvaluation = vi.fn(async value => value);
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getGraphCheckpoint: vi.fn(async () => null),
        saveGraphCheckpoint: vi.fn(async () => undefined),
        saveEvaluation,
        getArtifact: vi.fn(async () => null),
      } as never,
      diagnosisService: {
        diagnose: vi.fn(async () => {
          throw new Error('unexpected_diagnosis_failure');
        }),
      } as never,
      buildSnapshot: vi.fn(() => ({
        status: 'ready' as const,
        snapshot: {
          plan: {}, execution: {}, stages: [], triggers: [], evidenceCards: [],
          inputCompleteness: {},
        } as never,
        referenceMap: { stages: {}, cards: {}, attempts: {}, metrics: {} },
        estimatedTokens: 10,
      })),
      resolveInputBudgetTokens: () => 7_000,
      now: () => 100,
    });

    const result = await controller.enhanceEvaluation({
      bundle: { plan: { id: 'plan-1' } } as never,
      evaluation: { ...evaluation, aiStatus: 'pending' },
      latestEvaluation: null,
      attempts: [],
      reviewsByAttemptId: {},
      cardsById: {},
      memoryStates: [],
      now: 100,
    });

    expect(result.aiStatus).toBe('failed');
    expect(result.aiErrorCode).toBe('review_plan_diagnosis_failed');
  });

  it('兼容读取新包装产物和旧版直接结果', async () => {
    const artifacts = new Map<string, ReviewPlanArtifact>([
      [
        'new',
        {
          id: 'new',
          kind: 'plan_diagnosis',
          payload: { result: aiResult, inputCompleteness: { includedCardCount: 1 } },
          inputFingerprint: 'f1',
          createdAt: 1,
        },
      ],
      [
        'old',
        {
          id: 'old',
          kind: 'plan_diagnosis',
          payload: aiResult,
          inputFingerprint: 'f1',
          createdAt: 1,
        },
      ],
    ]);
    const controller = createReviewPlanDiagnosisController({
      facade: {
        getArtifact: vi.fn(async (id: string) => artifacts.get(id) ?? null),
      } as never,
      diagnosisService: {} as never,
      buildSnapshot: vi.fn(),
      resolveInputBudgetTokens: () => 1,
      now: () => 1,
    });

    await expect(controller.loadArtifact('new')).resolves.toEqual(
      expect.objectContaining({ result: aiResult })
    );
    await expect(controller.loadArtifact('old')).resolves.toEqual({
      result: aiResult,
    });
  });
});
