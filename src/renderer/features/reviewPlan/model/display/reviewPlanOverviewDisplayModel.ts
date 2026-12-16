// 复习总览的报告、阶段、队列和调整展示模型。

import type { ReviewDataSource } from 'shared/review-plan/types';
import type { ReviewPlanGenerationNotice } from '../reviewPlanGenerationDisplay';
import type { ReviewPlanDisplayStatus } from './commonDisplayModels';
import type {
  ReviewQueueItemDisplayModel,
  ReviewTodayActivityDisplayModel,
} from './reviewPlanQueueActivityDisplayModels';
import type {
  ReviewPlanCompletionDeltaDisplayModel,
  ReviewPlanFsrsExplanationDisplayModel,
  ReviewPlanFutureLoadDisplayModel,
  ReviewPlanNextActionDisplayModel,
  ReviewPlanScheduleSummaryDisplayModel,
} from './reviewPlanScheduleActionDisplayModels';
import type { ReviewPlanStageDisplayModel } from './reviewPlanStageDisplayModels';

export type {
  ReviewPlanExamResultNoticeDisplayModel,
  ReviewPlanStageCardDisplayModel,
  ReviewPlanStageCriterionDisplayModel,
  ReviewPlanStageDisplayModel,
} from './reviewPlanStageDisplayModels';
export type {
  ReviewQueueItemDisplayModel,
  ReviewTodayActivityDisplayModel,
  ReviewTodayActivityRecordDisplayModel,
  ReviewTodayActivityResultTone,
} from './reviewPlanQueueActivityDisplayModels';
export type {
  ReviewPlanCompletionDeltaDisplayModel,
  ReviewPlanFsrsExplanationDisplayModel,
  ReviewPlanFsrsStepDisplayModel,
  ReviewPlanFutureLoadBasisDisplayModel,
  ReviewPlanFutureLoadDayDisplayModel,
  ReviewPlanFutureLoadDisplayModel,
  ReviewPlanLockedStageDisplayModel,
  ReviewPlanNextActionDisplayModel,
  ReviewPlanScheduleSummaryDisplayModel,
} from './reviewPlanScheduleActionDisplayModels';

/** 当前计划在领域层的生命周期状态。 */
export type ReviewPlanLifecycleDisplayStatus =
  | 'generating'
  | 'generation_failed'
  | 'generation_cancelled'
  | 'active'
  | 'paused'
  | 'completed'
  | 'archived';

/** 总览头部的当前计划信息。 */
export interface ReviewPlanHeaderDisplayModel {
  /** 当前计划标识。 */
  id: string;
  /** 当前计划标题。 */
  title: string;
  /** 当前计划目标。 */
  goal: string;
  /** 已格式化的计划状态。 */
  statusLabel: string;
  /** 不依赖本地化文案的计划生命周期。 */
  status: ReviewPlanLifecycleDisplayStatus;
  /** 已格式化的复习强度。 */
  intensityLabel: string;
  /** 当前激活阶段名称。 */
  currentStageLabel: string;
  /** 所有主阶段目标已达成，允许用户明确结束计划。 */
  completionAvailable?: boolean;
  /** 视觉确认阶段使用的计划周期；接入业务时由计划版本与暂停记录确定。 */
  scheduleWindow?: ReviewPlanScheduleWindowDisplayModel;
}

/** 计划总览顶部的执行边界。 */
export interface ReviewPlanScheduleWindowDisplayModel {
  /** 已格式化的计划起止日期。 */
  rangeLabel: string;
  /** 计划周期总天数。 */
  durationDays: number;
  /** 距离目标结束日的剩余天数，用于绘制周期位置。 */
  remainingDays: number;
  /** 距离目标结束日的剩余天数说明。 */
  remainingLabel: string;
  /** 用户当前承诺的每日时间预算。 */
  dailyBudgetLabel: string;
  /** 当前计划实际纳入的卡片数量。 */
  cardCountLabel: string;
  /** 当前计划实际纳入的卡片数量，供数量微图使用。 */
  cardCount: number;
}

