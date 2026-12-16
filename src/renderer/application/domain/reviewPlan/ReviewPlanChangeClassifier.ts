// 使用稳定规则对已校验计划补丁进行变更分级。
import type { ValidatedReviewPlanAdjustmentPatch } from 'shared/review-plan/types';

/** 返回无需变更、可自动应用的小调整或必须确认的重大调整。 */
export const classifyReviewPlanChange = (
  /** 已通过引用和安全校验的候选补丁。 */
  patch: ValidatedReviewPlanAdjustmentPatch
): 'none' | 'minor' | 'major' => {
  if (patch.actions.length === 0) return 'none';
  if (
    patch.actions.some(
      action =>
        action.kind === 'change_plan_contract' ||
        action.kind === 'replace_main_stages'
    )
  ) {
    return 'major';
  }
  const priorityChangeCount = patch.actions.filter(
    action => action.kind === 'set_card_priority'
  ).length;
  const movedCardCount = new Set(
    patch.actions.flatMap(action =>
      action.kind === 'move_card' ? [action.cardId] : []
    )
  ).size;
  const remedialStageCount = patch.actions.filter(
    action => action.kind === 'create_remedial_stage'
  ).length;
  const newCardIntentCount = patch.actions.filter(
    action => action.kind === 'add_new_card_intent'
  ).length;
  return priorityChangeCount > 3 ||
    movedCardCount > 3 ||
    remedialStageCount > 1 ||
    newCardIntentCount > 3 ||
    patch.actions.length > 6
    ? 'major'
    : 'minor';
};
