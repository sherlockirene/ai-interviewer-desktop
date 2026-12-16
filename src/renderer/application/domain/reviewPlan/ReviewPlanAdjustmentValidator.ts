import type { ReviewPriority } from 'shared/review-plan/commonTypes';
import type { ReviewPlanIntensity } from 'shared/review-plan/planTypes';
// 把 AI 短引用候选转换为受控业务补丁，不执行任何写入。
import type {
  ReviewPlanAdjustmentActionProposal,
  ReviewPlanAdjustmentProposal,
  ValidatedReviewPlanAdjustmentAction,
  ValidatedReviewPlanAdjustmentPatch,
} from 'shared/review-plan/types';
import { isReviewPlanAdjustmentActionKind } from 'shared/review-plan/types';
import type { ReviewPlanDiagnosisReferenceMap } from './ReviewPlanDiagnosisSnapshotBuilder';

/** 调整候选校验输入。 */
export interface ValidateReviewPlanAdjustmentInput {
  /** 公共解析器恢复的 AI 候选。 */ proposal: ReviewPlanAdjustmentProposal;
  /** 本次诊断短编号到真实 ID 的本地映射。 */
  referenceMap: ReviewPlanDiagnosisReferenceMap;
  /** 当前版本中已有卡片的确定性状态，用于过滤无变化动作。 */
  currentCards?: readonly ReviewPlanAdjustmentCurrentCard[];
  /** 当前版本的计划合同，用于校验合同边界和无变化动作。 */
  currentPlan?: ReviewPlanAdjustmentCurrentPlan;
  /** 当前版本阶段，用于限制主阶段重构的承接范围。 */
  currentStages?: readonly ReviewPlanAdjustmentCurrentStage[];
}

/** 调整校验使用的已有卡片最小事实。 */
export interface ReviewPlanAdjustmentCurrentCard {
  /** 真实卡片标识。 */
  cardId: string;
  /** 当前所属阶段标识。 */
  stageId: string;
  /** 当前卡片优先级。 */
  priority: ReviewPriority;
}

/** 调整校验使用的当前阶段最小事实。 */
export interface ReviewPlanAdjustmentCurrentStage {
  /** 真实阶段标识。 */
  stageId: string;
  /** 主训练阶段或短期补救阶段。 */
  kind: 'main' | 'remedial';
}

/** 调整校验使用的当前计划合同最小事实。 */
export interface ReviewPlanAdjustmentCurrentPlan {
  /** 当前计划目标。 */
  goal: string;
  /** 当前计划持续天数。 */
  durationDays: number;
  /** 当前每日投入分钟数。 */
  dailyMinutes: number;
  /** 当前复习强度。 */
  intensity: ReviewPlanIntensity;
}

/** 调整候选的可应用或稳定失败结果。 */
export type ReviewPlanAdjustmentValidationResult =
  | { status: 'valid'; patch: ValidatedReviewPlanAdjustmentPatch }
  | {
      status: 'invalid';
      errorCode:
        | 'unsupported_action'
        | 'invalid_reference'
        | 'remedial_stage_limit_exceeded'
        | 'invalid_plan_contract'
        | 'duplicate_adjustment'
        | 'conflicting_adjustment'
        | 'stage_kind_invalid'
        | 'stage_mapping_required'
        | 'empty_adjustment';
    };

