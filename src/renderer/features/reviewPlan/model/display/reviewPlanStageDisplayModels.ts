// 复习计划阶段、条件和失败回退的展示模型。

/** 总览中的一个计划阶段条件。 */
export interface ReviewPlanStageCriterionDisplayModel {
  /** 条件稳定标识。 */
  id: string;
  /** 条件名称。 */
  label: string;
  /** 当前真实进度，不从目标文案反向解析。 */
  currentLabel: string;
  /** 计划要求达到的目标。 */
  targetLabel: string;
  /** 可选的展示进度百分比，不承担条件计算。 */
  progressPercent?: number;
  /** 当前条件是否已经满足。 */
  status: 'satisfied' | 'pending' | 'unavailable';
  /** 是否计入阶段通关条件进度；说明性条件可不计入。 */
  countsTowardProgress?: boolean;
  /** 条件为何影响阶段推进。 */
  explanation: string;
  /** 条件属于练习暴露、能力掌握或持续巩固。 */
  kind: 'exposure' | 'mastery' | 'maintenance';
  /** 条件由 AI 规划还是由客户端安全策略补齐。 */
  sourceLabel?: string;
}

/** 阶段内一张卡片的归属说明。 */
export interface ReviewPlanStageCardDisplayModel {
  /** 真实卡片标识。 */
  cardId: string;
  /** 卡片问题标题。 */
  title: string;
  /** 计划内优先级。 */
  priority: 'high' | 'medium' | 'low';
  /** 已本地化的优先级文案。 */
  priorityLabel: string;
  /** AI 规划该卡进入此阶段的理由。 */
  reason: string;
  /** 卡片在该阶段的当前可执行状态。 */
  state: 'completed' | 'active' | 'locked';
}

/** 考试失败回退后仍需保留在当前阶段的最近考试结果摘要。 */
export interface ReviewPlanExamResultNoticeDisplayModel {
  /** 最近一次考试的结算状态。 */
  status: 'failed' | 'passed';
  /** 摘要标题。 */
  title: string;
  /** 通过率、重点卡和待补强数量的完整说明。 */
  detail: string;
  /** 可展开核对的未通过卡片。 */
  failedCards: Array<{ cardId: string; title: string }>;
}

/** 总览中的一个计划阶段。 */
export interface ReviewPlanStageDisplayModel {
  /** 阶段标识。 */
  id: string;
  /** 阶段顺序。 */
  order: number;
  /** 阶段标题。 */
  title: string;
  /** 阶段目标。 */
  objective: string;
  /** 阶段完成状态。 */
  status: 'pending' | 'active' | 'completed';
  /** 本阶段在计划周期内的建议日期窗口。 */
  plannedWindowLabel?: string;
  /** 当前时间相对建议窗口的位置；不参与阶段解锁。 */
  timingStatusLabel?: string;
  /** 当前阶段按剩余计划日计算的建议负载。 */
  recommendationSummary?: string;
  /** 已格式化的阶段进度。 */
  progressLabel: string;
  /** 由阶段成功规则确定性计算的 0–100 进度。 */
  progressPercent: number;
  /** 当前阶段全部可计算条件的真实进度说明。 */
  criteriaLabels: string[];
  /** 当前阶段包含的真实卡片标题。 */
  cardTitles: string[];
  /** 晋级条件实际评估的卡片范围，避免与阶段卡片归属混淆。 */
  evaluationScopeLabel?: string;
  /** 阶段重点能力标签；缺失时保留旧版摘要布局。 */
  focusLabels?: string[];
  /** 本阶段何时进入。 */
  entryConditionLabel?: string;
  /** 本阶段全部条件的合取规则。 */
  completionPolicyLabel?: string;
  /** 可逐项核对当前值与目标值的阶段条件。 */
  criteria?: ReviewPlanStageCriterionDisplayModel[];
  /** 带优先级与归属原因的阶段卡片。 */
  cards?: ReviewPlanStageCardDisplayModel[];
  /** 阶段详情是否完整可用。 */
  detailStatus?: 'ready' | 'partial' | 'unavailable';
  /** 阶段详情缺失时的原位解释。 */
  detailMessage?: string;
  /** 考试失败回退时显示的最近考试结果。 */
  lastExamResultNotice?: ReviewPlanExamResultNoticeDisplayModel;
}
