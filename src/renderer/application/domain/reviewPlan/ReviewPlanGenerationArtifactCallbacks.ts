// 计划生成阶段的 AI 产物生成、校验前落盘与系统兜底回调。
import {
  type AiTaskBusinessDelivery,
  readAiTaskBusinessResult,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { decodeAiSelectionBridgeError } from 'shared/ai/aiSelectionBridgeError';
import { isReviewPlanProviderConfigurationError } from 'shared/review-plan/reviewPlanGenerationErrorPolicy';
import type {
  ReviewPlanGenerationJob,
  ReviewPlanProposal,
  ReviewPlanStageSkeleton,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  type ResolvedReviewPlanDirection,
  stableId,
} from './ReviewPlanGenerationLifecycle';
import type { ReviewPlanGraphRunnerDependencies } from './ReviewPlanGraphRunner';
import type {
  ConfirmDirectionCardInput,
  ConfirmReviewDirectionInput,
  ReviewPlanServiceDependencies,
} from './ReviewPlanService';
import { normalizeReviewPlanProposal } from './normalizeReviewPlanProposal';
import {
  type SystemFallbackProposalInput,
  createSystemFallbackProposal,
} from './reviewPlanGenerationFallback';

type UpdateGenerationJob = (
  status: ReviewPlanGenerationJob['status'],
  patch?: Partial<ReviewPlanGenerationJob>
) => Promise<void>;

/** AI 产物回调所需的执行上下文。 */
export interface ReviewPlanGenerationArtifactCallbacksOptions {
  deps: ReviewPlanServiceDependencies;
  initialJob: ReviewPlanGenerationJob;
  input: ConfirmReviewDirectionInput;
  planId: string;
  resolvedDirection: ResolvedReviewPlanDirection;
  stageSkeleton: ReviewPlanStageSkeleton[];
  evidence: Array<{
    evidenceId: string;
    questionTitle: string;
    reviewFocus: string;
    priority: ConfirmDirectionCardInput['priority'];
  }>;
  operation: 'initialize' | 'merge_direction';
  existing: ReviewPlanVersionBundle | null | undefined;
  durationDays: number;
  dailyMinutes: number;
  assertGenerationActive: () => Promise<void>;
  updateJob: UpdateGenerationJob;
  setGenerationErrorCode: (code: string) => void;
  createFallbackProposalInput: () => SystemFallbackProposalInput;
  createNormalizedFallbackProposal: () => ReviewPlanProposal;
  /** 中文：登记当前 Graph 尝试对应的唯一业务交付对象。 */
  registerDelivery: (
    /** 中文：后续由最终版本节点 commit 或由失败路径 discard 的交付对象。 */
    delivery: AiTaskBusinessDelivery<ReviewPlanProposal>
  ) => void;
}

/** 创建 AI 产物节点所需的两个 Graph 回调。 */
export const createReviewPlanGenerationArtifactCallbacks = (
  options: ReviewPlanGenerationArtifactCallbacksOptions
): Pick<
  ReviewPlanGraphRunnerDependencies,
  'generateAndPersistArtifact' | 'createAndPersistFallbackArtifact'
> => {
  const {
    deps,
    initialJob,
    input,
    planId,
    resolvedDirection,
    stageSkeleton,
    evidence,
    operation,
    existing,
    durationDays,
    dailyMinutes,
    assertGenerationActive,
    updateJob,
    setGenerationErrorCode,
    createFallbackProposalInput,
    createNormalizedFallbackProposal,
    registerDelivery,
  } = options;

  return {
    generateAndPersistArtifact: async state => {
      await updateJob(
        state.retryCount > 0 || Boolean(state.repairMissingLabels?.length)
          ? 'repairing'
          : 'generating',
        {
          attempt: initialJob.attempt + state.retryCount,
          missingLabels: state.repairMissingLabels ?? [],
        }
      );
      const previousArtifact = state.previousProposalArtifactId
        ? await deps.facade.getArtifact(state.previousProposalArtifactId)
        : null;
      let generatedProposal: ReviewPlanProposal;
      let fallbackApplied = false;
      /** 中文：当前 Graph 尝试拿到的唯一交付对象，供失败终态统一收口。 */
      let currentDelivery:
        | AiTaskBusinessDelivery<ReviewPlanProposal>
        | undefined;
      /** 中文：已创建 Delivery 后的失败统一发布 failed，避免外层把它误收口成 discarded。 */
      const finalizeCurrentDeliveryFailure = async (): Promise<void> => {
        if (!currentDelivery) return;
        await currentDelivery.complete();
      };
      const aiUserOverrides = input.userOverrides
        ? {
            durationDays: input.userOverrides.durationDays,
            intensity: input.userOverrides.intensity,
          }
        : undefined;
      try {
        const delivery = await deps.generateProposal({
          planId,
          directionProposalId: resolvedDirection.proposalId,
          direction: {
            title: resolvedDirection.direction.title,
            reason: resolvedDirection.direction.reason,
            expectedOutcome: resolvedDirection.direction.expectedOutcome,
            focusDimensions: resolvedDirection.direction.focusDimensions,
            priority: resolvedDirection.direction.priority,
          },
          stageSkeleton,
          evidence,
          userOverrides: aiUserOverrides,
          optionalContext: input.optionalContext,
          repairRequirements: state.repairMissingLabels,
          previousProposal: previousArtifact?.payload as
            | ReviewPlanProposal
            | undefined,
        });
        currentDelivery = delivery;
        registerDelivery(delivery);
        generatedProposal = readAiTaskBusinessResult(delivery);
        await assertGenerationActive();
      } catch (error) {
        // 取消优先于 provider 错误或首次生成兜底，迟到响应不能重新提交计划。
        await assertGenerationActive();
        if (
          error instanceof Error &&
          error.message === 'review_plan_generation_cancelled'
        ) {
          throw error;
        }
        const generationError = decodeAiSelectionBridgeError(error);
        if (isReviewPlanProviderConfigurationError(generationError)) {
          setGenerationErrorCode(generationError.code);
          if (currentDelivery) {
            await finalizeCurrentDeliveryFailure();
          } else {
            // 中文：选择阶段在创建 Delivery 前失败，转交公共适配器发布一次终态。
            deps.reportFailure?.({
              taskType: 'review-plan-generation',
              target: 'plan',
              requestId: input.requestId,
              error: generationError,
              fallbackOrigin: 'provider',
            });
          }
          throw generationError;
        }
        if (
          operation !== 'initialize' ||
          existing ||
          state.baseVersionId !== undefined ||
          state.fallbackApplied === true
        ) {
          await finalizeCurrentDeliveryFailure();
          throw error;
        }
        generatedProposal = createSystemFallbackProposal(
          createFallbackProposalInput()
        );
        fallbackApplied = true;
      }
      await assertGenerationActive();
      const proposal = normalizeReviewPlanProposal({
        proposal: generatedProposal,
        evidence,
        direction: resolvedDirection.direction,
        userOverrides: input.userOverrides,
        recommendation: { durationDays, dailyMinutes },
        stageSkeleton,
      });
      const artifactId = stableId(
        'review-plan-artifact',
        input.requestId,
        state.retryCount
      );
      await deps.facade.saveArtifact({
        id: artifactId,
        kind: 'plan_proposal',
        payload: proposal,
        inputFingerprint: resolvedDirection.inputFingerprint,
        createdAt: deps.now(),
      });
      await updateJob(state.retryCount > 0 ? 'repairing' : 'generating', {
        proposalArtifactId: artifactId,
      });
      return { proposalArtifactId: artifactId, fallbackApplied };
    },
    createAndPersistFallbackArtifact: async state => {
      await assertGenerationActive();
      const artifactId = stableId(
        'review-plan-artifact',
        input.requestId,
        'fallback'
      );
      await deps.facade.saveArtifact({
        id: artifactId,
        kind: 'plan_proposal',
        payload: createNormalizedFallbackProposal(),
        inputFingerprint: resolvedDirection.inputFingerprint,
        createdAt: deps.now(),
      });
      await updateJob('repairing', {
        proposalArtifactId: artifactId,
        missingLabels: state.repairMissingLabels ?? [],
      });
      return artifactId;
    },
  };
};
