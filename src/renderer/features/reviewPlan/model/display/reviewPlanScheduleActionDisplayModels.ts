// 复习计划未来负载、FSRS 说明与行动展示模型。
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';

/** 未来一天的预计复习负载。 */
export interface ReviewPlanFutureLoadDayDisplayModel {
  /** 日期稳定标识。 */
  id: string;
  /** 图表横轴使用的短日期。 */
  label: string;
  /** 当日预计需要完成的正式卡片数。 */
  scheduledCount: number;
  /** 当日预计引入的新卡数量。 */
  newCount: number;
  /** 当日预计投入分钟数。 */
  estimatedMinutes: number;
  /** 当日确定任务是否超过计划时间预算。 */
  isOverBudget?: boolean;
  /** 超载时面向用户的明确说明。 */
  overBudgetLabel?: string;
  /** 当日预计出现的重点卡片标题。 */
  cardTitles: string[];
  /** 已有 FSRS 到期时间支持的确定任务数。 */
  confirmedDueCount?: number;
  /** 依据阶段、优先级与预算推演的预计新卡数。 */
  predictedIntroductionCount?: number;
}

/** 未来负荷预测使用的一项透明依据。 */
export interface ReviewPlanFutureLoadBasisDisplayModel {
  /** 依据稳定标识。 */
  id: string;
  /** 依据名称。 */
  label: string;
  /** 当前值。 */
  value: string;
  /** 该值如何影响未来负荷。 */
  explanation: string;
}

/** 尚未进入未来日期预测的锁定阶段。 */
export interface ReviewPlanLockedStageDisplayModel {
  /** 锁定阶段名称。 */
  stageLabel: string;
  /** 锁定阶段包含的卡片数。 */
  cardCountLabel: string;
  /** 不为锁定卡片编造日期的原因。 */
  explanation: string;
}

/** 总览中的未来七天负载预测。 */
export interface ReviewPlanFutureLoadDisplayModel {
  /** 未来负荷快照的可用状态。 */
  status?: 'ready' | 'calculating' | 'unavailable';
  /** 计算中或不可用时的原位解释。 */
  statusMessage?: string;
  /** 未来负载图表标题。 */
  title: string;
  /** 当前预测的口径和可变性说明。 */
  explanation: string;
  /** 下一次正式到期任务的用户可读说明。 */
  nextReviewLabel: string;
  /** 会触发负载重算的事件说明。 */
  refreshExplanation: string;
  /** 按日期排列的七天负载。 */
  days: ReviewPlanFutureLoadDayDisplayModel[];
  /** 用户可核对的预测输入。 */
  forecastBasis?: ReviewPlanFutureLoadBasisDisplayModel[];
  /** 不参与当前七天日期预测的后续阶段。 */
  lockedStage?: ReviewPlanLockedStageDisplayModel;
}

/** FSRS 运行说明中的一个步骤。 */
export interface ReviewPlanFsrsStepDisplayModel {
  /** 步骤稳定标识。 */
  id: string;
  /** 步骤标题。 */
  title: string;
  /** 该步骤读取或改变什么的简短说明。 */
  detail: string;
}

/** 面向用户的 FSRS 排期机制说明。 */
export interface ReviewPlanFsrsExplanationDisplayModel {
  /** 机制说明标题。 */
  title: string;
  /** 一句话解释 FSRS 解决的问题。 */
  summary: string;
  /** 从卡片状态到下次到期时间的有序步骤。 */
  steps: ReviewPlanFsrsStepDisplayModel[];
  /** AI 评分与额外强化等重要边界说明。 */
  boundaryNotes: string[];
}

