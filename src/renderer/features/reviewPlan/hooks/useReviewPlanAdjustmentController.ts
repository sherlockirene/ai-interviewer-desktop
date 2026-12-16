// 复习总览的调整 Graph 控制器；容器只消费状态和回调。
import * as React from 'react';
import type {
  ProposeReviewPlanAdjustmentInput,
  ReviewPlanAdjustmentService,
} from 'renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService';
import { ReviewPlanAdjustmentGraph } from 'renderer/application/domain/reviewPlan/graph/ReviewPlanAdjustmentGraph';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  ReviewPlanGraphState,
  ReviewPlanPendingPatchRecord,
} from 'shared/review-plan/types';

/** 调整控制器的可替换依赖。 */
export interface ReviewPlanAdjustmentControllerDependencies {
  /** SQLite 真相源边界。 */ facade: ReviewPlanFacade;
  /** 调整候选和版本事务服务。 */
  adjustmentService: Pick<
    ReviewPlanAdjustmentService,
    'propose' | 'approve' | 'reject'
  >;
  /** checkpoint 的统一时间。 */ now: () => number;
}

const initialState = (
  /** 补丁来源。 */ value: {
    /** 计划标识。 */ planId: string;
    /** 基础版本标识。 */ baseVersionId: string;
    /** 诊断产物标识。 */ aiArtifactId?: string;
    /** 输入指纹。 */ inputFingerprint?: string;
    /** 已持久化补丁标识。 */ pendingPatchId?: string;
    /** 本次重新请求累计次数。 */ retryCount?: number;
  }
): ReviewPlanGraphState => ({
  planId: value.planId,
  baseVersionId: value.baseVersionId,
  operation: 'adjust',
  aiArtifactId: value.aiArtifactId,
  inputFingerprint: value.inputFingerprint,
  pendingPatchId: value.pendingPatchId,
  retryCount: value.retryCount ?? 0,
  graphSchemaVersion: 1,
});

/** 只有业务身份完全一致时才允许复用持久化 Graph 游标。 */
type ReviewPlanGraphCheckpoint = NonNullable<
  Awaited<ReturnType<ReviewPlanFacade['getGraphCheckpoint']>>
>;

const matchesCheckpoint = (
  /** 可能来自旧版本或其他输入的 checkpoint。 */
  checkpoint: Awaited<ReturnType<ReviewPlanFacade['getGraphCheckpoint']>>,
  /** 当前正在处理的完整调整输入。 */
  input: ProposeReviewPlanAdjustmentInput
): checkpoint is ReviewPlanGraphCheckpoint =>
  checkpoint?.graphSchemaVersion === 1 &&
  checkpoint.state.operation === 'adjust' &&
  checkpoint.state.planId === input.bundle.plan.id &&
  checkpoint.state.baseVersionId === input.bundle.version.id &&
  checkpoint.state.inputFingerprint === input.inputFingerprint;

