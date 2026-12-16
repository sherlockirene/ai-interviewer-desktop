// 计划 AI 诊断的触发、持久化顺序、冷却和并发幂等测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanAiDiagnosisResult,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanEvaluation,
} from 'shared/review-plan/types';
import { ReviewPlanAiDiagnosisService } from '../ReviewPlanAiDiagnosisService';
import type { ReviewPlanAiDiagnosisServiceDependencies } from '../ReviewPlanAiDiagnosisService';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type {
  AiTaskDeliveryContext,
} from 'renderer/application/flows/ai/aiTaskOutcome';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import {
  acquireReviewPlanOperation,
  releaseReviewPlanOperation,
} from '../reviewPlanOperationLock';

type ExecuteDiagnosis =
  ReviewPlanAiDiagnosisServiceDependencies['executeDiagnosis'];

const DAY_MS = 86_400_000;

const createEvaluation = (
  /** 覆盖默认评估字段。 */ overrides: Partial<ReviewPlanEvaluation> = {}
): ReviewPlanEvaluation => ({
  id: 'evaluation-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  windowStartAt: 1,
  windowEndAt: 10,
  evaluatedAttemptIds: ['attempt-1'],
  diagnoses: [],
  triggerMode: 'automatic',
  triggerReasons: [
    {
      code: 'repeated_difficulty',
      tone: 'focus',
      evidence: [{ kind: 'card', cardId: 'card-1' }],
    },
  ],
  aiStatus: 'not_requested',
  inputFingerprint: 'fingerprint-1',
  createdAt: 10,
  ...overrides,
});

const snapshot = {
  plan: {},
  execution: {},
  stages: [],
  triggers: [],
  evidenceCards: [],
  inputCompleteness: {},
} as unknown as ReviewPlanDiagnosisTaskInput;

const readyResult: ReviewPlanAiDiagnosisResult = {
  status: 'ready',
  proposal: {
    summary: '连续困难集中在同一组表达结构。',
    confidence: { level: 'high', reason: '证据完整。' },
    insights: [],
    actionIntents: [],
  },
};

/** 创建诊断测试使用的统一业务交付对象。 */
const createDelivery = (
  /** 中文：模拟结果契约已经解释出的诊断结果或失败原因。 */
  result: ReviewPlanAiDiagnosisResult | Error,
  /** 中文：可选的公共提交上下文，用于模拟请求失效。 */
  context?: AiTaskDeliveryContext
): AiTaskBusinessDelivery<ReviewPlanAiDiagnosisResult> =>
  createAiTaskBusinessDelivery({
    outcome:
      result instanceof Error
        ? { status: 'failed', error: result }
        : { status: 'complete', result, terminalReason: 'completed' },
    // 中文：诊断成功或失败都属于同一份独立计划诊断请求。
    presentationScope: createTestAiTaskPresentationScope({
      sessionId: 'session-1',
      taskType: 'review-plan-diagnosis',
      target: 'plan',
      requestIdPrefix: 'review-plan-diagnosis',
    }),
    context: context ?? {
      canCommit: vi.fn(() => true),
      acceptCommit: vi.fn(() => true),
      runGuardedCommit: vi.fn(async operation => operation()),
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn(async committed => committed !== false),
    },
  });

const createHarness = (
  /** 测试覆盖的执行结果或异常。 */ result: ReviewPlanAiDiagnosisResult | Error =
    readyResult
) => {
  const calls: string[] = [];
  const executeDiagnosis = vi.fn(
    async (
      /** 中文：测试用的计划诊断输入。 */
      _input: Parameters<
        ReviewPlanAiDiagnosisServiceDependencies['executeDiagnosis']
      >[0],
      /** 中文：测试用的统一业务结果 Handler。 */
      handler: Parameters<
        ReviewPlanAiDiagnosisServiceDependencies['executeDiagnosis']
      >[1]
    ): ReturnType<
      ReviewPlanAiDiagnosisServiceDependencies['executeDiagnosis']
    > => {
      calls.push('execute');
      return handler.handle(createDelivery(result));
    }
  );
  const saveArtifact = vi.fn(async (value: any) => {
    calls.push('artifact');
    return value;
  });
  const saveEvaluation = vi.fn(async (value: ReviewPlanEvaluation) => {
    calls.push(`evaluation:${value.aiStatus}`);
    return value;
  });
  return {
    calls,
    executeDiagnosis,
    saveArtifact,
    saveEvaluation,
    service: new ReviewPlanAiDiagnosisService({
      executeDiagnosis,
      saveArtifact,
      saveEvaluation,
      now: () => DAY_MS * 10,
    }),
  };
};

