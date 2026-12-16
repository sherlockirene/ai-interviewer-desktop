// 生成计划前的预算归一化与程序阶段骨架准备。
import type {
  ReviewPlanIntensity,
  ReviewPlanStageSkeleton,
} from 'shared/review-plan/types';
import type { compileReviewPlanStagePolicies } from './ReviewPlanStagePolicyCompiler';

/** 未填写计划预算时使用的确定性每日投入分钟数。 */
export const DEFAULT_REVIEW_PLAN_DAILY_MINUTES = 30;
/** 未填写计划预算时使用的确定性复习强度。 */
export const DEFAULT_REVIEW_PLAN_INTENSITY: ReviewPlanIntensity = 'standard';

/** 将可能来自设置表单的数值约束为可用于阶段编译的正整数。 */
export const normalizePositiveInteger = (
  /** 待约束的用户输入。 */ value: number | undefined,
  /** 输入缺失或非法时的系统默认值。 */ fallback: number
): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.floor(value))
    : fallback;

/** 把程序策略压缩成只读入 AI 的阶段说明。 */
const createStagePolicySummary = (
  /** 当前阶段使用的程序策略。 */ stage: ReturnType<
    typeof compileReviewPlanStagePolicies
  >['stages'][number]
): string => {
  const { policy } = stage;
  const weakRate = Math.round(policy.maxWeakCardRate * 100);
  const spacedRate = Math.round(policy.minSpacedRecallCoverage * 100);
  const coverage = Math.round(policy.minCoverage * 100);
  const mastery = `${policy.minMastery}分`;
  if (policy.template === 'baseline') {
    return `程序要求有效覆盖率至少 ${coverage}%，整体掌握度达到${mastery}；本阶段用于建立复习基线。`;
  }
  if (policy.template === 'stabilize') {
    return `程序要求有效覆盖率至少 ${coverage}%、整体掌握度达到${mastery}、低掌握卡不超过${weakRate}%，并完成${spacedRate}%的间隔回忆。`;
  }
  return `程序要求有效覆盖率至少 ${coverage}%、整体掌握度达到${mastery}、低掌握卡不超过${weakRate}%，并完成${spacedRate}%的间隔回忆及高风险卡通过；当前评估范围内到期卡完成率达到100%（无到期卡视为满足）。`;
};

/** 把确定性编译结果转换为只读入 AI 的阶段骨架。 */
export const createReviewPlanStageSkeleton = (
  /** 阶段策略编译结果。 */ compilation: ReturnType<
    typeof compileReviewPlanStagePolicies
  >
): ReviewPlanStageSkeleton[] =>
  compilation.stages.map(stage => ({
    order: stage.order,
    template: stage.template,
    policySummary: createStagePolicySummary(stage),
  }));
