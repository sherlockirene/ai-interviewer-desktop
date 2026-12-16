// 完整复习计划后台生成任务的持久化业务契约。

import type { ReviewPlanCreationDirection } from './creationDraftTypes';

/** 生成成功结果的来源。 */
export type ReviewPlanGenerationResultMode = 'ai_generated' | 'system_fallback';

/** 生成结果需要向用户展示的稳定警告码。 */
export type ReviewPlanGenerationWarningCode =
  'review_plan_ai_generation_fallback';

/** 生成任务引用的一张真实原子卡片。 */
export interface ReviewPlanGenerationCardInput {
  /** 真实原子卡片标识。 */ cardId: string;
  /** 进入计划请求的题目短标题。 */ questionTitle: string;
  /** 单卡复盘已经确定的训练重点。 */ reviewFocus: string;
  /** 本方向内的训练优先级。 */ priority: 'high' | 'medium' | 'low';
  /** 用户确认纳入计划时冻结的单卡总分；旧任务或无有效评分时为空。 */
  baselineScore?: number;
}

/** 可跨页面和进程恢复的完整计划生成任务。 */
export interface ReviewPlanGenerationJob {
  /** 生成任务唯一标识。 */ id: string;
  /** 用户确认动作的稳定幂等标识。 */ requestId: string;
  /** 新计划或待合并计划的标识。 */ planId: string;
  /** 用户确认的 AI 方向提案标识；手动创建没有该字段。 */
  directionProposalId?: string;
  /** 用户确认时冻结的方向语义；旧任务可在首次恢复时补齐。 */
  direction?: ReviewPlanCreationDirection;
  /** 方向来源整轮复盘或卡池输入的稳定指纹。 */
  directionInputFingerprint?: string;
  /** 计划创建去向。 */
  destination:
    | { /** 创建新计划。 */ kind: 'new_plan' }
    | {
        /** 合并已有计划。 */ kind: 'existing_plan' /** 目标计划标识。 */;
        planId: string;
      };
  /** 用户确认纳入计划的真实卡片。 */ cards: ReviewPlanGenerationCardInput[];
  /** 用户显式调整的目标与投入约束。 */
  userOverrides?: {
    /** 用户自定义目标。 */ goal?: string;
    /** 用户自定义持续天数。 */ durationDays?: number;
    /** 用户自定义每日分钟数。 */ dailyMinutes?: number;
    /** 用户选择的复习强度。 */ intensity?: 'light' | 'standard' | 'intensive';
  };
  /** 仅非空时进入 AI 的面试上下文。 */
  optionalContext?: {
    /** 简历结构化摘要。 */ resumeSummary?: string;
    /** 岗位结构化摘要。 */ jobSummary?: string;
  };
  /** 当前可恢复业务阶段。 */
  status:
    | 'queued'
    | 'generating'
    | 'validating'
    | 'repairing'
    | 'succeeded'
    | 'failed'
    /** 用户主动终止；保留冻结输入以便稍后重试。 */
    | 'cancelled';
  /** 已发起的修复轮次。 */ attempt: number;
  /** 最近一次确定性校验发现的缺失项。 */ missingLabels: string[];
  /** 最近一次产物完整度。 */ completenessPercentage?: number;
  /** 最近一次候选计划产物；失败态也保留，用于展示与定向修复。 */
  proposalArtifactId?: string;
  /** 成功结果的来源；旧任务缺失时保持兼容。 */
  resultMode?: ReviewPlanGenerationResultMode;
  /** 成功结果的稳定用户提示码。 */
  warningCode?: ReviewPlanGenerationWarningCode;
  /** 稳定错误码，不保存底层异常正文。 */ errorCode?: string;
  /** 任务创建时间。 */ createdAt: number;
  /** 最近状态更新时间。 */ updatedAt: number;
}

/** 所有仍需要轮询或阻止重复生成的非终态阶段。 */
const ACTIVE_GENERATION_STATUSES: readonly ReviewPlanGenerationJob['status'][] =
  ['queued', 'generating', 'validating', 'repairing'];
/** 已完成、失败或取消后不再需要轮询的终态阶段。 */
const TERMINAL_GENERATION_STATUSES: readonly ReviewPlanGenerationJob['status'][] =
  ['succeeded', 'failed', 'cancelled'];

/** 判断持久化生成任务是否仍处于执行中。 */
export const isReviewPlanGenerationActiveStatus = (
  /** 当前持久化任务的业务阶段。 */ status: ReviewPlanGenerationJob['status']
): boolean => ACTIVE_GENERATION_STATUSES.includes(status);

/** 判断持久化生成任务是否已进入成功、失败或取消终态。 */
export const isReviewPlanGenerationTerminalStatus = (
  /** 当前持久化任务的业务阶段。 */ status: ReviewPlanGenerationJob['status']
): boolean => TERMINAL_GENERATION_STATUSES.includes(status);