describe('ReviewPlanAiDiagnosisService', () => {
  it('风险触发先保存pending，随后产物先于ready评估关联落库', async () => {
    const harness = createHarness();
    const result = await harness.service.diagnose({
      evaluation: createEvaluation(),
      snapshot,
    });

    expect(result.aiStatus).toBe('ready');
    expect(result.aiArtifactId).toBe('review-plan-diagnosis:evaluation-1');
    expect(harness.calls).toEqual([
      'evaluation:pending',
      'execute',
      'artifact',
      'evaluation:ready',
    ]);
  });

  it('稳定推进不自动调用AI，手动请求则允许调用', async () => {
    const harness = createHarness();
    const stable = createEvaluation({
      triggerReasons: [
        {
          code: 'progress_checkpoint',
          tone: 'stable',
          evidence: [{ kind: 'metric', metricId: 'attempt_count', value: 3 }],
        },
      ],
    });

    await expect(
      harness.service.diagnose({ evaluation: stable, snapshot })
    ).resolves.toBe(stable);
    expect(harness.executeDiagnosis).not.toHaveBeenCalled();

    await harness.service.diagnose({
      evaluation: { ...stable, triggerMode: 'manual' },
      snapshot,
    });
    expect(harness.executeDiagnosis).toHaveBeenCalledTimes(1);
  });

  it('自动诊断一天只调用一次，手动请求绕过冷却', async () => {
    const harness = createHarness();
    const recent = createEvaluation({
      id: 'evaluation-recent',
      inputFingerprint: 'older-fingerprint',
      aiStatus: 'ready',
      aiArtifactId: 'artifact-recent',
      createdAt: DAY_MS * 10 - 1_000,
    });
    const automatic = createEvaluation({ inputFingerprint: 'new-fingerprint' });

    await expect(
      harness.service.diagnose({
        evaluation: automatic,
        snapshot,
        latestEvaluation: recent,
      })
    ).resolves.toBe(automatic);
    expect(harness.executeDiagnosis).not.toHaveBeenCalled();

    await harness.service.diagnose({
      evaluation: { ...automatic, triggerMode: 'manual' },
      snapshot,
      latestEvaluation: recent,
    });
    expect(harness.executeDiagnosis).toHaveBeenCalledTimes(1);
  });

  it('重启恢复同指纹pending状态时不被自动冷却拦截', async () => {
    const harness = createHarness();
    const pending = createEvaluation({
      aiStatus: 'pending',
      createdAt: DAY_MS * 10 - 1_000,
    });

    await harness.service.diagnose({
      evaluation: pending,
      snapshot,
      latestEvaluation: pending,
    });

    expect(harness.executeDiagnosis).toHaveBeenCalledTimes(1);
  });

  it('稳定推进的同指纹pending状态也必须在重启后自动恢复', async () => {
    const harness = createHarness();
    const pending = createEvaluation({
      aiStatus: 'pending',
      createdAt: DAY_MS * 10 - 1_000,
      triggerReasons: [
        {
          code: 'progress_checkpoint',
          tone: 'stable',
          evidence: [{ kind: 'metric', metricId: 'attempt_count', value: 3 }],
        },
      ],
    });

    const result = await harness.service.diagnose({
      evaluation: pending,
      snapshot,
      latestEvaluation: pending,
    });

    expect(result.aiStatus).toBe('ready');
    expect(harness.executeDiagnosis).toHaveBeenCalledTimes(1);
  });

  it('相同指纹复用已有结果，同一计划并发请求共用一个Promise', async () => {
    const harness = createHarness();
    const existing = createEvaluation({
      aiStatus: 'partial',
      aiArtifactId: 'artifact-existing',
    });
    await expect(
      harness.service.diagnose({
        evaluation: createEvaluation(),
        snapshot,
        latestEvaluation: existing,
      })
    ).resolves.toBe(existing);

    let release: (() => void) | undefined;
    harness.executeDiagnosis.mockImplementationOnce(
      (
        /** 中文：测试用的计划诊断输入。 */
        _input: Parameters<ExecuteDiagnosis>[0],
        /** 中文：测试用的统一业务结果 Handler。 */
        handler: Parameters<ExecuteDiagnosis>[1]
      ) =>
        new Promise<ReviewPlanEvaluation>((resolve, reject) => {
          release = () => {
            void Promise.resolve(handler.handle(createDelivery(readyResult))).then(
              resolve,
              reject
            );
          };
        })
    );
    const changed = createEvaluation({ inputFingerprint: 'changed' });
    const first = harness.service.diagnose({ evaluation: changed, snapshot });
    const second = harness.service.diagnose({ evaluation: changed, snapshot });
    await vi.waitFor(() =>
      expect(harness.executeDiagnosis).toHaveBeenCalledTimes(1)
    );
    release?.();
    expect(await first).toEqual(await second);
    expect(harness.executeDiagnosis).toHaveBeenCalledTimes(1);
  });

  it('计划正在调整时拒绝并发诊断，不覆盖调整操作', async () => {
    const harness = createHarness();
    expect(acquireReviewPlanOperation('plan-1', 'adjustment')).toBe(true);

    await expect(
      harness.service.diagnose({ evaluation: createEvaluation(), snapshot })
    ).rejects.toThrow('review_plan_operation_in_progress');

    releaseReviewPlanOperation('plan-1');
    expect(harness.executeDiagnosis).not.toHaveBeenCalled();
  });

  it('公共交付上下文失效时不保存迟到的诊断产物', async () => {
    const harness = createHarness();
    const deliveryContext: AiTaskDeliveryContext = {
      canCommit: () => false,
      acceptCommit: () => false,
      runGuardedCommit: vi.fn().mockResolvedValue(false),
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn().mockResolvedValue(false),
    };
    harness.executeDiagnosis.mockImplementationOnce(
      async (
        /** 中文：测试用的计划诊断输入。 */
        _input: Parameters<ExecuteDiagnosis>[0],
        /** 中文：测试用的统一业务结果 Handler。 */
        handler: Parameters<ExecuteDiagnosis>[1]
      ): ReturnType<ExecuteDiagnosis> =>
        handler.handle(createDelivery(readyResult, deliveryContext))
    );

    const saved = await harness.service.diagnose({
      evaluation: createEvaluation(),
      snapshot,
    });

    expect(saved.aiStatus).toBe('pending');
    expect(harness.saveArtifact).not.toHaveBeenCalled();
    expect(harness.saveEvaluation).toHaveBeenCalledTimes(1);
  });

  it('公共交付上下文在请求异常时失效，不把旧请求覆盖为失败', async () => {
    const harness = createHarness(new Error('provider_failed'));
    const deliveryContext: AiTaskDeliveryContext = {
      canCommit: () => false,
      acceptCommit: () => false,
      runGuardedCommit: vi.fn().mockResolvedValue(false),
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn().mockResolvedValue(false),
    };
    harness.executeDiagnosis.mockImplementationOnce(
      async (
        /** 中文：测试用的计划诊断输入。 */
        _input: Parameters<ExecuteDiagnosis>[0],
        /** 中文：测试用的统一业务结果 Handler。 */
        handler: Parameters<ExecuteDiagnosis>[1]
      ): ReturnType<ExecuteDiagnosis> =>
        handler.handle(
          createDelivery(new Error('provider_failed'), deliveryContext)
        )
    );

    const saved = await harness.service.diagnose({
      evaluation: createEvaluation(),
      snapshot,
    });

    expect(saved.aiStatus).toBe('pending');
    expect(harness.saveEvaluation).toHaveBeenCalledTimes(1);
  });

  it('失败结果也必须通过公共受保护提交边界', async () => {
    const harness = createHarness();
    const acceptCommit = vi.fn().mockReturnValue(false);
    const completeCommit = vi.fn().mockResolvedValue(false);
    const runGuardedCommit = vi.fn(async operation => operation());
    const deliveryContext: AiTaskDeliveryContext = {
      canCommit: vi.fn().mockReturnValue(true),
      acceptCommit,
      runGuardedCommit,
      registerAfterCommit: vi.fn(),
      completeCommit,
    };
    harness.executeDiagnosis.mockImplementationOnce(
      async (
        /** 中文：测试用的计划诊断输入。 */
        _input: Parameters<ExecuteDiagnosis>[0],
        /** 中文：测试用的统一业务结果 Handler。 */
        handler: Parameters<ExecuteDiagnosis>[1]
      ): ReturnType<ExecuteDiagnosis> =>
        handler.handle(
          createDelivery(
            { status: 'failed', errorCode: 'invalid_ai_result' },
            deliveryContext
          )
        )
    );

    const saved = await harness.service.diagnose({
      evaluation: createEvaluation(),
      snapshot,
    });

    expect(saved.aiStatus).toBe('failed');
    expect(runGuardedCommit).toHaveBeenCalledOnce();
    expect(acceptCommit).not.toHaveBeenCalled();
    expect(completeCommit).not.toHaveBeenCalled();
  });

  it.each([
    ['partial', { status: 'partial', proposal: readyResult.proposal }],
    ['failed', new Error('provider_failed')],
  ] as const)('把%s结果持久化且不破坏确定性诊断', async (status, result) => {
    const harness = createHarness(result as ReviewPlanAiDiagnosisResult | Error);
    const evaluation = createEvaluation();
    const saved = await harness.service.diagnose({ evaluation, snapshot });

    expect(saved.aiStatus).toBe(status);
    expect(saved.diagnoses).toEqual(evaluation.diagnoses);
    if (status === 'failed') {
      expect(saved.aiErrorCode).toBe('review_plan_ai_diagnosis_failed');
      expect(harness.saveArtifact).not.toHaveBeenCalled();
    }
  });
});
