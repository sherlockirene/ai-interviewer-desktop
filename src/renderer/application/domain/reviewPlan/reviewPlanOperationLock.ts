/** 计划级后台 AI 操作的互斥类型。 */
export type ReviewPlanOperation = 'diagnosis' | 'adjustment';

const activeOperations = new Map<string, ReviewPlanOperation>();

/** 尝试为一个计划占用后台 AI 操作锁。 */
export const acquireReviewPlanOperation = (
  /** 计划长期标识。 */ planId: string,
  /** 当前准备执行的后台操作。 */ operation: ReviewPlanOperation
): boolean => {
  if (activeOperations.has(planId)) return false;
  activeOperations.set(planId, operation);
  return true;
};

/** 释放计划级后台 AI 操作锁。 */
export const releaseReviewPlanOperation = (
  /** 计划长期标识。 */ planId: string
): void => {
  activeOperations.delete(planId);
};
