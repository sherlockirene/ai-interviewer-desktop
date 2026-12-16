// 根据计划预算编译确定性的阶段骨架和执行策略，不调用 AI。

import type {
  CompileReviewPlanStagePoliciesInput,
  CompiledReviewPlanStagePolicy,
  ReviewPlanStagePolicy,
  ReviewPlanStagePolicyCompilationResult,
  ReviewPlanStageTemplate,
} from 'shared/review-plan/types';

/** 现有排期使用的固定单卡练习时间估算，单位分钟。 */
const ESTIMATED_MINUTES_PER_CARD = 4;

const createPolicy = (
  /** 当前阶段模板。 */
  template: ReviewPlanStageTemplate,
  /** 计划中确认的卡片数量。 */
  cardCount: number
): ReviewPlanStagePolicy => {
  if (template === 'baseline') {
    return {
      policyVersion: 'stage-policy-v1',
      template,
      scope: 'all_cards',
      minCoverage: cardCount <= 10 ? 1 : 0.8,
      minMastery: 55,
      maxWeakCardRate: 1,
      minSpacedRecallCoverage: 0,
      requireRecentPassForRiskCards: false,
      provenance: 'system_policy',
    };
  }
  if (template === 'stabilize') {
    return {
      policyVersion: 'stage-policy-v1',
      template,
      scope: 'all_cards',
      minCoverage: 1,
      minMastery: 75,
      maxWeakCardRate: 0.25,
      minSpacedRecallCoverage: 0.6,
      requireRecentPassForRiskCards: true,
      provenance: 'system_policy',
    };
  }
  return {
    policyVersion: 'stage-policy-v1',
    template,
    scope: 'all_cards',
    minCoverage: 1,
    minMastery: 85,
    maxWeakCardRate: 0.1,
    minSpacedRecallCoverage: 0.8,
    requireRecentPassForRiskCards: true,
    provenance: 'system_policy',
  };
};

const createStage = (
  /** 阶段顺序。 */
  order: number,
  /** 阶段模板。 */
  template: ReviewPlanStageTemplate,
  /** 计划卡片数量。 */
  cardCount: number
): CompiledReviewPlanStagePolicy => ({
  order,
  template,
  policy: createPolicy(template, cardCount),
});

/** 根据计划预算生成阶段骨架和确定性策略。 */
export const compileReviewPlanStagePolicies = (
  /** 用户配置和卡片规模。 */
  input: CompileReviewPlanStagePoliciesInput
): ReviewPlanStagePolicyCompilationResult => {
  const cardCount = Math.max(0, Math.floor(input.cardCount));
  const durationDays = Math.max(1, Math.floor(input.durationDays));
  const dailyMinutes = Math.max(1, Math.floor(input.dailyMinutes));
  const dailyCapacity = Math.max(
    1,
    Math.floor(dailyMinutes / ESTIMATED_MINUTES_PER_CARD)
  );
  const baselineDays = Math.ceil(cardCount / dailyCapacity);
  const remainingDays = durationDays - baselineDays;
  // 计划天数只描述建议训练窗口，不裁剪产品状态机中的固定三关。
  const templates: ReviewPlanStageTemplate[] = [
    'baseline',
    'stabilize',
    'transfer',
  ];

  return {
    dailyCapacity,
    baselineDays,
    remainingDays,
    stages: templates.map((template, index) =>
      createStage(index + 1, template, cardCount)
    ),
    intensity: input.intensity,
  };
};
