// 同一卡片跨计划复用时的确定性复习强度策略。
import type {
  ReviewPlanIntensity,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

const INTENSITY_WEIGHT: Record<ReviewPlanIntensity, number> = {
  light: 1,
  standard: 2,
  intensive: 3,
};

/**
 * 从包含当前卡片的激活计划中选择最高复习强度。
 * 暂停、完成和归档计划不参与正式 FSRS 排期。
 */
export const resolveHighestActiveReviewIntensity = (
  /** 要排期的原子卡片标识。 */ cardId: string,
  /** 可供判断的当前计划版本快照。 */ bundles: ReviewPlanVersionBundle[]
): ReviewPlanIntensity => {
  let resolved: ReviewPlanIntensity = 'standard';
  let matched = false;
  for (const bundle of bundles) {
    if (bundle.plan.status !== 'active') continue;
    if (!bundle.cards.some(card => card.cardId === cardId)) continue;
    const intensity = bundle.version.intensity;
    if (!matched || INTENSITY_WEIGHT[intensity] > INTENSITY_WEIGHT[resolved]) {
      resolved = intensity;
      matched = true;
    }
  }
  return resolved;
};
