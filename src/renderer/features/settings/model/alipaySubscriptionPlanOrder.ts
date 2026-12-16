/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import type { AlipaySubscriptionPlanSummary } from 'shared/billing/alipaySubscription';

/** 中文：订阅套餐按产品等级展示，不受服务端 ID 字母顺序影响。 */
const PLAN_TIER_ORDER = ['free', 'pro', 'max'];

/** 中文：按基础、进阶、高级排序；未知套餐保持服务端返回的相对次序。 */
export const sortAlipaySubscriptionPlans = (
  /** 中文：从服务端套餐目录读取的订阅套餐。 */
  plans: AlipaySubscriptionPlanSummary[]
): AlipaySubscriptionPlanSummary[] => {
  const rank = (planId: string): number => {
    const index = PLAN_TIER_ORDER.indexOf(planId);
    return index === -1 ? Number.POSITIVE_INFINITY : index;
  };

  return [...plans].sort((left, right) => {
    const leftRank = rank(left.planId);
    const rightRank = rank(right.planId);
    return leftRank === rightRank ? 0 : leftRank - rightRank;
  });
};
