// 计划级 AI 调整提案与客户端校验后补丁契约。
import type { ReviewPriority } from './commonTypes';
import type { ReviewPlanIntensity } from './planTypes';

/** 计划调整只允许引用输入中的卡片或阶段短编号。 */
export type ReviewPlanAdjustmentReference = `C${number}` | `S${number}`;

/** 判断一个短编号是否可作为计划调整目标。 */
export const isReviewPlanAdjustmentReference = (
  /** 待判断的短编号。 */
  value: unknown
): value is ReviewPlanAdjustmentReference =>
  typeof value === 'string' && /^[CS][1-9]\d*$/.test(value);

/** AI 允许提出的声明式调整动作；不包含删除历史事实。 */
export const REVIEW_PLAN_ADJUSTMENT_ACTION_KINDS = [
  'set_card_priority',
  'move_card',
  'create_remedial_stage',
  'add_new_card_intent',
  'change_plan_contract',
  'replace_main_stages',
] as const;

/** 计划调整动作类型。 */
export type ReviewPlanAdjustmentActionKind =
  (typeof REVIEW_PLAN_ADJUSTMENT_ACTION_KINDS)[number];

/** 判断未知值是否属于调整动作白名单。 */
export const isReviewPlanAdjustmentActionKind = (
  /** 待验证的动作类型。 */ value: unknown
): value is ReviewPlanAdjustmentActionKind =>
  REVIEW_PLAN_ADJUSTMENT_ACTION_KINDS.includes(
    value as ReviewPlanAdjustmentActionKind
  );

/** AI 使用短编号提出的单个候选调整动作。 */
export type ReviewPlanAdjustmentActionProposal =
  | {
      /** 调整已有卡片优先级。 */ kind: 'set_card_priority';
      /** 输入中的卡片短编号。 */ cardRef: ReviewPlanAdjustmentReference;
      /** 新优先级。 */ priority: ReviewPriority;
      /** 当前调整的可选具体理由。 */ reason?: string;
    }
  | {
      /** 在已有阶段间移动卡片。 */ kind: 'move_card';
      /** 输入中的卡片短编号。 */ cardRef: ReviewPlanAdjustmentReference;
      /** 目标阶段短编号。 */ targetStageRef: ReviewPlanAdjustmentReference;
      /** 当前调整的可选具体理由。 */ reason?: string;
    }
  | {
      /** 创建最多三天、最多三卡的短期补救阶段。 */
      kind: 'create_remedial_stage';
      /** 补救阶段标题。 */ title: string;
      /** 补救阶段目标。 */ objective: string;
      /** 补救阶段持续天数。 */ durationDays: number;
      /** 参与补救的已有卡片短编号。 */
      cardRefs: ReviewPlanAdjustmentReference[];
      /** 补救结束后返回的主阶段短编号。 */
      returnToStageRef: ReviewPlanAdjustmentReference;
    }
  | {
      /** 在已有卡不足时增加受约束的新卡意图。 */
      kind: 'add_new_card_intent';
      /** 新卡归属阶段短编号。 */ stageRef: ReviewPlanAdjustmentReference;
      /** 新卡主题。 */ topic: string;
      /** 新卡应验证的目标。 */ questionGoal: string;
      /** 回答应包含的证据点。 */ expectedEvidence: string[];
      /** 新卡难度。 */ difficulty: 'basic' | 'medium' | 'advanced';
    }
  | {
      /** 修改计划目标、周期、投入或强度。 */
      kind: 'change_plan_contract';
      /** 新计划目标。 */ goal?: string;
      /** 新计划周期天数。 */ durationDays?: number;
      /** 新每日投入分钟数。 */ dailyMinutes?: number;
      /** 新复习强度。 */ intensity?: ReviewPlanIntensity;
    }
  | {
      /** 重构主训练阶段。 */ kind: 'replace_main_stages';
      /** 新主阶段的语义结构。 */
      stages: Array<{
        /** 阶段标题。 */ title: string;
        /** 阶段目标。 */ objective: string;
        /** 需要承接的旧阶段短编号；允许为空表示纯新增阶段。 */
        sourceStageRefs: ReviewPlanAdjustmentReference[];
      }>;
    };

/** AI 返回但尚未写入业务数据的候选调整。 */
export interface ReviewPlanAdjustmentProposal {
  /** 用户可快速理解的调整摘要。 */ summary: string;
  /** 当前调整基于哪些诊断证据。 */ rationale: string;
  /** 白名单内的声明式候选动作。 */ actions: ReviewPlanAdjustmentActionProposal[];
}

