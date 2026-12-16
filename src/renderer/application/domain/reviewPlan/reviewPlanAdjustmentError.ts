// 计划调整链路共享的稳定错误码与异常脱敏规则。

/** 允许跨 Service、Graph 和 UI 传递的计划调整错误码。 */
export const STABLE_REVIEW_PLAN_ADJUSTMENT_ERROR_CODES = new Set([
  'review_plan_operation_in_progress',
  'review_plan_diagnosis_incomplete',
  'review_plan_adjustment_incomplete',
  'invalid_review_plan_adjustment',
  'invalid_adjustment_reference_discarded',
  'unsupported_action',
  'invalid_reference',
  'remedial_stage_limit_exceeded',
  'invalid_plan_contract',
  'duplicate_adjustment',
  'conflicting_adjustment',
  'stage_kind_invalid',
  'stage_mapping_required',
  'review_plan_stage_policy_requires_replacement',
  'review_plan_stage_policy_replacement_count_mismatch',
  'review_plan_stage_policy_replacement_policy_missing',
  'review_plan_adjustment_reference_missing',
  'review_plan_version_conflict',
  'empty_adjustment',
  'review_plan_not_found',
  'review_plan_patch_not_found',
  'review_plan_adjustment_empty_stages',
  'review_plan_patch_not_saved',
]);

/** 把底层异常转换为可持久化、可展示的稳定错误码。 */
export const normalizeReviewPlanAdjustmentErrorCode = (
  /** 业务服务或外部依赖抛出的未知异常。 */
  error: unknown
) => {
  const message = error instanceof Error ? error.message : '';
  const code =
    error && typeof error === 'object' && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined;
  return typeof code === 'string' && STABLE_REVIEW_PLAN_ADJUSTMENT_ERROR_CODES.has(code)
    ? code
    : STABLE_REVIEW_PLAN_ADJUSTMENT_ERROR_CODES.has(message)
      ? message
      : 'review_plan_adjustment_failed';
};
