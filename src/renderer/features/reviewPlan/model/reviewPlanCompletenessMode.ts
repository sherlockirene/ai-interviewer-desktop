import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';

/** 总览完整度所使用的计划版本契约模式。 */
export type ReviewPlanCompletenessMode = 'legacy' | 'stage_policy';

/**
 * 根据已持久化的阶段策略选择完整度契约。
 *
 * 策略版本的阶段退出条件由程序策略执行，旧版本仍使用 AI 规则契约。
 */
export const resolveReviewPlanCompletenessMode = (
  /** 当前计划版本中已持久化的阶段集合。 */
  bundle: Pick<ReviewPlanVersionBundle, 'stages'>
): ReviewPlanCompletenessMode =>
  bundle.stages.some(stage => stage.policy) ? 'stage_policy' : 'legacy';