/** 客户端把短编号解析为真实 ID 后的单个动作。 */
export type ValidatedReviewPlanAdjustmentAction =
  | {
      /** 调整已有卡片优先级。 */ kind: 'set_card_priority';
      /** 真实卡片标识。 */ cardId: string;
      /** 新优先级。 */ priority: ReviewPriority;
      /** 确定性补齐后的理由。 */ reason: string;
    }
  | {
      /** 在已有阶段间移动卡片。 */ kind: 'move_card';
      /** 真实卡片标识。 */ cardId: string;
      /** 真实目标阶段标识。 */ targetStageId: string;
      /** 确定性补齐后的理由。 */ reason: string;
    }
  | {
      /** 合规短期补救阶段。 */ kind: 'create_remedial_stage';
      /** 补救阶段标题。 */ title: string;
      /** 补救阶段目标。 */ objective: string;
      /** 最多三天的持续时间。 */ durationDays: number;
      /** 最多三张真实卡片标识。 */ cardIds: string[];
      /** 返回的真实主阶段标识。 */ returnToStageId: string;
    }
  | {
      /** 受约束的新卡意图。 */ kind: 'add_new_card_intent';
      /** 真实目标阶段标识。 */ stageId: string;
      /** 新卡主题。 */ topic: string;
      /** 新卡验证目标。 */ questionGoal: string;
      /** 预期回答证据。 */ expectedEvidence: string[];
      /** 新卡难度。 */ difficulty: 'basic' | 'medium' | 'advanced';
    }
  | Extract<
      ReviewPlanAdjustmentActionProposal,
      { kind: 'change_plan_contract' }
    >
  | {
      /** 已把旧阶段短引用解析为真实 ID 的阶段重构动作。 */
      kind: 'replace_main_stages';
      /** 带旧阶段承接关系的新主阶段。 */
      stages: Array<{
        /** 新阶段标题。 */
        title: string;
        /** 新阶段目标。 */
        objective: string;
        /** 被该阶段承接的旧阶段真实标识。 */
        sourceStageIds: string[];
      }>;
    };

/** 已通过引用和安全边界校验的候选业务补丁。 */
export interface ValidatedReviewPlanAdjustmentPatch {
  /** 用户可快速理解的调整摘要。 */ summary: string;
  /** 当前调整基于哪些诊断证据。 */ rationale: string;
  /** 只能由版本服务应用的已解析动作。 */
  actions: ValidatedReviewPlanAdjustmentAction[];
}

/** 调整任务经过公共解析后的状态。 */
export interface ReviewPlanAdjustmentResult {
  /** 完整、部分可用或失败。 */ status: 'ready' | 'partial' | 'failed';
  /** 完整或部分可用时保留的候选提案。 */
  proposal?: ReviewPlanAdjustmentProposal;
  /** 失败时用于通知和重试的稳定错误码。 */ errorCode?: string;
}

/** 第二次 AI 请求消费的最小计划调整上下文。 */
export interface ReviewPlanAdjustmentTaskInput {
  /** 当前不可变计划的稳定约束。 */
  plan: {
    /** 当前版本标识，仅用于冲突核对。 */ baseVersionId: string;
    /** 当前计划目标。 */ goal: string;
    /** 当前周期天数。 */ durationDays: number;
    /** 当前每日投入分钟数。 */ dailyMinutes: number;
    /** 当前复习强度。 */ intensity: ReviewPlanIntensity;
  };
  /** 当前阶段的短引用与语义。 */
  stages: Array<{
    /** 阶段短编号。 */ stageRef: ReviewPlanAdjustmentReference;
    /** 阶段标题。 */ title: string;
    /** 阶段目标。 */ objective: string;
    /** 主阶段或补救阶段。 */ kind: 'main' | 'remedial';
  }>;
  /** 当前卡片关系，不包含回答、音频和完整参考答案。 */
  cards: Array<{
    /** 卡片短编号。 */ cardRef: ReviewPlanAdjustmentReference;
    /** 所属阶段短编号。 */ stageRef: ReviewPlanAdjustmentReference;
    /** 当前优先级。 */ priority: ReviewPriority;
  }>;
  /** 已持久化且完整可用的计划级 AI 诊断。 */
  diagnosis: {
    /** 诊断总括。 */ summary: string;
    /** 有证据的洞察。 */ insights: Array<{
      /** 洞察标题。 */ title: string;
      /** 洞察说明。 */ detail: string;
      /** 真实短证据引用。 */ evidenceRefs: ReviewPlanAdjustmentReference[];
    }>;
    /** 可转化为候选补丁的行动意图。 */
    actionIntents: Array<{
      /** 行动意图类型。 */ kind: string;
      /** 行动摘要。 */ summary: string;
      /** 行动依据。 */ rationale: string;
      /** 目标短引用。 */ targetRefs: ReviewPlanAdjustmentReference[];
    }>;
  };
}
