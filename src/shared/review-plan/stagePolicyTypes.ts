// 复习计划阶段骨架、程序策略和策略编译结果共享契约。

import type { ReviewPlanIntensity } from './planTypes';

/** 阶段使用的固定训练模板。 */
export type ReviewPlanStageTemplate =
  | 'baseline'
  | 'stabilize'
  | 'transfer';

/** 阶段评估策略的来源。 */
export type ReviewPlanStagePolicyProvenance =
  | 'system_policy'
  | 'legacy';

/** 程序预先提供给 AI 的阶段骨架。 */
export interface ReviewPlanStageSkeleton {
  /** 阶段在计划中的稳定顺序。 */
  order: number;
  /** 程序确定的阶段模板。 */
  template: ReviewPlanStageTemplate;
  /** 给 AI 解释程序策略的简短摘要。 */
  policySummary: string;
}

/** 程序编译后的阶段执行策略，不由 AI 直接决定。 */
export interface ReviewPlanStagePolicy {
  /** 策略版本，用于未来变更和历史解释。 */
  policyVersion: 'stage-policy-v1';
  /** 阶段采用的固定训练模板。 */
  template: ReviewPlanStageTemplate;
  /** 阶段评估全部计划卡，或只评估重点卡。 */
  scope: 'all_cards' | 'focus_cards';
  /** 阶段要求的最低有效练习覆盖率。 */
  minCoverage: number;
  /** 阶段要求的最低整体掌握度。 */
  minMastery: number;
  /** 允许的低掌握卡片最大比例。 */
  maxWeakCardRate: number;
  /** 间隔后再次回忆的最低卡片覆盖率。 */
  minSpacedRecallCoverage: number;
  /** 高风险卡最近一次是否必须达到掌握。 */
  requireRecentPassForRiskCards: boolean;
  /** 策略来源，旧计划使用 legacy。 */
  provenance: ReviewPlanStagePolicyProvenance;
}

/** 判断数据库或跨进程输入是否为当前版本可执行的阶段策略。 */
export const isReviewPlanStagePolicy = (
  /** 未知来源的阶段策略候选值。 */ value: unknown
): value is ReviewPlanStagePolicy => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const isRate = (/** 未知比例候选值。 */ item: unknown): item is number =>
    typeof item === 'number' && Number.isFinite(item) && item >= 0 && item <= 1;
  return (
    candidate.policyVersion === 'stage-policy-v1' &&
    ['baseline', 'stabilize', 'transfer'].includes(String(candidate.template)) &&
    ['all_cards', 'focus_cards'].includes(String(candidate.scope)) &&
    isRate(candidate.minCoverage) &&
    typeof candidate.minMastery === 'number' &&
    Number.isFinite(candidate.minMastery) &&
    candidate.minMastery >= 0 &&
    candidate.minMastery <= 100 &&
    isRate(candidate.maxWeakCardRate) &&
    isRate(candidate.minSpacedRecallCoverage) &&
    typeof candidate.requireRecentPassForRiskCards === 'boolean' &&
    ['system_policy', 'legacy'].includes(String(candidate.provenance))
  );
};

/** 生成阶段策略所需的计划配置。 */
export interface CompileReviewPlanStagePoliciesInput {
  /** 用户确认纳入计划的去重卡片数量。 */
  cardCount: number;
  /** 计划持续自然日数。 */
  durationDays: number;
  /** 每日练习时间预算，单位分钟。 */
  dailyMinutes: number;
  /** 当前计划使用的 FSRS 强度配置。 */
  intensity: ReviewPlanIntensity;
}

/** 一个带顺序的已编译阶段及其策略。 */
export interface CompiledReviewPlanStagePolicy {
  /** 阶段在计划中的稳定顺序。 */
  order: number;
  /** 程序决定的阶段模板。 */
  template: ReviewPlanStageTemplate;
  /** 程序决定的执行策略。 */
  policy: ReviewPlanStagePolicy;
}

/** 阶段策略编译的完整确定性结果。 */
export interface ReviewPlanStagePolicyCompilationResult {
  /** 每日按固定单卡时长估算的最大新卡数。 */
  dailyCapacity: number;
  /** 完成全部卡片首次覆盖所需的估算自然日数。 */
  baselineDays: number;
  /** 首次覆盖之后剩余的计划日数。 */
  remainingDays: number;
  /** 编译出的阶段骨架和策略。 */
  stages: CompiledReviewPlanStagePolicy[];
  /** 编译时保留的计划强度。 */
  intensity: ReviewPlanIntensity;
}
