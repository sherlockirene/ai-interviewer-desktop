import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
// 计划调整候选的生成、校验、分级与不可变版本提交。
import { isReviewPlanAdjustmentReference } from 'shared/review-plan/types';
import type {
  CommitReviewPlanVersionInput,
  ReviewPlanAdjustmentReference,
  ReviewPlanAdjustmentResult,
  ReviewPlanAdjustmentTaskInput,
  ReviewPlanAiDiagnosisProposal,
  ReviewPlanAiDiagnosisResult,
  ReviewPlanArtifact,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { validateReviewPlanAdjustment } from './ReviewPlanAdjustmentValidator';
import { buildReviewPlanVersionCommit } from './ReviewPlanAdjustmentVersionBuilder';
import { classifyReviewPlanChange } from './ReviewPlanChangeClassifier';
import type { ReviewPlanDiagnosisReferenceMap } from './ReviewPlanDiagnosisSnapshotBuilder';
import { normalizeReviewPlanAdjustmentErrorCode } from './reviewPlanAdjustmentError';
import {
  acquireReviewPlanOperation,
  releaseReviewPlanOperation,
} from './reviewPlanOperationLock';

/** 调整服务使用的持久化和 AI 端口。 */
export interface ReviewPlanAdjustmentServiceDependencies {
  /** 通过统一 AI 链路生成候选动作。 */
  executeAdjustment: (
    input: {
      /** 长期计划标识。 */ planId: string;
      /** 诊断完整状态。 */ diagnosisStatus: ReviewPlanAiDiagnosisResult['status'];
      /** 短引用调整输入。 */ input: ReviewPlanAdjustmentTaskInput;
    },
    handler: AiTaskBusinessResultHandler<
      ReviewPlanAdjustmentResult,
      ReviewPlanPendingPatchRecord
    >
  ) => Promise<ReviewPlanPendingPatchRecord>;
  /** 在补丁之前保存完整 AI 产物。 */
  saveArtifact: (artifact: ReviewPlanArtifact) => Promise<ReviewPlanArtifact>;
  /** 幂等保存或推进补丁状态。 */
  savePendingPatch: (
    record: ReviewPlanPendingPatchRecord
  ) => Promise<ReviewPlanPendingPatchRecord>;
  /** 按标识恢复补丁。 */
  getPendingPatch: (
    patchId: string
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  /** 按计划版本和输入指纹恢复已经持久化的补丁；旧宿主未提供时跳过查找。 */
  getPendingPatchByInputFingerprint?: (
    /** 长期计划标识。 */ planId: string,
    /** 生成补丁时读取的基础版本。 */ baseVersionId: string,
    /** 调整输入稳定指纹。 */ inputFingerprint: string
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  /** 恢复当前生效版本。 */
  getCurrentPlanBundle: (
    planId: string
  ) => Promise<ReviewPlanVersionBundle | null>;
  /** 使用基础版本乐观锁原子提交新版本。 */
  commitPlanVersion: (
    input: CommitReviewPlanVersionInput
  ) => Promise<ReviewPlanVersionBundle>;
  /** 统一且可测试的当前时间。 */ now: () => number;
  /** 生成稳定业务标识。 */ createId: (scope: string) => string;
}

/** 从完整诊断发起调整所需的真相源。 */
export interface ProposeReviewPlanAdjustmentInput {
  /** 当前不可变计划快照。 */ bundle: ReviewPlanVersionBundle;
  /** 只有 ready 允许进入调整。 */
  diagnosisStatus: ReviewPlanAiDiagnosisResult['status'];
  /** 已持久化的证据化诊断。 */ diagnosis: ReviewPlanAiDiagnosisProposal;
  /** 诊断短引用到真实 ID 的本地映射。 */
  referenceMap: ReviewPlanDiagnosisReferenceMap;
  /** 调整来源的诊断产物标识。 */ diagnosisArtifactId: string;
  /** 调整输入的稳定指纹。 */ inputFingerprint: string;
}

const invert = (
  /** 短引用到真实 ID 的映射。 */ values: Record<string, string>
) => Object.fromEntries(Object.entries(values).map(([ref, id]) => [id, ref]));

const requireShortRef = (
  /** 真实业务 ID 到短引用的映射。 */ values: Record<string, string>,
  /** 必须有短引用的真实 ID。 */ id: string
): ReviewPlanAdjustmentReference => {
  const value = values[id];
  if (!value || !isReviewPlanAdjustmentReference(value)) {
    throw new Error('review_plan_adjustment_reference_missing');
  }
  return value;
};

const buildTaskInput = (
  /** 当前计划、诊断与短引用映射。 */
  input: ProposeReviewPlanAdjustmentInput
): ReviewPlanAdjustmentTaskInput => {
  const stageRefs = invert(input.referenceMap.stages);
  const cardRefs = invert(input.referenceMap.cards);
  return {
    plan: {
      baseVersionId: input.bundle.version.id,
      goal: input.bundle.version.goal,
      durationDays: input.bundle.version.durationDays,
      dailyMinutes: input.bundle.version.dailyMinutes,
      intensity: input.bundle.version.intensity,
    },
    stages: input.bundle.stages.map(stage => ({
      stageRef: requireShortRef(stageRefs, stage.id),
      title: stage.title,
      objective: stage.objective,
      kind: stage.kind,
    })),
    cards: input.bundle.cards.flatMap(card => {
      const cardRef = cardRefs[card.cardId];
      if (!cardRef) return [];
      return [
        {
          cardRef: requireShortRef(cardRefs, card.cardId),
          stageRef: requireShortRef(stageRefs, card.stageId),
          priority: card.priority,
        },
      ];
    }),
    diagnosis: {
      summary: input.diagnosis.summary,
      insights: input.diagnosis.insights.map(insight => ({
        title: insight.title,
        detail: insight.detail,
        evidenceRefs: insight.evidenceRefs.filter(
          isReviewPlanAdjustmentReference
        ),
      })),
      actionIntents: input.diagnosis.actionIntents.map(actionIntent => ({
        ...actionIntent,
        targetRefs: actionIntent.targetRefs.filter(
          isReviewPlanAdjustmentReference
        ),
      })),
    },
  };
};

/** 管理 AI 候选与真实版本事务之间的安全边界。 */
export class ReviewPlanAdjustmentService {
  public constructor(
    /** 所有 AI 和持久化副作用端口。 */
    private readonly deps: ReviewPlanAdjustmentServiceDependencies
  ) {}

  /** 生成调整候选时独占当前计划，避免与诊断同时写入后台状态。 */
  public async propose(
    /** 完整诊断和当前计划真相。 */
    input: ProposeReviewPlanAdjustmentInput
  ): Promise<ReviewPlanPendingPatchRecord> {
    if (!acquireReviewPlanOperation(input.bundle.plan.id, 'adjustment')) {
      throw new Error('review_plan_operation_in_progress');
    }
    try {
      return await this.executeProposal(input);
    } finally {
      releaseReviewPlanOperation(input.bundle.plan.id);
    }
  }

  /** 生成、校验并按稳定规则处理调整候选。 */
  private async executeProposal(
    /** 完整诊断和当前计划真相。 */
    input: ProposeReviewPlanAdjustmentInput
  ): Promise<ReviewPlanPendingPatchRecord> {
    if (input.diagnosisStatus !== 'ready')
      throw new Error('review_plan_diagnosis_incomplete');
    const existing = await this.deps.getPendingPatchByInputFingerprint?.(
      input.bundle.plan.id,
      input.bundle.version.id,
      input.inputFingerprint
    );
    if (
      existing &&
      (existing.patch.status === 'pending' ||
        existing.patch.status === 'applied')
    ) {
      return existing;
    }
    return this.deps.executeAdjustment(
      {
        planId: input.bundle.plan.id,
        diagnosisStatus: input.diagnosisStatus,
        input: buildTaskInput(input),
      },
      {
        handle: async (
          delivery: AiTaskBusinessDelivery<ReviewPlanAdjustmentResult>
        ) => {
          if (delivery.outcome.status === 'failed') {
            throw delivery.outcome.error;
          }
          const result = delivery.outcome.result;
          if (result.status !== 'ready' || !result.proposal) {
            throw new Error(
              result.errorCode ?? 'review_plan_adjustment_incomplete'
            );
          }
          const validation = validateReviewPlanAdjustment({
            proposal: result.proposal,
            referenceMap: input.referenceMap,
            currentPlan: {
              goal: input.bundle.version.goal,
              durationDays: input.bundle.version.durationDays,
              dailyMinutes: input.bundle.version.dailyMinutes,
              intensity: input.bundle.version.intensity,
            },
            currentCards: input.bundle.cards,
            currentStages: input.bundle.stages.map(stage => ({
              stageId: stage.id,
              kind: stage.kind,
            })),
          });
          if (validation.status !== 'valid') {
            throw new Error(validation.errorCode);
          }
          const changeLevel = classifyReviewPlanChange(validation.patch);
          if (changeLevel === 'none') throw new Error('empty_adjustment');
          const now = this.deps.now();
          const patchId = this.deps.createId(
            `review-plan-patch:${input.bundle.plan.id}:${input.inputFingerprint}`
          );
          const artifact: ReviewPlanArtifact = {
            id: this.deps.createId(
              `review-plan-adjustment-artifact:${patchId}`
            ),
            kind: 'plan_adjustment',
            payload: {
              result,
              diagnosisArtifactId: input.diagnosisArtifactId,
              validatedPatch: validation.patch,
            },
            inputFingerprint: input.inputFingerprint,
            createdAt: now,
          };
          let finalRecord: ReviewPlanPendingPatchRecord | undefined;
          const event = await delivery.complete({
            persist: async () => {
              await this.deps.saveArtifact(artifact);
              const record = await this.deps.savePendingPatch({
                patch: {
                  id: patchId,
                  planId: input.bundle.plan.id,
                  baseVersionId: input.bundle.version.id,
                  proposalArtifactId: artifact.id,
                  summary: validation.patch.summary,
                  rationale: validation.patch.rationale,
                  changeLevel,
                  status: 'pending',
                  createdAt: now,
                },
                validatedPatch: validation.patch,
              });
              finalRecord =
                changeLevel === 'minor' ? await this.apply(record) : record;
              return true;
            },
          });
          if (event.status === 'discarded') {
            throw { code: 'retryable', reason: 'cancelled' };
          }
          if (event.status === 'persistence_failed') {
            /** 中文：统一交付已发布未保存终态，Graph 只接收稳定错误码。 */
            throw Object.assign(new Error('review_plan_patch_not_saved'), {
              code: 'review_plan_patch_not_saved',
            });
          }
          if (!finalRecord) {
            throw new Error('review_plan_patch_persistence_missing');
          }
          return finalRecord;
        },
      }
    );
  }

  /** 批准一个等待中的重大调整。 */
  public async approve(
    /** 等待确认的补丁标识。 */ patchId: string
  ): Promise<ReviewPlanPendingPatchRecord> {
    const record = await this.requirePending(patchId);
    if (record.patch.status !== 'pending') return record;
    if (!acquireReviewPlanOperation(record.patch.planId, 'adjustment')) {
      throw new Error('review_plan_operation_in_progress');
    }
    try {
      return await this.apply(record);
    } finally {
      releaseReviewPlanOperation(record.patch.planId);
    }
  }

  /** 拒绝补丁但不改写当前版本。 */
  public async reject(
    /** 等待确认的补丁标识。 */ patchId: string
  ): Promise<ReviewPlanPendingPatchRecord> {
    const record = await this.requirePending(patchId);
    if (record.patch.status !== 'pending') return record;
    if (!acquireReviewPlanOperation(record.patch.planId, 'adjustment')) {
      throw new Error('review_plan_operation_in_progress');
    }
    try {
      return await this.deps.savePendingPatch({
        ...record,
        patch: {
          ...record.patch,
          status: 'rejected',
          resolvedAt: this.deps.now(),
        },
      });
    } finally {
      releaseReviewPlanOperation(record.patch.planId);
    }
  }

  private async requirePending(
    /** 补丁标识。 */ patchId: string
  ): Promise<ReviewPlanPendingPatchRecord> {
    const record = await this.deps.getPendingPatch(patchId);
    if (!record) throw new Error('review_plan_patch_not_found');
    return record;
  }

  private async apply(
    /** 已持久化且通过校验的补丁。 */
    record: ReviewPlanPendingPatchRecord
  ): Promise<ReviewPlanPendingPatchRecord> {
    if (record.patch.status !== 'pending') return record;
    const bundle = await this.deps.getCurrentPlanBundle(record.patch.planId);
    if (!bundle) throw new Error('review_plan_not_found');
    if (bundle.version.id !== record.patch.baseVersionId) {
      return this.resolve(record, 'conflict');
    }
    try {
      await this.deps.commitPlanVersion(
        buildReviewPlanVersionCommit({
          bundle,
          patch: record.validatedPatch,
          record,
          now: this.deps.now(),
          createId: this.deps.createId,
        })
      );
      return this.resolve(record, 'applied');
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'review_plan_version_conflict'
      ) {
        return this.resolve(record, 'conflict', 'review_plan_version_conflict');
      }
      return this.resolve(
        record,
        'failed',
        normalizeReviewPlanAdjustmentErrorCode(error)
      );
    }
  }

  private resolve(
    /** 待推进的补丁。 */ record: ReviewPlanPendingPatchRecord,
    /** 终态。 */ status: 'applied' | 'conflict' | 'failed',
    /** 供恢复界面使用的稳定错误码。 */ errorCode?: string
  ) {
    return this.deps.savePendingPatch({
      ...record,
      patch: {
        ...record.patch,
        status,
        resolvedAt: this.deps.now(),
        ...(errorCode ? { errorCode } : { errorCode: undefined }),
      },
    });
  }
}
