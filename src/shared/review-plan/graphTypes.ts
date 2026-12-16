// 复习计划 LangGraph 游标和操作契约。

/** 复习计划 Graph checkpoint 允许保存的轻量状态。 */
export interface ReviewPlanGraphState {
  /** 当前 Graph thread 对应的长期计划。 */
  planId: string;
  /** Graph 开始执行时读取的计划版本。 */
  baseVersionId?: string;
  /** 当前执行的计划业务操作。 */
  operation: 'initialize' | 'merge_direction' | 'evaluate' | 'adjust';
  /** evaluate 操作当前持久化的确定性评估标识。 */
  evaluationId?: string;
  /** evaluate 操作当前关联的 AI 诊断产物标识。 */
  aiArtifactId?: string;
  /** 当前操作输入的稳定指纹，用于重放去重。 */
  inputFingerprint?: string;
  /** 已持久化的方向提案标识。 */
  directionProposalId?: string;
  /** 已持久化的 AI 结构化产物标识。 */
  proposalArtifactId?: string;
  /** 修复请求引用的上一版候选计划产物。 */
  previousProposalArtifactId?: string;
  /** 等待用户确认的计划补丁标识。 */
  pendingPatchId?: string;
  /** 当前操作已经失败的次数。 */
  retryCount: number;
  /** 当前 AI 产物的确定性校验状态。 */
  validationStatus?: 'pending' | 'valid' | 'blocked';
  /** 初次新计划是否已经应用过一次系统兜底。 */
  fallbackApplied?: boolean;
  /** 上次校验发现、下一次修复请求必须补齐的中文缺失项。 */
  repairMissingLabels?: string[];
  /** 本次 Graph 失败时保留的稳定错误码，供重启后的恢复 UI 使用。 */
  errorCode?: string;
  /** 用于恢复暂停线程的 Graph 结构版本。 */
  graphSchemaVersion: number;
}
