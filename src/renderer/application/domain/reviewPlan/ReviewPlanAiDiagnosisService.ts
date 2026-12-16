import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import { isAiTaskDiscardedError } from 'renderer/application/flows/ai/aiTaskOutcome';
import type {
  ReviewPlanAiDiagnosisResult,
  ReviewPlanArtifact,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanEvaluation,
} from 'shared/review-plan/types';
// 计划级 AI 诊断的触发、频控、持久化与并发幂等服务。
import type { ReviewPlanDiagnosisReferenceMap } from './ReviewPlanDiagnosisSnapshotBuilder';
import {
  acquireReviewPlanOperation,
  releaseReviewPlanOperation,
} from './reviewPlanOperationLock';

const DAY_MS = 86_400_000;

/** 计划 AI 诊断服务的可替换 IO 端口。 */
export interface ReviewPlanAiDiagnosisServiceDependencies {
  /** 通过统一 AI 基础设施执行一次计划诊断。 */
  executeDiagnosis: (
    input: {
      /** 真实计划标识，仅用于请求作用域。 */ planId: string;
      /** 已完成预算选择的任务输入。 */ snapshot: ReviewPlanDiagnosisTaskInput;
    },
    handler: AiTaskBusinessResultHandler<
      ReviewPlanAiDiagnosisResult,
      ReviewPlanEvaluation
    >
  ) => Promise<ReviewPlanEvaluation>;
  /** 先于评估关联持久化结构化 AI 产物。 */
  saveArtifact: (artifact: ReviewPlanArtifact) => Promise<ReviewPlanArtifact>;
  /** 保存评估的 AI 生命周期状态。 */
  saveEvaluation: (
    evaluation: ReviewPlanEvaluation
  ) => Promise<ReviewPlanEvaluation>;
  /** 统一且可测试的当前时间。 */
  now: () => number;
}

/** 发起一次诊断增强所需的确定性评估和预算快照。 */
export interface DiagnoseReviewPlanInput {
  /** 当前确定性评估。 */
  evaluation: ReviewPlanEvaluation;
  /** 实际允许发送给模型的预算化快照。 */
  snapshot: ReviewPlanDiagnosisTaskInput;
  /** 当前计划最近一次持久化评估，用于复用和自动冷却。 */
  latestEvaluation?: ReviewPlanEvaluation | null;
  /** 短证据编号到本地业务标识的安全映射，供 UI 下钻。 */
  referenceMap?: ReviewPlanDiagnosisReferenceMap;
}

const isReusable = (
  /** 已持久化的最近评估。 */ latest: ReviewPlanEvaluation | null | undefined,
  /** 当前输入指纹。 */ fingerprint: string
) =>
  latest?.inputFingerprint === fingerprint &&
  (latest.aiStatus === 'ready' || latest.aiStatus === 'partial') &&
  Boolean(latest.aiArtifactId);

const hasRiskTrigger = (/** 当前确定性评估。 */ value: ReviewPlanEvaluation) =>
  value.triggerReasons.some(
    trigger =>
      trigger.code !== 'progress_checkpoint' && trigger.tone !== 'stable'
  );

/** 编排一次不影响确定性复习流程的计划级 AI 诊断。 */
export class ReviewPlanAiDiagnosisService {
  private readonly inFlight = new Map<string, Promise<ReviewPlanEvaluation>>();

  public constructor(
    /** 所有外部副作用均通过应用层端口注入。 */
    private readonly deps: ReviewPlanAiDiagnosisServiceDependencies
  ) {}