const mapAction = (
  /** 一条白名单内的候选动作。 */ action: ReviewPlanAdjustmentActionProposal,
  /** 短编号映射。 */ refs: ReviewPlanDiagnosisReferenceMap,
  /** 缺少非语义理由时使用的提案总理由。 */ fallbackReason: string
): ValidatedReviewPlanAdjustmentAction | undefined => {
  if (action.kind === 'set_card_priority') {
    const cardId = refs.cards[action.cardRef];
    return cardId
      ? {
          kind: action.kind,
          cardId,
          priority: action.priority,
          reason: action.reason?.trim() || fallbackReason,
        }
      : undefined;
  }
  if (action.kind === 'move_card') {
    const cardId = refs.cards[action.cardRef];
    const targetStageId = refs.stages[action.targetStageRef];
    return cardId && targetStageId
      ? {
          kind: action.kind,
          cardId,
          targetStageId,
          reason: action.reason?.trim() || fallbackReason,
        }
      : undefined;
  }
  if (action.kind === 'create_remedial_stage') {
    const cardIds = action.cardRefs.map(ref => refs.cards[ref]).filter(Boolean);
    const returnToStageId = refs.stages[action.returnToStageRef];
    return returnToStageId && cardIds.length === action.cardRefs.length
      ? {
          kind: action.kind,
          title: action.title,
          objective: action.objective,
          durationDays: action.durationDays,
          cardIds,
          returnToStageId,
        }
      : undefined;
  }
  if (action.kind === 'add_new_card_intent') {
    const stageId = refs.stages[action.stageRef];
    return stageId
      ? {
          kind: action.kind,
          stageId,
          topic: action.topic,
          questionGoal: action.questionGoal,
          expectedEvidence: action.expectedEvidence,
          difficulty: action.difficulty,
        }
      : undefined;
  }
  if (action.kind === 'replace_main_stages') {
    const sourceStageIds = action.stages.map(stage =>
      stage.sourceStageRefs.map(ref => refs.stages[ref])
    );
    if (sourceStageIds.some(ids => ids.some(id => !id))) return undefined;
    return {
      kind: action.kind,
      stages: action.stages.map((stage, index) => ({
        title: stage.title,
        objective: stage.objective,
        sourceStageIds:
          sourceStageIds[index]?.filter((id): id is string => Boolean(id)) ??
          [],
      })),
    };
  }
  return action;
};