/** 总览标题区常驻的计划完整度。 */
export type ReviewPlanCompletenessDisplayModel =
  | {
      /** 完整计划仍在生成，尚无可计算产物。 */
      status: 'calculating';
      /** 生成阶段的用户可读说明。 */
      message: string;
    }
  | {
      /** 已经存在可按结构契约计算的计划产物。 */
      status: 'available';
      /** 客户端确定性计算的 0–100 完整度。 */
      percentage: number;
      /** 完整、可执行但有缺失、存在关键缺口。 */
      level: 'complete' | 'usable' | 'blocked';
      /** 面向用户展示的缺失项。 */
      missingLabels: string[];
      /** active bundle 上一次生成或兜底来源的非阻塞提示。 */
      generationNotice?: ReviewPlanGenerationNotice;
    }
  | {
      /** 生成失败且没有足够产物计算完整度。 */
      status: 'unavailable';
      /** 失败状态的用户可读说明。 */
      message: string;
    };

/** 总览顶部可切换的一份复习计划。 */
export interface ReviewPlanOptionDisplayModel {
  /** 计划稳定标识。 */
  id: string;
  /** 计划标题。 */
  title: string;
  /** 用于把可执行计划与归档计划分组展示的生命周期。 */
  status: ReviewPlanLifecycleDisplayStatus;
  /** 已格式化的计划状态。 */
  statusLabel: string;
}

/** 总览中的一个可解释指标。 */
export interface ReviewPlanMetricDisplayModel {
  /** 指标稳定标识。 */
  id: string;
  /** 指标标题。 */
  label: string;
  /** 已格式化的指标值。 */
  value: string;
  /** 用于进度图形的 0–100 标准化数值；分母不存在时省略。 */
  numericValue?: number;
  /** 指标口径说明。 */
  explanation: string;
  /** 指标的真实数据来源。 */
  provenance: ReviewDataSource;
}

/** 近期成长折线中的一次真实 AI 评分。 */
export interface ReviewPlanTrendPointDisplayModel {
  /** 练习记录稳定标识。 */
  id: string;
  /** 横轴使用的短日期或批次标签。 */
  label: string;
  /** 该次练习已经存在的 0–100 AI 分数。 */
  score: number;
}

/** 总览中的近期成长趋势。 */
export interface ReviewPlanTrendDisplayModel {
  /** 趋势标题。 */
  title: string;
  /** 真实评分覆盖情况。 */
  coverageLabel: string;
  /** 趋势计算与缺失处理说明。 */
  explanation: string;
  /** 按时间排序的真实评分点。 */
  points: ReviewPlanTrendPointDisplayModel[];
  /** 趋势数据来源。 */
  provenance: ReviewDataSource;
}

/** FSRS 调度器中的一类记忆状态。 */
export interface ReviewMemoryStateDisplayModel {
  /** 记忆状态稳定标识。 */
  id: 'new' | 'learning' | 'review' | 'relearning';
  /** 本地化状态名。 */
  label: string;
  /** 当前计划中处于该状态的卡片数。 */
  count: number;
  /** 图表与图例共享的固定颜色。 */
  color: string;
}

/** 总览中的记忆状态分布。 */
export interface ReviewMemoryDistributionDisplayModel {
  /** 分布标题。 */
  title: string;
  /** FSRS 状态而非主观掌握度的口径说明。 */
  explanation: string;
  /** 所有记忆状态，零值也保留在图例中。 */
  items: ReviewMemoryStateDisplayModel[];
  /** 分布数据来源。 */
  provenance: ReviewDataSource;
}

/** 总览中一项跨练习诊断。 */
export interface ReviewPlanDiagnosisCardDisplayModel {
  /** 被诊断的原子卡片标识。 */
  cardId: string;
  /** 卡片最近一次练习快照中的问题标题。 */
  title: string;
  /** 支撑诊断的最近自评轨迹。 */
  ratingPathLabel: string;
}

