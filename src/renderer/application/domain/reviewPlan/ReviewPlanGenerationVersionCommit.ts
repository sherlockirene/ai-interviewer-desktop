import type {
  ReviewPlanGenerationJob,
  ReviewPlanGraphState,
  ReviewPlanIntensity,
  ReviewPlanProposal,
  ReviewPlanStagePolicyCompilationResult,
  ReviewPlanStageSkeleton,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  type ResolvedReviewPlanDirection,
  stableId,
} from './ReviewPlanGenerationLifecycle';
import type {
  ConfirmDirectionCardInput,
  ConfirmReviewDirectionInput,
  ReviewPlanServiceDependencies,
} from './ReviewPlanService';

interface ReviewPlanGenerationVersionCommitInput {
  deps: ReviewPlanServiceDependencies;
  input: ConfirmReviewDirectionInput;
  getCurrentJob: () => ReviewPlanGenerationJob;
  planId: string;
  versionId: string;
  resolvedDirection: ResolvedReviewPlanDirection;
  stageSkeleton: ReviewPlanStageSkeleton[];
  existing: ReviewPlanVersionBundle | null | undefined;
  durationDays: number;
  dailyMinutes: number;
  intensity: ReviewPlanIntensity;
  stagePolicyCompilation: ReviewPlanStagePolicyCompilationResult;
  confirmedCards: ConfirmDirectionCardInput[];
  assertGenerationActive: () => Promise<void>;
  updateJob: (
    status: ReviewPlanGenerationJob['status'],
    patch?: Partial<ReviewPlanGenerationJob>
  ) => Promise<void>;
}

/** 创建校验通过后的计划版本提交回调。 */
export const createReviewPlanGenerationVersionCommit =
  ({
    deps,
    input,
    getCurrentJob,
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
  }: ReviewPlanGenerationVersionCommitInput) =>
  async (state: ReviewPlanGraphState): Promise<void> => {
    const artifact = await deps.facade.getArtifact(
      state.proposalArtifactId ?? ''
    );
    if (!artifact) throw new Error('review_plan_artifact_not_found');
    const proposal = artifact.payload as ReviewPlanProposal;
    const base = await deps.facade.getCurrentPlanBundle(planId);
    const stageIds = new Map(
      proposal.stages.map(stage => [
        stage.order,
        stableId('review-plan-stage', input.requestId, stage.order),
      ])
    );
    const compiledStageByOrder = new Map(
      stagePolicyCompilation.stages.map(stage => [stage.order, stage])
    );
    const usesSystemStagePolicy = compiledStageByOrder.size > 0;
    /** 当前版本需要继续保留的旧卡与本次新增卡片，按卡片 ID 去重。 */
    const cardsToPersist = new Map<
      string,
      {
        cardId: string;
        priority: ConfirmDirectionCardInput['priority'];
        reason: string;
        baselineScore?: number;
        previousStageOrder?: number;
        evidenceIndex?: number;
      }
    >();
    for (const card of base?.cards ?? []) {
      cardsToPersist.set(card.cardId, {
        cardId: card.cardId,
        priority: card.priority,
        reason: card.reason,
        baselineScore: card.baselineScore,
        previousStageOrder: base?.stages.find(
          stage => stage.id === card.stageId
        )?.order,
      });
    }
    confirmedCards.forEach((card, index) => {
      cardsToPersist.set(card.cardId, {
        cardId: card.cardId,
        priority: card.priority,
        reason: card.reviewFocus || '纳入已确认训练方向',
        baselineScore: card.baselineScore,
        evidenceIndex: index,
      });
    });
    const requireStageId = (/** AI 阶段顺序。 */ order: number): string => {
      const stageId = stageIds.get(order);
      if (!stageId) throw new Error('review_plan_stage_mapping_missing');
      return stageId;
    };
    const committedAt = deps.now();
    await assertGenerationActive();
    await deps.facade.commitPlanVersion({
      planId,
      expectedBaseVersionId: base?.version.id,
      version: {
        id: versionId,
        planId,
        versionNumber: (base?.version.versionNumber ?? 0) + 1,
        baseVersionId: base?.version.id,
        directionProposalId: resolvedDirection.proposalId,
        proposalArtifactId: artifact.id,
        title: proposal.title,
        goal: input.userOverrides?.goal || proposal.goal,
        rationale: proposal.rationale,
        durationDays,
        dailyMinutes,
        intensity,
        // 新版本由 stagePolicy 执行；AI criteria 仅保留在 Artifact 追溯。
        successCriteria: usesSystemStagePolicy ? [] : proposal.successCriteria,
        createdBy: state.fallbackApplied === true ? 'system' : 'ai',
        createdAt: committedAt,
      },
      stages: proposal.stages.map(stage => ({
        id: requireStageId(stage.order),
        planVersionId: versionId,
        order: stage.order,
        title: stage.title,
        objective: stage.objective,
        focusAreas: stage.focusAreas,
        // 新版本由 stagePolicy 执行；AI criteria 仅保留在 Artifact 追溯。
        successCriteria: usesSystemStagePolicy ? [] : stage.successCriteria,
        policy: compiledStageByOrder.get(stage.order)?.policy,
        kind: 'main' as const,
      })),
      cards: [...cardsToPersist.values()].flatMap(card => {
        const evidenceId =
          card.evidenceIndex === undefined
            ? undefined
            : `Q${card.evidenceIndex + 1}`;
        const assignment = evidenceId
          ? proposal.cardAssignments.find(
              item => item.evidenceId === evidenceId
            )
          : undefined;
        const stageId =
          stageIds.get(
            assignment?.stageOrder ??
              card.previousStageOrder ??
              stageSkeleton[0]?.order
          ) ?? [...stageIds.values()][0];
        return stageId
          ? [
              {
                planVersionId: versionId,
                stageId,
                cardId: card.cardId,
                priority: assignment?.priority ?? card.priority,
                reason: assignment?.reason || card.reason,
                source: 'existing_card' as const,
                baselineScore: card.baselineScore,
              },
            ]
          : [];
      }),
      newCardIntents: proposal.newCardIntents.flatMap((intent, index) => {
        const stageId = stageIds.get(intent.stageOrder);
        return stageId
          ? [
              {
                id: stableId('new-card-intent', input.requestId, index + 1),
                planVersionId: versionId,
                stageId,
                proposal: intent,
                status: 'pending' as const,
                createdAt: committedAt,
              },
            ]
          : [];
      }),
      nextPlanStatus: 'active',
      committedAt,
    });
    // 卡片落库后提前准备语音；计划完成不等待供应商或本地推理。
    void Promise.resolve()
      .then(() =>
        deps.prepareQuestionSpeech?.([...cardsToPersist.keys()].slice(0, 3))
      )
      .catch(() => undefined);
    const currentJob = getCurrentJob();
    await updateJob('succeeded', {
      completenessPercentage: currentJob.completenessPercentage ?? 100,
      missingLabels: currentJob.missingLabels,
      resultMode:
        state.fallbackApplied === true ? 'system_fallback' : 'ai_generated',
      warningCode:
        state.fallbackApplied === true
          ? 'review_plan_ai_generation_fallback'
          : undefined,
    });
  };