/** 创建不依赖 React 生命周期的调整控制器。 */
export const createReviewPlanAdjustmentController = (
  /** IO、版本事务与时间依赖。 */
  deps: ReviewPlanAdjustmentControllerDependencies
) => {
  const saveCheckpoint = async (
    /** 调整 Graph 轻量状态。 */ state: ReviewPlanGraphState
  ) => {
    await deps.facade.saveGraphCheckpoint({
      threadId: `review-plan:adjust:${state.planId}:${state.inputFingerprint ?? state.pendingPatchId ?? 'manual'}`,
      graphSchemaVersion: state.graphSchemaVersion,
      state,
      updatedAt: deps.now(),
    });
  };
  const graph = (
    /** 发起补丁的延迟回调。 */ propose: () => Promise<ReviewPlanPendingPatchRecord>
  ) =>
    new ReviewPlanAdjustmentGraph({
      propose: async () => ({ pendingPatchId: (await propose()).patch.id }),
      approve: async patchId => {
        const resolved = await deps.adjustmentService.approve(patchId);
        if (resolved.patch.status !== 'applied') {
          throw new Error(
            resolved.patch.status === 'conflict'
              ? 'review_plan_version_conflict'
              : (resolved.patch.errorCode ?? 'review_plan_adjustment_failed')
          );
        }
      },
      reject: async patchId => {
        const resolved = await deps.adjustmentService.reject(patchId);
        if (resolved.patch.status !== 'rejected') {
          throw new Error('review_plan_adjustment_failed');
        }
      },
      saveCheckpoint,
    });
  const runPropose = async (
    /** 完整诊断和当前计划。 */ input: ProposeReviewPlanAdjustmentInput,
    /** 是否忽略已有失败游标，重新执行一次候选生成。 */ forceRetry = false
  ) => {
    const threadId = `review-plan:adjust:${input.bundle.plan.id}:${input.inputFingerprint}`;
    const checkpoint = await deps.facade.getGraphCheckpoint(threadId);
    const retryCount =
      (checkpoint?.state.retryCount ?? 0) + (forceRetry ? 1 : 0);
    const state = await graph(() => deps.adjustmentService.propose(input)).run(
      !forceRetry && matchesCheckpoint(checkpoint, input)
        ? checkpoint.state
        : initialState({
            planId: input.bundle.plan.id,
            baseVersionId: input.bundle.version.id,
            aiArtifactId: input.diagnosisArtifactId,
            inputFingerprint: input.inputFingerprint,
            ...(forceRetry ? { pendingPatchId: undefined } : {}),
            ...(forceRetry ? { retryCount } : {}),
          })
    );
    if (state.validationStatus === 'blocked') {
      throw new Error(state.errorCode ?? 'review_plan_adjustment_failed');
    }
    if (!state.pendingPatchId) throw new Error('review_plan_patch_not_found');
    const record = await deps.facade.getPendingPatch(state.pendingPatchId);
    if (!record) throw new Error('review_plan_patch_not_found');
    return record;
  };
  const propose = async (
    /** 完整诊断和当前计划；默认复用可恢复的 pending 游标。 */
    input: ProposeReviewPlanAdjustmentInput
  ) => runPropose(input);
  return {
    /** 生成调整候选并恢复持久化结果。 */
    propose,
    /** 忽略失败或过期游标，重新生成一次调整候选。 */
    retry: async (
      /** 完整诊断和当前计划。 */ input: ProposeReviewPlanAdjustmentInput
    ) => runPropose(input, true),
    /** 读取当前调整输入对应的轻量 checkpoint，供异常页恢复展示。 */
    loadCheckpoint: async (
      /** 当前计划和调整输入指纹。 */
      input: ProposeReviewPlanAdjustmentInput
    ) => {
      const threadId = `review-plan:adjust:${input.bundle.plan.id}:${input.inputFingerprint}`;
      const checkpoint = await deps.facade.getGraphCheckpoint(threadId);
      return matchesCheckpoint(checkpoint, input) ? checkpoint : null;
    },
    /** 应用重启后仅恢复明确处于 pending 的调整线程。 */
    resumePending: async (
      /** 由当前计划和诊断产物重新装配的业务输入。 */
      input: ProposeReviewPlanAdjustmentInput
    ): Promise<ReviewPlanPendingPatchRecord | null> => {
      const threadId = `review-plan:adjust:${input.bundle.plan.id}:${input.inputFingerprint}`;
      const checkpoint = await deps.facade.getGraphCheckpoint(threadId);
      if (
        !matchesCheckpoint(checkpoint, input) ||
        checkpoint.state.validationStatus !== 'pending'
      ) {
        return null;
      }
      return runPropose(input);
    },
    /** 读取计划最近一次调整。 */
    loadLatest: (/** 长期计划标识。 */ planId: string) =>
      deps.facade.getLatestPendingPatch(planId),
    /** 批准重大调整并恢复最新结果。 */
    approve: async (/** 等待补丁。 */ record: ReviewPlanPendingPatchRecord) => {
      let resolved = record;
      const approvalGraph = new ReviewPlanAdjustmentGraph({
        propose: async () => ({ pendingPatchId: record.patch.id }),
        approve: async patchId => {
          resolved = await deps.adjustmentService.approve(patchId);
          if (resolved.patch.status !== 'applied') {
            throw new Error(
              resolved.patch.status === 'conflict'
                ? 'review_plan_version_conflict'
                : (resolved.patch.errorCode ?? 'review_plan_adjustment_failed')
            );
          }
        },
        reject: async () => undefined,
        saveCheckpoint,
      });
      const state = await approvalGraph.approve(
        initialState({
          planId: record.patch.planId,
          baseVersionId: record.patch.baseVersionId,
          pendingPatchId: record.patch.id,
        })
      );
      if (state.validationStatus === 'blocked') {
        throw new Error(state.errorCode ?? 'review_plan_adjustment_failed');
      }
      return resolved;
    },
    /** 拒绝重大调整并恢复最新结果。 */
    reject: async (/** 等待补丁。 */ record: ReviewPlanPendingPatchRecord) => {
      let resolved = record;
      const rejectionGraph = new ReviewPlanAdjustmentGraph({
        propose: async () => ({ pendingPatchId: record.patch.id }),
        approve: async () => undefined,
        reject: async patchId => {
          resolved = await deps.adjustmentService.reject(patchId);
          if (resolved.patch.status !== 'rejected') {
            throw new Error('review_plan_adjustment_failed');
          }
        },
        saveCheckpoint,
      });
      const state = await rejectionGraph.reject(
        initialState({
          planId: record.patch.planId,
          baseVersionId: record.patch.baseVersionId,
          pendingPatchId: record.patch.id,
        })
      );
      if (state.validationStatus === 'blocked') {
        throw new Error(state.errorCode ?? 'review_plan_adjustment_failed');
      }
      return resolved;
    },
  };
};

/** 在总览容器中复用稳定调整控制器实例。 */
export const useReviewPlanAdjustmentController = (
  /** 当前窗口的计划 Facade。 */ facade: ReviewPlanFacade
) =>
  React.useMemo(() => {
    const runtime = getReviewPlanRuntime();
    return createReviewPlanAdjustmentController({
      facade,
      adjustmentService: runtime.createAdjustmentService(),
      now: () => Date.now(),
    });
  }, [facade]);
