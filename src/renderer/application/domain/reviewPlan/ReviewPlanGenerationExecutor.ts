import type {
  ReviewPlanGenerationJob,
  ReviewPlanGraphState,
  ReviewPlanProposal,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { calculateReviewPlanCompleteness } from 'shared/review-plan/types';
import { createReviewPlanGenerationArtifactCallbacks } from './ReviewPlanGenerationArtifactCallbacks';
import {
  type ResolvedReviewPlanDirection,
  type ReviewPlanRestartContext,
  stableId,
} from './ReviewPlanGenerationLifecycle';
import type { ReviewPlanGenerationLifecycle } from './ReviewPlanGenerationLifecycle';
import {
  DEFAULT_REVIEW_PLAN_DAILY_MINUTES,
  DEFAULT_REVIEW_PLAN_INTENSITY,
  createReviewPlanStageSkeleton,
  normalizePositiveInteger,
} from './ReviewPlanGenerationPreparation';
import { createReviewPlanGenerationVersionCommit } from './ReviewPlanGenerationVersionCommit';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import {
  calculateReviewPlanRecommendationSchedule,
  recommendReviewPlanDurationDays,
} from './ReviewPlanRecommendationSchedule';
import type {
  ConfirmReviewDirectionInput,
  ReviewPlanServiceDependencies,
} from './ReviewPlanService';
import { compileReviewPlanStagePolicies } from './ReviewPlanStagePolicyCompiler';
import { normalizeReviewPlanProposal } from './normalizeReviewPlanProposal';
import {
  type SystemFallbackProposalInput,
  createSystemFallbackProposal,
} from './reviewPlanGenerationFallback';

export { createReviewPlanStageSkeleton } from './ReviewPlanGenerationPreparation';

interface ReviewPlanGenerationExecutorOptions {
  /** 所有 IO 通过边界注入。 */
  deps: ReviewPlanServiceDependencies;
  /** 生成令牌与取消闸门。 */
  generationLifecycle: Pick<
    ReviewPlanGenerationLifecycle,
    'beginGeneration' | 'isGenerationActive' | 'invalidateGeneration'
  >;
  /** 从输入恢复并冻结方向快照。 */
  resolveDirection: (
    input: ConfirmReviewDirectionInput
  ) => Promise<ResolvedReviewPlanDirection>;
  /** 判断相同版本请求能否安全复用旧版本。 */
  canReuseExistingVersion: (
    existing: ReviewPlanVersionBundle,
    input: ConfirmReviewDirectionInput,
    direction: ResolvedReviewPlanDirection
  ) => Promise<boolean>;
}

/** 执行 LangGraph 生成、产物校验和版本提交。 */
export class ReviewPlanGenerationExecutor {
  private readonly deps: ReviewPlanServiceDependencies;
  private readonly generationLifecycle: ReviewPlanGenerationExecutorOptions['generationLifecycle'];
  private readonly resolveDirection: ReviewPlanGenerationExecutorOptions['resolveDirection'];
  private readonly canReuseExistingVersion: ReviewPlanGenerationExecutorOptions['canReuseExistingVersion'];

  public constructor(options: ReviewPlanGenerationExecutorOptions) {
    this.deps = options.deps;
    this.generationLifecycle = options.generationLifecycle;
    this.resolveDirection = options.resolveDirection;
    this.canReuseExistingVersion = options.canReuseExistingVersion;
  }

  public async execute(
    /** 已持久化的确认命令。 */ input: ConfirmReviewDirectionInput,
    /** 跟随执行过程更新的持久化生成任务。 */ initialJob: ReviewPlanGenerationJob,
    /** 重生成启动时捕获的 active bundle；恢复任务时留空并重新读取。 */
    expectedBaseBundle?: ReviewPlanVersionBundle | null,
    /** 重试时从旧任务带入、但不写入 queued Job 的候选修复上下文。 */
    restartContext?: ReviewPlanRestartContext
  ): Promise<ReviewPlanVersionBundle | null> {
    let job = initialJob;
    /** 中文：本轮 Graph 可能包含多次 AI 尝试，每个请求只保留一个业务交付对象。 */
    const deliveries: AiTaskBusinessDelivery<ReviewPlanProposal>[] = [];
    /** 中文：当前 Graph 最后一次尝试，负责最终计划版本的唯一提交。 */
    let activeDelivery: AiTaskBusinessDelivery<ReviewPlanProposal> | undefined;
    /** 中文：已完成最终计划提交的交付对象，避免结束阶段重复处理。 */
    let committedDelivery:
      | AiTaskBusinessDelivery<ReviewPlanProposal>
      | undefined;
    const discardDeliveries = async (): Promise<void> => {
      for (const delivery of deliveries) {
        if (delivery === committedDelivery) continue;
        try {
          await delivery.discard();
        } catch {
          // 中文：诊断收口失败不能覆盖计划生成的真实业务异常。
        }
      }
    };
    const generationToken = this.generationLifecycle.beginGeneration(
      initialJob.id
    );
    const assertGenerationActive = async () => {
      if (
        !this.generationLifecycle.isGenerationActive(
          initialJob.id,
          generationToken
        )
      ) {
        throw new Error('review_plan_generation_cancelled');
      }
      const persisted = await this.deps.facade.getGenerationJob(initialJob.id);
      if (
        !this.generationLifecycle.isGenerationActive(
          initialJob.id,
          generationToken
        )
      ) {
        throw new Error('review_plan_generation_cancelled');
      }
      if (persisted?.status === 'cancelled') {
        this.generationLifecycle.invalidateGeneration(initialJob.id);
        throw new Error('review_plan_generation_cancelled');
      }
    };
    const updateJob = async (
      /** 新业务阶段。 */ status: ReviewPlanGenerationJob['status'],
      /** 当前阶段补充字段。 */ patch: Partial<ReviewPlanGenerationJob> = {}
    ) => {
      await assertGenerationActive();
      job = { ...job, ...patch, status, updatedAt: this.deps.now() };
      if (
        !this.generationLifecycle.isGenerationActive(
          initialJob.id,
          generationToken
        )
      ) {
        throw new Error('review_plan_generation_cancelled');
      }
      await this.deps.facade.saveGenerationJob(job);
    };
    await assertGenerationActive();
    const resolvedDirection = await this.resolveDirection(input);
    const planId = initialJob.planId;
    const existing =
      expectedBaseBundle === undefined
        ? await this.deps.facade.getCurrentPlanBundle(planId)
        : expectedBaseBundle;
    const versionId = stableId('review-plan-version', input.requestId);
    if (existing?.version.id === versionId) {
      const reusable = await this.canReuseExistingVersion(
        existing,
        input,
        resolvedDirection
      );
      if (!reusable) throw new Error('review_plan_idempotency_conflict');
      return existing;
    }
    const now = this.deps.now();
    if (input.destination.kind === 'new_plan') {
      await this.deps.facade.createPlan({
        id: planId,
        status: 'generating',
        graphSchemaVersion: 1,
        createdAt: now,
        updatedAt: now,
      });
    } else if (!existing) {
      throw new Error('review_plan_destination_not_found');
    }

    // 同一真实卡片只能在当前版本持久化一次；方向输入中的重复项不扩大计划规模。
    const confirmedCards = [
      ...new Map(input.cards.map(card => [card.cardId, card])).values(),
    ];
    const allPlanCardIds = new Set([
      ...(existing?.cards ?? []).map(card => card.cardId),
      ...confirmedCards.map(card => card.cardId),
    ]);
    const durationDays = normalizePositiveInteger(
      input.userOverrides?.durationDays,
      existing?.version.durationDays ??
        recommendReviewPlanDurationDays(allPlanCardIds.size)
    );
    const recommendationSchedule = calculateReviewPlanRecommendationSchedule({
      startAt: now,
      durationDays,
      cardIds: [...allPlanCardIds],
    });
    const dailyMinutes =
      recommendationSchedule.dailyMinutes > 0
        ? recommendationSchedule.dailyMinutes
        : (existing?.version.dailyMinutes ?? DEFAULT_REVIEW_PLAN_DAILY_MINUTES);
    const intensity =
      input.userOverrides?.intensity ??
      existing?.version.intensity ??
      DEFAULT_REVIEW_PLAN_INTENSITY;
    const stagePolicyCompilation = compileReviewPlanStagePolicies({
      cardCount: allPlanCardIds.size,
      durationDays,
      dailyMinutes,
      intensity,
    });
    const stageSkeleton = createReviewPlanStageSkeleton(stagePolicyCompilation);
    const evidence = confirmedCards.map((card, index) => ({
      evidenceId: `Q${index + 1}`,
      questionTitle: card.questionTitle,
      reviewFocus: card.reviewFocus,
      priority: card.priority,
    }));
    const operation = existing
      ? ('merge_direction' as const)
      : ('initialize' as const);
    let generationErrorCode: string | undefined;
    /** 在实际 fallback 节点执行时构造并校验非空 skeleton 输入。 */
    const createFallbackProposalInput = (): SystemFallbackProposalInput => {
      const firstStage = stageSkeleton[0];
      if (!firstStage) {
        throw new Error('review_plan_stage_skeleton_missing');
      }
      return {
        direction: {
          title: resolvedDirection.direction.title,
          reason: resolvedDirection.direction.reason,
          expectedOutcome: resolvedDirection.direction.expectedOutcome,
          focusDimensions: resolvedDirection.direction.focusDimensions,
        },
        stageSkeleton: [firstStage, ...stageSkeleton.slice(1)],
        confirmedCards: confirmedCards.map(card => ({
          priority: card.priority,
          reviewFocus: card.reviewFocus,
        })),
        goal: input.userOverrides?.goal,
        durationDays,
        dailyMinutes,
      };
    };
    /** 创建并归一化可继续校验和提交的系统兜底提案。 */
    const createNormalizedFallbackProposal = (): ReviewPlanProposal =>
      normalizeReviewPlanProposal({
        proposal: createSystemFallbackProposal(createFallbackProposalInput()),
        evidence,
        direction: resolvedDirection.direction,
        userOverrides: input.userOverrides,
        recommendation: { durationDays, dailyMinutes },
        stageSkeleton,
      });
    // LangGraph 体积较大，仅在用户确认生成计划后加载，不抢占面试实时链路资源。
    const { ReviewPlanGraphRunner } = await import('./ReviewPlanGraphRunner');
    const artifactCallbacks = createReviewPlanGenerationArtifactCallbacks({
      deps: this.deps,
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
      setGenerationErrorCode: code => {
        generationErrorCode = code;
      },
      createFallbackProposalInput,
      createNormalizedFallbackProposal,
      registerDelivery: delivery => {
        deliveries.push(delivery);
        activeDelivery = delivery;
      },
    });
    /** 计划版本持久化回调；交付闸门在真正写入版本前最后一次确认资格。 */
    const commitValidatedPlan = async (
      /** 已通过结果契约校验的 Graph 状态。 */
      state: ReviewPlanGraphState
    ): Promise<void> => {
      const persistPlan = async (): Promise<boolean> => {
        await createReviewPlanGenerationVersionCommit({
          deps: this.deps,
          input,
          getCurrentJob: () => job,
          planId,
          versionId,
          resolvedDirection,
          stageSkeleton,
          existing,
          durationDays,
          dailyMinutes,
          intensity,
          stagePolicyCompilation,
          confirmedCards,
          assertGenerationActive,
          updateJob,
        })(state);
        return true;
      };
      const delivery = activeDelivery;
      if (!delivery) {
        throw new Error('review_plan_generation_delivery_missing');
      }
      committedDelivery = delivery;
      const event = await delivery.complete({
        ...(delivery.outcome.status === 'failed'
          ? { recoveredResultStatus: 'partial' as const }
          : {}),
        persist: persistPlan,
      });
      if (event.status === 'discarded') {
        throw new Error('review_plan_generation_cancelled');
      }
      if (event.status === 'persistence_failed') {
        generationErrorCode = 'review_plan_generation_persistence_failed';
        throw (
          event.failure?.cause ?? new Error('review_plan_generation_not_saved')
        );
      }
    };
    const runner = new ReviewPlanGraphRunner({
      ...artifactCallbacks,
      validateArtifact: async state => {
        await updateJob('validating', {
          attempt: initialJob.attempt + state.retryCount,
        });
        const artifact = state.proposalArtifactId
          ? await this.deps.facade.getArtifact(state.proposalArtifactId)
          : null;
        if (!artifact) {
          return {
            status: 'blocked' as const,
            missingLabels: ['计划产物'],
          };
        }
        const completeness = calculateReviewPlanCompleteness(
          artifact.payload as ReviewPlanProposal,
          evidence.map(item => item.evidenceId),
          { mode: 'stage_policy' }
        );
        await updateJob('validating', {
          completenessPercentage: completeness.percentage,
          missingLabels: completeness.missingLabels,
        });
        return {
          status: completeness.hasCriticalMissing
            ? ('blocked' as const)
            : ('valid' as const),
          missingLabels: completeness.missingLabels,
        };
      },
      persistValidatedPlan: commitValidatedPlan,
      markGenerationFailed: async () => {
        await assertGenerationActive();
        // 合并失败必须保留已有计划的状态和当前版本；只有尚无可用版本的新计划进入失败态。
        if (!existing) {
          await this.deps.facade.updatePlanStatus(
            planId,
            'generation_failed',
            this.deps.now()
          );
        }
        await updateJob('failed', {
          errorCode: generationErrorCode ?? 'review_plan_incomplete',
        });
      },
      saveCheckpoint: async state => {
        await assertGenerationActive();
        await this.deps.facade.saveGraphCheckpoint({
          threadId: stableId('review-plan-thread', input.requestId),
          graphSchemaVersion: state.graphSchemaVersion,
          state,
          updatedAt: this.deps.now(),
        });
      },
    });
    let graphResult: ReviewPlanGraphState;
    try {
      graphResult = await runner.run({
        planId,
        baseVersionId: existing?.version.id,
        operation,
        directionProposalId: resolvedDirection.proposalId,
        retryCount: 0,
        previousProposalArtifactId: restartContext?.proposalArtifactId,
        repairMissingLabels:
          restartContext?.missingLabels ?? initialJob.missingLabels,
        graphSchemaVersion: 1,
      });
      await assertGenerationActive();
    } catch (error) {
      await discardDeliveries();
      throw error;
    }
    if (graphResult.validationStatus !== 'valid') {
      await discardDeliveries();
      return null;
    }
    await discardDeliveries();
    return this.deps.facade.getCurrentPlanBundle(planId);
  }
}
