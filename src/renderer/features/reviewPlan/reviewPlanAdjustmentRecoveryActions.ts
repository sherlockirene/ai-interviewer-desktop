import type {
  ProposeReviewPlanAdjustmentInput,
  ReviewPlanAdjustmentService,
} from 'renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService';
import type {
  ReviewPlanAiDiagnosisResult,
  ReviewPlanEvaluation,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanDiagnosisArtifactView } from './hooks/useReviewPlanDiagnosisController';

/** 调整恢复动作依赖的最小控制器能力。 */
export interface ReviewPlanAdjustmentRecoveryActionDependencies {
  /** 调整控制器；恢复和重试使用不同的状态机入口。 */
  controller: {
    /** 忽略失败游标，重新生成一次候选。 */
    retry: ReviewPlanAdjustmentService['propose'];
    /** 仅恢复已有 pending checkpoint，不重复生成。 */
    resumePending: (
      input: ProposeReviewPlanAdjustmentInput
    ) => Promise<ReviewPlanPendingPatchRecord | null>;
  };
  /** 当前计划、诊断和版本组成的调整输入。 */
  input: ProposeReviewPlanAdjustmentInput;
  /** 将新生成的补丁交回页面状态。 */
  onResolved: (record: ReviewPlanPendingPatchRecord) => void | Promise<void>;
}

/** 从当前评估和诊断产物重建可恢复的调整输入。 */
export const buildReviewPlanAdjustmentInput = (input: {
  /** 当前不可变计划快照。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前确定性评估。 */
  evaluation: ReviewPlanEvaluation;
  /** 当前已持久化诊断产物。 */
  artifact?: ReviewPlanDiagnosisArtifactView;
}): ProposeReviewPlanAdjustmentInput | null => {
  const { bundle, evaluation, artifact } = input;
  if (
    !evaluation.aiArtifactId ||
    !artifact?.referenceMap ||
    artifact.result.status !== 'ready' ||
    !artifact.result.proposal
  ) {
    return null;
  }
  return {
    bundle,
    diagnosisStatus: artifact.result.status as Extract<
      ReviewPlanAiDiagnosisResult['status'],
      'ready'
    >,
    diagnosis: artifact.result.proposal,
    referenceMap: artifact.referenceMap,
    diagnosisArtifactId: evaluation.aiArtifactId,
    inputFingerprint: `${evaluation.inputFingerprint}:adjustment`,
  };
};

/** 创建异常页的重试与恢复动作，明确区分重新请求和断点恢复。 */
export const createReviewPlanAdjustmentRecoveryActions = (
  /** 控制器和当前业务输入。 */
  deps: ReviewPlanAdjustmentRecoveryActionDependencies
) => {
  const retry = async () => {
    const record = await deps.controller.retry(deps.input);
    await deps.onResolved(record);
    return record;
  };
  const restore = async () => {
    const record = await deps.controller.resumePending(deps.input);
    if (!record) throw new Error('review_plan_adjustment_checkpoint_not_found');
    await deps.onResolved(record);
    return record;
  };
  return {
    /** 基于当前版本重新生成调整候选。 */
    onRetry: retry,
    /** 从现有 checkpoint 恢复调整候选。 */
    onRestore: restore,
  };
};
