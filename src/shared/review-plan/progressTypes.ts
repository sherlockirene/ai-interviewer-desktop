// 复习计划成功规则评估与确定性进度快照契约。

import type { ReviewPlanStage } from './planTypes';

/** 一条阶段成功规则的确定性评估结果。 */
export interface StageRuleEvaluation {
  /** 规则所属阶段。 */
  stageId: string;
  /** 规则在阶段 successCriteria 中的稳定索引。 */
  ruleIndex: number;
  /** 当前数据是否已经满足该规则。 */
  satisfied: boolean;
  /** 当前规则的确定性数值，例如次数、分数或比例。 */
  currentValue: number;
  /** 当前规则要求达到的确定性目标值。 */
  targetValue: number;
  /** 面向总览展示的简短规则进度说明。 */
  explanation: string;
  /** 支撑该判断的真实练习标识。 */
  evidenceAttemptIds: string[];
  /** 当前规则最近一次计算时间。 */
  evaluatedAt: number;
}

/** 程序阶段策略中的固定门控类型。 */
export type StagePolicyGate =
  | 'coverage'
  | 'mastery'
  | 'weak_card_rate'
  | 'spaced_recall_coverage'
  | 'risk_cards_passed'
  /** 迁移阶段要求当前到期卡全部处理完成。 */
  | 'due_completion';

/** 一条程序阶段策略门控的确定性评估结果。 */
export interface StagePolicyGateEvaluation {
  /** 门控所属阶段。 */
  stageId: string;
  /** 稳定的门控类型。 */
  gate: StagePolicyGate;
  /** 当前数据是否已经满足门控。 */
  satisfied: boolean;
  /** 当前门控数值，例如覆盖率、掌握分或风险卡数量。 */
  currentValue: number;
  /** 当前门控要求达到的目标值。 */
  targetValue: number;
  /** 面向总览展示的简短解释。 */
  explanation: string;
  /** 支撑当前判断的练习标识。 */
  evidenceAttemptIds: string[];
  /** 当前门控最近一次计算时间。 */
  evaluatedAt: number;
}

/** 一个阶段经过规则计算后的进度。 */
export interface ReviewPlanStageProgress {
  /** 对应的计划阶段标识。 */
  stageId: string;
  /** 已满足的成功规则数量。 */
  satisfiedRuleCount: number;
  /** 阶段全部成功规则数量。 */
  totalRuleCount: number;
  /** 0–100 的确定性阶段进度。 */
  progressPercent: number;
  /** 当前阶段完成、激活或等待状态。 */
  status: 'completed' | 'active' | 'pending';
}

/** 计算计划进度所需的完整输入。 */
export interface ReviewPlanProgressInput {
  /** 当前不可变计划版本。 */
  planVersionId: string;
  /** 当前版本的全部主阶段和补救阶段。 */
  stages: ReviewPlanStage[];
  /** 每条阶段成功规则的最新确定性结果。 */
  ruleEvaluations: StageRuleEvaluation[];
  /** 新阶段策略门控的最新确定性结果。 */
  policyEvaluations?: StagePolicyGateEvaluation[];
  /** Graph 当前激活的短期补救阶段。 */
  activeRemedialStageId?: string;
  /** 本次进度计算时间。 */
  evaluatedAt: number;
}

/** 可直接映射到总览 DisplayModel 的确定性进度快照。 */
export interface ReviewPlanProgressSnapshot {
  /** 当前不可变计划版本。 */
  planVersionId: string;
  /** 当前主阶段或激活补救阶段标识。 */
  currentStageId?: string;
  /** 主阶段已满足的成功规则数量。 */
  satisfiedRuleCount: number;
  /** 主阶段全部成功规则数量，补救阶段不重复计入。 */
  totalRuleCount: number;
  /** 0–100 的确定性总计划进度。 */
  progressPercent: number;
  /** 每个主阶段和补救阶段的确定性进度。 */
  stages: ReviewPlanStageProgress[];
  /** 本次快照计算时间。 */
  evaluatedAt: number;
}
