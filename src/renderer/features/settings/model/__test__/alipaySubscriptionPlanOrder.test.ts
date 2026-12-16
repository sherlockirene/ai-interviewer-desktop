/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import { describe, expect, it } from 'vitest';
import type { AlipaySubscriptionPlanSummary } from 'shared/billing/alipaySubscription';
import { sortAlipaySubscriptionPlans } from '../alipaySubscriptionPlanOrder';

const plan = (planId: string): AlipaySubscriptionPlanSummary => ({
  planId,
  name: planId,
  priceLabel: '',
  summary: '',
  features: [],
  points: null,
});

describe('支付宝订阅套餐展示顺序', () => {
  it('按基础、进阶、高级排列，保留未知套餐的原有相对顺序', () => {
    const result = sortAlipaySubscriptionPlans([
      plan('max'),
      plan('custom-b'),
      plan('pro'),
      plan('free'),
      plan('custom-a'),
    ]);

    expect(result.map((item) => item.planId)).toEqual([
      'free',
      'pro',
      'max',
      'custom-b',
      'custom-a',
    ]);
  });
});
