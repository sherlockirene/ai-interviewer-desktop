// 将已经校验的调整动作编译为不可变计划版本提交输入。
import type {
  CommitReviewPlanVersionInput,
  NewCardIntent,
  ReviewPlanCard,
  ReviewPlanPendingPatchRecord,
  ReviewPlanStage,
  ReviewPlanVersionBundle,
  ValidatedReviewPlanAdjustmentAction,
  ValidatedReviewPlanAdjustmentPatch,
} from 'shared/review-plan/types';
import { compileReviewPlanStagePolicies } from './ReviewPlanStagePolicyCompiler';

const actionForCard = (
  /** 已校验动作集合。 */
  actions: ValidatedReviewPlanAdjustmentAction[],
  /** 真实卡片标识。 */
  cardId: string,
  /** 动作类型。 */
  kind: 'set_card_priority' | 'move_card'
) => actions.find(action => action.kind === kind && action.cardId === cardId);

/** 编译计划版本提交，确保阶段、卡片和新卡意图都指向新版本。 */
export const buildReviewPlanVersionCommit = (
  /** 基础版本、已校验补丁与新标识依赖。 */
  input: {
    /** 当前生效快照。 */
    bundle: ReviewPlanVersionBundle;
    /** 已通过安全校验的补丁。 */
    patch: ValidatedReviewPlanAdjustmentPatch;
    /** 补丁元数据。 */
    record: ReviewPlanPendingPatchRecord;
    /** 提交时间。 */
    now: number;
    /** 业务标识生成器。 */
    createId: (scope: string) => string;
  }
): CommitReviewPlanVersionInput => {
  const { bundle, patch, record, now, createId } = input;
  const contract = patch.actions.find(
    action => action.kind === 'change_plan_contract'
  );
  const durationDays =
    contract?.kind === 'change_plan_contract' &&
    typeof contract.durationDays === 'number' &&
    Number.isFinite(contract.durationDays) &&
    contract.durationDays > 0
      ? Math.floor(contract.durationDays)
      : bundle.version.durationDays;
  const dailyMinutes =
    contract?.kind === 'change_plan_contract' &&
    typeof contract.dailyMinutes === 'number' &&
    Number.isFinite(contract.dailyMinutes) &&
    contract.dailyMinutes > 0
      ? Math.floor(contract.dailyMinutes)
      : bundle.version.dailyMinutes;
  const intensity =
    contract?.kind === 'change_plan_contract' && contract.intensity
      ? contract.intensity
      : bundle.version.intensity;
  const compiledPolicies = compileReviewPlanStagePolicies({
    cardCount: bundle.cards.length,
    durationDays,
    dailyMinutes,
    intensity,
  }).stages;
  const versionId = createId(`review-plan-version:${bundle.plan.id}:${now}`);
  const replacement = patch.actions.find(
    action => action.kind === 'replace_main_stages'
  );
  const policyMainStageCount = bundle.stages.filter(
    stage => stage.kind === 'main' && stage.policy
  ).length;
  /** 阶段数量由程序预算编译，修改预算不能静默沿用不匹配的阶段骨架。 */
  if (
    !replacement &&
    policyMainStageCount > 0 &&
    compiledPolicies.length !== policyMainStageCount
  ) {
    throw new Error('review_plan_stage_policy_requires_replacement');
  }
  /** 策略计划替换阶段时必须逐一承接程序编译出的每个阶段。 */
  if (
    replacement &&
    policyMainStageCount > 0 &&
    replacement.stages.length !== compiledPolicies.length
  ) {
    throw new Error('review_plan_stage_policy_replacement_count_mismatch');
  }
  const stageIdMap = new Map<string, string>();
  const stages: ReviewPlanStage[] = [];
  if (replacement?.kind === 'replace_main_stages') {
    replacement.stages.forEach((stage, index) => {
      const id = createId(`review-plan-stage:${versionId}:${index}`);
      const sourceStages = stage.sourceStageIds.flatMap(sourceStageId =>
        bundle.stages.filter(sourceStage => sourceStage.id === sourceStageId)
      );
      const compiledPolicy = compiledPolicies[index]?.policy;
      if (policyMainStageCount > 0 && !compiledPolicy) {
        throw new Error('review_plan_stage_policy_replacement_policy_missing');
      }
      stageIdMap.set(`replacement:${index}`, id);
      for (const sourceStageId of stage.sourceStageIds) {
        stageIdMap.set(sourceStageId, id);
      }
      stages.push({
        id,
        planVersionId: versionId,
        order: index + 1,
        title: stage.title,
        objective: stage.objective,
        focusAreas: [...new Set(sourceStages.flatMap(item => item.focusAreas))],
        successCriteria:
          sourceStages.length === 1
            ? (sourceStages[0]?.successCriteria ??
              bundle.version.successCriteria)
            : bundle.version.successCriteria,
        ...(policyMainStageCount > 0 && compiledPolicy
          ? { policy: compiledPolicy }
          : {}),
        kind: 'main',
      });
    });

    const existingRemedialStages = bundle.stages.filter(
      stage => stage.kind === 'remedial'
    );
    const remedialStageIds = new Map<string, string>();
    for (const stage of existingRemedialStages) {
      remedialStageIds.set(
        stage.id,
        createId(`review-plan-remedial-stage:${versionId}:existing:${stage.id}`)
      );
    }
    for (const stage of existingRemedialStages) {
      const id = remedialStageIds.get(stage.id);
      if (!id) throw new Error('stage_mapping_required');
      stageIdMap.set(stage.id, id);
      stages.push({
        ...stage,
        id,
        planVersionId: versionId,
        order: stages.length + 1,
        returnToStageId: stage.returnToStageId
          ? stageIdMap.get(stage.returnToStageId)
          : undefined,
      });
    }
  } else {
    for (const [index, stage] of bundle.stages.entries()) {
      const id = createId(`review-plan-stage:${versionId}:${index}`);
      stageIdMap.set(stage.id, id);
      stages.push({
        ...stage,
        id,
        planVersionId: versionId,
        returnToStageId: undefined,
      });
    }
    for (const [index, stage] of bundle.stages.entries()) {
      const target = stages[index];
      if (target && stage.returnToStageId) {
        target.returnToStageId = stageIdMap.get(stage.returnToStageId);
      }
    }
  }
  const remedialStageByCard = new Map<string, string>();
  for (const [index, action] of patch.actions.entries()) {
    if (action.kind !== 'create_remedial_stage') continue;
    const id = createId(`review-plan-remedial-stage:${versionId}:${index}`);
    stages.push({
      id,
      planVersionId: versionId,
      order: stages.length + 1,
      title: action.title,
      objective: action.objective,
      focusAreas: [],
      successCriteria: [{ type: 'minimum_attempts', count: 1 }],
      kind: 'remedial',
      returnToStageId: stageIdMap.get(action.returnToStageId),
      maximumDurationDays: action.durationDays,
    });
    for (const cardId of action.cardIds) {
      remedialStageByCard.set(cardId, id);
    }
  }
  if (!stages[0]) throw new Error('review_plan_adjustment_empty_stages');
  if (replacement?.kind === 'replace_main_stages') {
    if (bundle.newCardIntents.some(intent => !stageIdMap.has(intent.stageId))) {
      throw new Error('stage_mapping_required');
    }
    for (const action of patch.actions) {
      if (
        (action.kind === 'move_card' &&
          !stageIdMap.has(action.targetStageId)) ||
        (action.kind === 'add_new_card_intent' &&
          !stageIdMap.has(action.stageId)) ||
        (action.kind === 'create_remedial_stage' &&
          !stageIdMap.has(action.returnToStageId))
      ) {
        throw new Error('stage_mapping_required');
      }
    }
  }
  const cards: ReviewPlanCard[] = bundle.cards.map(card => {
    const priority = actionForCard(
      patch.actions,
      card.cardId,
      'set_card_priority'
    );
    const move = actionForCard(patch.actions, card.cardId, 'move_card');
    const targetStageId =
      remedialStageByCard.get(card.cardId) ??
      (move?.kind === 'move_card'
        ? stageIdMap.get(move.targetStageId)
        : stageIdMap.get(card.stageId));
    if (!targetStageId) throw new Error('stage_mapping_required');
    return {
      ...card,
      planVersionId: versionId,
      stageId: targetStageId,
      priority:
        priority?.kind === 'set_card_priority'
          ? priority.priority
          : card.priority,
      reason:
        move?.kind === 'move_card'
          ? move.reason
          : priority?.kind === 'set_card_priority'
            ? priority.reason
            : card.reason,
    };
  });
  const newCardIntents: NewCardIntent[] = [
    ...bundle.newCardIntents.map(intent => {
      const stageId = stageIdMap.get(intent.stageId);
      if (!stageId) throw new Error('stage_mapping_required');
      const stageOrder = stages.find(stage => stage.id === stageId)?.order;
      return {
        ...intent,
        id: createId(`review-plan-existing-intent:${versionId}:${intent.id}`),
        planVersionId: versionId,
        stageId,
        proposal: {
          ...intent.proposal,
          ...(stageOrder !== undefined ? { stageOrder } : {}),
        },
      };
    }),
    ...patch.actions.flatMap((action, index) =>
      action.kind === 'add_new_card_intent'
        ? (() => {
            const stageId = stageIdMap.get(action.stageId);
            if (!stageId) throw new Error('stage_mapping_required');
            return [
              {
                id: createId(
                  `review-plan-new-card-intent:${versionId}:${index}`
                ),
                planVersionId: versionId,
                stageId,
                proposal: {
                  stageOrder:
                    stages.find(stage => stage.id === stageId)?.order ?? 1,
                  topic: action.topic,
                  reason: action.questionGoal,
                  difficulty:
                    action.difficulty === 'medium'
                      ? ('intermediate' as const)
                      : action.difficulty,
                  evaluationFocus: action.expectedEvidence,
                  suggestedCount: 1,
                },
                status: 'pending' as const,
                createdAt: now,
              },
            ];
          })()
        : []
    ),
  ];
  return {
    planId: bundle.plan.id,
    expectedBaseVersionId: bundle.version.id,
    version: {
      ...bundle.version,
      id: versionId,
      versionNumber: bundle.version.versionNumber + 1,
      baseVersionId: bundle.version.id,
      proposalArtifactId: record.patch.proposalArtifactId,
      goal:
        contract?.kind === 'change_plan_contract' && contract.goal
          ? contract.goal
          : bundle.version.goal,
      durationDays:
        contract?.kind === 'change_plan_contract' && contract.durationDays
          ? contract.durationDays
          : bundle.version.durationDays,
      dailyMinutes:
        contract?.kind === 'change_plan_contract' && contract.dailyMinutes
          ? contract.dailyMinutes
          : bundle.version.dailyMinutes,
      intensity:
        contract?.kind === 'change_plan_contract' && contract.intensity
          ? contract.intensity
          : bundle.version.intensity,
      rationale: patch.rationale,
      createdBy: 'ai',
      createdAt: now,
    },
    stages,
    cards,
    newCardIntents,
    nextPlanStatus: bundle.plan.status === 'paused' ? 'paused' : 'active',
    committedAt: now,
  };
};
