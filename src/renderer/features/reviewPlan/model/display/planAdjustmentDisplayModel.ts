// 自动调整与重大变更确认的展示模型。

/** 计划版本之间的一项用户可读差异。 */
export interface PlanChangeDisplayModel {
  /** 差异项稳定标识。 */
  id: string;
  /** 发生变化的计划字段。 */
  label: string;
  /** 调整前的用户可读值。 */
  before: string;
  /** 调整后的用户可读值。 */
  after: string;
}

/** 计划调整中 AI、聚合、规则和用户决策的可解释来源。 */
export interface PlanAdjustmentProvenanceDisplayModel {
  /** 触发调整的练习聚合或记忆调度证据。 */
  evidenceLabel: string;
  /** 候选调整方案的 AI 建议来源。 */
  proposalLabel: string;
  /** 确定调整等级和应用边界的确定性规则。 */
  validationLabel: string;
  /** 当前补丁由系统自动应用或等待用户决定。 */
  decisionLabel: string;
}

/** 自动计划调整或人工确认的完整展示输入。 */
export interface PlanAdjustmentDisplayModel {
  /** 当前调整所属的复习计划标识。 */
  planId: string;
  /** 返回计划总览时展示的计划名称。 */
  planTitle: string;
  /** 当前补丁所处的 UI 状态。 */
  status:
    | 'applied'
    | 'approval_required'
    | 'rejected'
    | 'conflict'
    | 'request_timeout'
    | 'recovering'
    | 'checkpoint_error'
    | 'error';
  /** 当前补丁标识。 */
  patchId: string;
  /** 调整标题。 */
  title: string;
  /** 调整原因和预期收益。 */
  summary: string;
  /** 程序确定性判断的调整等级。 */
  changeLevel: 'minor' | 'major';
  /** 当前补丁包含的可读差异。 */
  changes: PlanChangeDisplayModel[];
  /** 生成当前补丁所依据的计划版本。 */
  baseVersionLabel: string;
  /** 补丁应用后的新版本，或等待确认的候选版本。 */
  targetVersionLabel: string;
  /** 产生和应用本次调整的分类来源。 */
  provenance: PlanAdjustmentProvenanceDisplayModel;
  /** 本次调整生成或应用的用户可读时间。 */
  createdAtLabel: string;
  /** 冲突、失败或拒绝后的恢复说明。 */
  statusMessage?: string;
}
