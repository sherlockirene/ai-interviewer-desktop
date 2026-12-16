// 训练路径考试结果共享契约，供领域、主进程存储和 Renderer 复用。

/** 单张模拟考试卡片的客观结果。 */
export interface ReviewPlanExamCardResult {
  /** 参与本次考试的卡片。 */
  cardId: string;
  /** 该卡是否通过。 */
  passed: boolean;
}

/** 一次统一结算后的模拟考试结果。 */
export interface ReviewPlanExamResult {
  /** 本次考试唯一标识。 */
  id: string;
  /** 结算时锁定的计划版本；旧历史记录可能缺失此字段。 */
  planVersionId?: string;
  /** 本次实际作答的卡片。 */
  attemptedCardIds: readonly string[];
  /** 本次通过的卡片。 */
  passedCardIds: readonly string[];
  /** 本次未通过的卡片。 */
  failedCardIds: readonly string[];
  /** 本次结算得到的通过率。 */
  passRate: number;
  /** 本次考试采用的最低通过率。 */
  minimumPassRate: number;
  /**
   * 本次考试是否通过。
   * 新记录只能由 settleReviewPlanExam 结算生成；旧数据读取时仅保留其历史结论。
   */
  passed: boolean;
  /** 本次结算时间。 */
  completedAt: number;
}

/** 结算模拟考试所需的最小事实。 */
export interface SettleReviewPlanExamInput {
  /** 本次考试唯一标识。 */
  examId: string;
  /** 本次考试结算时间。 */
  completedAt: number;
  /** 本次实际参加考试的卡片集合。 */
  examCardIds: readonly string[];
  /** 整个计划的卡片集合；再次考试时用于计算累计通过率。 */
  planCardIds?: readonly string[];
  /** 此前考试已经通过且本次无需重复作答的卡片。 */
  retainedPassedCardIds?: readonly string[];
  /** 本计划的高优先级卡片集合。 */
  highPriorityCardIds: readonly string[];
  /** 每张考试卡片的客观结果。 */
  results: readonly ReviewPlanExamCardResult[];
  /** 最低通过率，默认采用计划标准。 */
  minimumPassRate?: number;
}