/** 校验引用、动作白名单和补救规模，机械缺失只补全理由。 */
export const validateReviewPlanAdjustment = (
  /** AI 候选和短引用映射。 */ input: ValidateReviewPlanAdjustmentInput
): ReviewPlanAdjustmentValidationResult => {
  if (input.proposal.actions.length === 0)
    return { status: 'invalid', errorCode: 'empty_adjustment' };
  if (!input.proposal.summary.trim() || !input.proposal.rationale.trim())
    return { status: 'invalid', errorCode: 'empty_adjustment' };
  const singletonActionKinds = new Set([
    'change_plan_contract',
    'replace_main_stages',
  ]);
  for (const kind of singletonActionKinds) {
    if (
      input.proposal.actions.filter(action => action.kind === kind).length > 1
    ) {
      return { status: 'invalid', errorCode: 'duplicate_adjustment' };
    }
  }
  for (const action of input.proposal.actions) {
    if (!isReviewPlanAdjustmentActionKind(action.kind))
      return { status: 'invalid', errorCode: 'unsupported_action' };
    if (
      action.kind === 'create_remedial_stage' &&
      (action.durationDays < 1 ||
        action.durationDays > 3 ||
        action.cardRefs.length < 1 ||
        action.cardRefs.length > 3)
    ) {
      return {
        status: 'invalid',
        errorCode: 'remedial_stage_limit_exceeded',
      };
    }
  }
  const actions = input.proposal.actions.map(action =>
    mapAction(action, input.referenceMap, input.proposal.rationale)
  );
  if (actions.some(action => !action))
    return { status: 'invalid', errorCode: 'invalid_reference' };

  const mappedActions = actions as ValidatedReviewPlanAdjustmentAction[];
  const replacement = mappedActions.find(
    action => action.kind === 'replace_main_stages'
  );
  if (replacement?.kind === 'replace_main_stages') {
    const sourceStageIds = replacement.stages.flatMap(
      stage => stage.sourceStageIds
    );
    if (new Set(sourceStageIds).size !== sourceStageIds.length) {
      return { status: 'invalid', errorCode: 'stage_mapping_required' };
    }
    if (input.currentStages) {
      const currentStageKindById = new Map(
        input.currentStages.map(stage => [stage.stageId, stage.kind])
      );
      if (
        sourceStageIds.some(
          stageId => currentStageKindById.get(stageId) !== 'main'
        )
      ) {
        return { status: 'invalid', errorCode: 'stage_kind_invalid' };
      }
      const currentMainStageIds = input.currentStages
        .filter(stage => stage.kind === 'main')
        .map(stage => stage.stageId);
      if (
        currentMainStageIds.some(stageId => !sourceStageIds.includes(stageId))
      ) {
        return { status: 'invalid', errorCode: 'stage_mapping_required' };
      }
    } else {
      const currentCardStageIds = new Set(
        (input.currentCards ?? []).map(card => card.stageId)
      );
      if (
        [...currentCardStageIds].some(
          stageId => !sourceStageIds.includes(stageId)
        )
      ) {
        return { status: 'invalid', errorCode: 'stage_mapping_required' };
      }
    }
  }
  const priorityByCard = new Map<string, ReviewPriority>();
  const moveByCard = new Map<string, string>();
  const remedialCardOwner = new Map<string, number>();
  for (const action of mappedActions) {
    if (action.kind === 'set_card_priority') {
      const previous = priorityByCard.get(action.cardId);
      if (previous) {
        return {
          status: 'invalid',
          errorCode:
            previous === action.priority
              ? 'duplicate_adjustment'
              : 'conflicting_adjustment',
        };
      }
      priorityByCard.set(action.cardId, action.priority);
    }
    if (action.kind === 'move_card') {
      const previous = moveByCard.get(action.cardId);
      if (previous) {
        return {
          status: 'invalid',
          errorCode:
            previous === action.targetStageId
              ? 'duplicate_adjustment'
              : 'conflicting_adjustment',
        };
      }
      moveByCard.set(action.cardId, action.targetStageId);
    }
    if (action.kind === 'create_remedial_stage') {
      for (const cardId of action.cardIds) {
        if (remedialCardOwner.has(cardId)) {
          return { status: 'invalid', errorCode: 'duplicate_adjustment' };
        }
        remedialCardOwner.set(cardId, remedialCardOwner.size);
      }
    }
    if (action.kind === 'change_plan_contract') {
      const hasField =
        Boolean(action.goal?.trim()) ||
        action.durationDays !== undefined ||
        action.dailyMinutes !== undefined ||
        action.intensity !== undefined;
      if (!hasField) {
        return { status: 'invalid', errorCode: 'empty_adjustment' };
      }
      if (
        (action.durationDays !== undefined &&
          (!Number.isInteger(action.durationDays) ||
            action.durationDays < 1 ||
            action.durationDays > 365)) ||
        (action.dailyMinutes !== undefined &&
          (!Number.isInteger(action.dailyMinutes) ||
            action.dailyMinutes < 1 ||
            action.dailyMinutes > 1_440))
      ) {
        return { status: 'invalid', errorCode: 'invalid_plan_contract' };
      }
    }
  }
  if ([...moveByCard.keys()].some(cardId => remedialCardOwner.has(cardId))) {
    return { status: 'invalid', errorCode: 'conflicting_adjustment' };
  }

  const currentCardById = new Map(
    (input.currentCards ?? []).map(card => [card.cardId, card])
  );
  const currentPlan = input.currentPlan;
  const effectiveActions = mappedActions.filter(action => {
    if (action.kind === 'set_card_priority') {
      return currentCardById.get(action.cardId)?.priority !== action.priority;
    }
    if (action.kind === 'move_card') {
      return (
        currentCardById.get(action.cardId)?.stageId !== action.targetStageId
      );
    }
    if (action.kind === 'change_plan_contract' && currentPlan) {
      return Boolean(
        (action.goal?.trim() && action.goal.trim() !== currentPlan.goal) ||
          (action.durationDays !== undefined &&
            action.durationDays !== currentPlan.durationDays) ||
          (action.dailyMinutes !== undefined &&
            action.dailyMinutes !== currentPlan.dailyMinutes) ||
          (action.intensity !== undefined &&
            action.intensity !== currentPlan.intensity)
      );
    }
    return true;
  });
  if (effectiveActions.length === 0)
    return { status: 'invalid', errorCode: 'empty_adjustment' };
  return {
    status: 'valid',
    patch: {
      summary: input.proposal.summary,
      rationale: input.proposal.rationale,
      actions: effectiveActions,
    },
  };
};