/** 总览中一项跨练习诊断。 */
export interface ReviewPlanDiagnosisDisplayModel {
  /** 诊断标识。 */
  id: string;
  /** 诊断结论。 */
  title: string;
  /** 支撑结论的简短说明。 */
  detail: string;
  /** 诊断结论的数据来源。 */
  provenance: ReviewDataSource;
  /** 用于视觉排序的诊断级别，不改变原始结论。 */
  tone: 'focus' | 'watch' | 'stable';
  /** 同类逐卡诊断聚合后仍可核对和进入详情的卡片。 */
  relatedCards?: ReviewPlanDiagnosisCardDisplayModel[];
  /** AI 洞察的置信度及其证据覆盖解释。 */
  confidenceLabel?: string;
  /** AI 输入和输出完整度，缺失时不伪造百分比。 */
  completenessLabel?: string;
  /** AI 只提出、不直接应用的下一步动作。 */
  suggestedAction?: string;
}

/** 总览中的最近计划调整摘要。 */
export interface ReviewPlanAdjustmentSummaryDisplayModel {
  /** 调整已经应用或等待确认。 */
  status: 'none' | 'applied' | 'approval_required' | 'conflict';
  /** 最近调整的用户可读摘要。 */
  summary?: string;
}

/** 顶层复习总览的完整展示输入。 */
export interface ReviewPlanOverviewDisplayModel {
  /** 总览当前状态。 */
  status: Exclude<ReviewPlanDisplayStatus, 'empty'>;
  /** 当前选中的计划头部信息。 */
  plan: ReviewPlanHeaderDisplayModel;
  /** 当前计划 AI 结构的客户端完整度。 */
  completeness: ReviewPlanCompletenessDisplayModel;
  /** 用户可以切换查看的复习计划。 */
  availablePlans: ReviewPlanOptionDisplayModel[];
  /** 最近完成一张卡后产生的真实变化。 */
  completionDelta?: ReviewPlanCompletionDeltaDisplayModel;
  /** 当前唯一主行动。 */
  nextAction: ReviewPlanNextActionDisplayModel;
  /** 今日排期构成和时间预算。 */
  scheduleSummary: ReviewPlanScheduleSummaryDisplayModel;
  /** 视觉确认阶段的未来七天负载；业务接入后由调度快照生成。 */
  futureLoad?: ReviewPlanFutureLoadDisplayModel;
  /** 面向用户解释正式排期如何运转。 */
  fsrsExplanation?: ReviewPlanFsrsExplanationDisplayModel;
  /** 计划表现的可解释指标。 */
  metrics: ReviewPlanMetricDisplayModel[];
  /** 基于真实 AI 评分记录绘制的近期成长。 */
  recentGrowth: ReviewPlanTrendDisplayModel;
  /** FSRS 调度状态的确定性分布。 */
  memoryDistribution: ReviewMemoryDistributionDisplayModel;
  /** 当前版本的有序训练阶段。 */
  stages: ReviewPlanStageDisplayModel[];
  /** 基于真实练习产生的问题诊断。 */
  diagnoses: ReviewPlanDiagnosisDisplayModel[];
  /** 计划级 AI 洞察的独立生命周期。 */
  aiDiagnosisStatus?:
    | 'not_requested'
    | 'pending'
    | 'ready'
    | 'partial'
    | 'failed';
  /** 今天实际可执行的卡片队列。 */
  queue: ReviewQueueItemDisplayModel[];
  /** 今日行动区域的确定性状态。 */
  queueState:
    | 'ready'
    | 'waiting'
    | 'empty'
    | 'overdue'
    | 'paused'
    | 'completed';
  /** 今日行动为空或受限时的解释。 */
  queueMessage?: string;
  /** 今日练习历史的紧凑矩阵；缺失时不伪造历史记录。 */
  todayActivity?: ReviewTodayActivityDisplayModel;
  /** 最近自动调整或待确认调整。 */
  adjustment: ReviewPlanAdjustmentSummaryDisplayModel;
  /** 部分缺失、空队列或失败时的用户可读信息。 */
  statusMessage?: string;
}