  /** 按风险、冷却和指纹规则诊断，任何 AI 失败都返回可用确定性评估。 */
  public diagnose(
    /** 当前评估、快照和最近结果。 */ input: DiagnoseReviewPlanInput
  ): Promise<ReviewPlanEvaluation> {
    const manual = input.evaluation.triggerMode === 'manual';
    if (
      !manual &&
      isReusable(input.latestEvaluation, input.evaluation.inputFingerprint)
    ) {
      return Promise.resolve(input.latestEvaluation as ReviewPlanEvaluation);
    }
    const recoveringPending =
      input.latestEvaluation?.inputFingerprint ===
        input.evaluation.inputFingerprint &&
      input.latestEvaluation.aiStatus === 'pending';
    if (!manual && !hasRiskTrigger(input.evaluation)) {
      if (!recoveringPending) return Promise.resolve(input.evaluation);
    }
    if (
      !manual &&
      !recoveringPending &&
      input.latestEvaluation &&
      input.latestEvaluation?.aiStatus !== 'not_requested' &&
      this.deps.now() - input.latestEvaluation.createdAt < DAY_MS
    ) {
      return Promise.resolve(input.evaluation);
    }
    const key = `${input.evaluation.planId}:${input.evaluation.inputFingerprint}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    if (!acquireReviewPlanOperation(input.evaluation.planId, 'diagnosis')) {
      return Promise.reject(new Error('review_plan_operation_in_progress'));
    }
    const operation = this.execute(input).finally(() => {
      this.inFlight.delete(key);
      releaseReviewPlanOperation(input.evaluation.planId);
    });
    this.inFlight.set(key, operation);
    return operation;
  }

  private async execute(
    /** 已通过触发和冷却判断的诊断输入。 */ input: DiagnoseReviewPlanInput
  ): Promise<ReviewPlanEvaluation> {
    const pending = await this.deps.saveEvaluation({
      ...input.evaluation,
      aiStatus: 'pending',
      aiErrorCode: undefined,
    });
    try {
      return await this.deps.executeDiagnosis(
        {
          planId: pending.planId,
          snapshot: input.snapshot,
        },
        {
          handle: async (
            delivery: AiTaskBusinessDelivery<ReviewPlanAiDiagnosisResult>
          ) => {
            const result: ReviewPlanAiDiagnosisResult =
              delivery.outcome.status === 'failed'
                ? {
                    status: 'failed',
                    errorCode:
                      typeof delivery.outcome.error === 'object' &&
                      delivery.outcome.error !== null &&
                      typeof (delivery.outcome.error as { code?: unknown })
                        .code === 'string'
                        ? (delivery.outcome.error as { code: string }).code
                        : undefined,
                  }
                : delivery.outcome.result;
            if (result.status === 'failed' || !result.proposal) {
              let failed = pending;
              const event = await delivery.complete({
                persistFailedOutcomeMetadata: true,
                ...(delivery.outcome.status === 'failed'
                  ? {}
                  : {
                      failureOverride: {
                        error: {
                          code:
                            result.errorCode ??
                            'review_plan_ai_diagnosis_failed',
                        },
                        origin: 'task_contract' as const,
                      },
                    }),
                persist: async () => {
                  failed = await this.saveFailure(pending, result.errorCode);
                  return true;
                },
              });
              return event.persistence === 'succeeded' ? failed : pending;
            }
            const artifact: ReviewPlanArtifact = {
              id: `review-plan-diagnosis:${pending.id}`,
              kind: 'plan_diagnosis',
              payload: {
                result,
                inputCompleteness: input.snapshot.inputCompleteness,
                ...(input.referenceMap
                  ? { referenceMap: input.referenceMap }
                  : {}),
              },
              inputFingerprint: pending.inputFingerprint,
              createdAt: this.deps.now(),
            };
            let saved = pending;
            const event = await delivery.complete({
              persist: async () => {
                await this.deps.saveArtifact(artifact);
                saved = await this.deps.saveEvaluation({
                  ...pending,
                  aiStatus: result.status,
                  aiArtifactId: artifact.id,
                  aiErrorCode: undefined,
                });
                return true;
              },
            });
            return event.persistence === 'succeeded' ? saved : pending;
          },
        }
      );
    } catch (error) {
      if (isAiTaskDiscardedError(error)) {
        return pending;
      }
      throw error;
    }
  }

  private saveFailure(
    /** 已持久化的 pending 评估。 */ pending: ReviewPlanEvaluation,
    /** 解析器返回的稳定错误码。 */ errorCode?: string
  ) {
    return this.deps.saveEvaluation({
      ...pending,
      aiStatus: 'failed',
      aiArtifactId: undefined,
      aiErrorCode: errorCode ?? 'review_plan_ai_diagnosis_failed',
    });
  }
}