/** 最近一次完成练习后可持久恢复的变化摘要。 */
export interface ReviewPlanCompletionDeltaDisplayModel {
  /** 刚完成的卡片标题。 */
  cardTitle: string;
  /** 用于呈现四级自评刻度的真实自评枚举。 */
  selfRating?: 'again' | 'hard' | 'good' | 'easy';
  /** 用户本次自评。 */
  selfRatingLabel: string;
  /** 可选的真实 AI 分数。 */
  aiScoreLabel?: string;
  /** 供图表直接使用的真实 AI 分数，避免从展示文案反向解析。 */
  aiScore?: number;
  /** 卡片加入计划时冻结的基线分数。 */
  baselineScore?: number;
  /** AI 分数相对入池基线的变化。 */
  scoreDelta?: number;
  /** 最近一次 AI 评分档案中的五维真实分数。 */
  scoreDimensions?: Array<{
    id: ReviewDimensionId;
    score: number;
  }>;
  /** 阶段真实条件及其最近一次计算结果。 */
  stageCriteria?: Array<{ label: string; satisfied: boolean }>;
  /** 正式排期、额外强化、巩固练习或模拟考试，用于解释是否改变 FSRS。 */
  practiceMode: 'scheduled' | 'reinforcement' | 'consolidation' | 'exam';
  /** 最近一次完成时间的本地化说明。 */
  completedAtLabel: string;
  /** 最近一次完成的精确 Unix 时间戳（毫秒），供时间轴按真实时间定位。 */
  completedAtTimestamp: number;
  /** FSRS 记忆状态前后变化或当前结果。 */
  memoryTransitionLabel: string;
  /** 仅在正式 FSRS 复习时提供真实迁移前状态。 */
  memoryStateBeforeLabel?: string;
  /** 仅在正式 FSRS 复习时提供真实迁移后状态。 */
  memoryStateAfterLabel?: string;
  /** 本次状态迁移前的 FSRS 稳定度，单位天。 */
  memoryStabilityBeforeDays?: number;
  /** 本次状态迁移后的 FSRS 稳定度，单位天。 */
  memoryStabilityAfterDays?: number;
  /** 本次状态迁移前的 FSRS 难度值。 */
  memoryDifficultyBefore?: number;
  /** 本次状态迁移后的 FSRS 难度值。 */
  memoryDifficultyAfter?: number;
  /** 调度器计算的下次复习时间。 */
  nextReviewLabel: string;
  /** 下次正式复习的精确 Unix 时间戳（毫秒）；非 FSRS 练习没有该值。 */
  nextReviewAtTimestamp?: number;
  /** 本次 FSRS 计算的正式复习间隔，单位天。 */
  nextReviewIntervalDays?: number;
  /** 本次练习对阶段条件产生的影响。 */
  stageImpactLabel: string;
  /** 最近一次复习所属的训练阶段名称。 */
  stageLabel?: string;
  /** 当前阶段成功条件的 0–100 确定性进度。 */
  stageProgressPercent?: number;
  /** 当前阶段实际满足的成功规则数量。 */
  stageSatisfiedRuleCount?: number;
  /** 当前阶段成功规则总数。 */
  stageTotalRuleCount?: number;
  /** 是否刚从本次练习返回，用于短期强调保存成功。 */
  isFresh?: boolean;
}

/** 总览唯一主行动的确定性展示模型。 */
export interface ReviewPlanNextActionDisplayModel {
  /** 当前可以继续、需要等待、今日完成或计划暂停。 */
  state: 'ready' | 'waiting' | 'completed' | 'paused' | 'archived';
  /** 下一步行动标题。 */
  title: string;
  /** 当前状态和行动原因。 */
  detail: string;
  /** 存在可执行操作时的按钮文案。 */
  actionLabel?: string;
  /** 当前训练路径动作；考试不是 DailyQueueItem。 */
  action?: 'practice' | 'exam' | 'completed' | 'consolidation';
  /** 当前可立即练习的剩余卡片数。 */
  remainingCount: number;
  /** 等待态的精确下一次可练时间。 */
  availableAt?: number;
}

/** 今日排期构成及时间预算说明。 */
export interface ReviewPlanScheduleSummaryDisplayModel {
  /** 计划建议的每日投入分钟数。 */
  budgetMinutes: number;
  /** 今日全部排期预计分钟数。 */
  plannedMinutes: number;
  /** 当前可立即练习的卡片数。 */
  readyCount: number;
  /** 今天稍后才到期的卡片数。 */
  laterCount: number;
  /** 用剩余时间提前接触的后续阶段卡片数。 */
  earlyExposureCount: number;
  /** 今日已经完成的去重卡片数。 */
  completedCount: number;
  /** 面向用户解释今日排期形成原因。 */
  explanation: string;
}
