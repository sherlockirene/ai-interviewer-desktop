// 复习计划跨主进程、Preload 与 Renderer 使用的持久化操作契约。
import type { ReviewPlanGraphState } from './graphTypes';
import type {
  NewCardIntent,
  ReviewPlan,
  ReviewPlanCard,
  ReviewPlanStage,
  ReviewPlanVersion,
  PendingReviewPlanPatch,
} from './planTypes';
import type { ValidatedReviewPlanAdjustmentPatch } from './adjustmentTypes';

/** 一个计划版本及其从属结构的完整只读快照。 */
export interface ReviewPlanVersionBundle {
  /** 长期计划身份与当前状态。 */
  plan: ReviewPlan;
  /** 当前查询的不可变计划版本。 */
  version: ReviewPlanVersion;
  /** 当前版本的有序训练阶段。 */
  stages: ReviewPlanStage[];
  /** 当前版本对原子卡片的引用。 */
  cards: ReviewPlanCard[];
  /** 当前版本尚未独立生成的卡片意图。 */
  newCardIntents: NewCardIntent[];
}

/** 原子提交一个不可变计划版本所需的数据。 */
export interface CommitReviewPlanVersionInput {
  /** 要更新的长期计划。 */
  planId: string;
  /** 提交时预期仍生效的基础版本；首版必须省略。 */
  expectedBaseVersionId?: string;
  /** 要写入的不可变版本。 */
  version: ReviewPlanVersion;
  /** 新版本从属的完整阶段集合。 */
  stages: ReviewPlanStage[];
  /** 新版本对已有或生成卡片的引用。 */
  cards: ReviewPlanCard[];
  /** 新版本产生的新卡意图。 */
  newCardIntents: NewCardIntent[];
  /** 提交后计划进入的可用状态。 */
  nextPlanStatus: 'active' | 'paused';
  /** 计划更新时间。 */
  committedAt: number;
}

/** 复用公共解析模块后持久化的 AI 结构化产物。 */
export interface ReviewPlanArtifact {
  /** 产物唯一标识。 */
  id: string;
  /** 产物属于方向、完整计划、复盘或调整。 */
  kind:
    | 'direction'
    | 'plan_proposal'
    | 'attempt_review'
    | 'plan_diagnosis'
    | 'plan_adjustment';
  /** 已解析且通过基础类型恢复的结构化内容。 */
  payload: unknown;
  /** 生成产物时输入的稳定指纹。 */
  inputFingerprint: string;
  /** 产物创建时间。 */
  createdAt: number;
}

/** 等待应用或已经解决的调整补丁持久化记录。 */
export interface ReviewPlanPendingPatchRecord {
  /** 补丁生命周期与来源元数据。 */
  patch: PendingReviewPlanPatch;
  /** 已把短引用解析为真实 ID 的安全补丁。 */
  validatedPatch: ValidatedReviewPlanAdjustmentPatch;
}

/** Graph checkpoint 只保存轻量游标和业务标识。 */
export interface ReviewPlanGraphCheckpoint {
  /** LangGraph 使用的稳定线程标识。 */
  threadId: string;
  /** 当前 checkpoint 对应的 Graph 结构版本。 */
  graphSchemaVersion: number;
  /** 不包含完整业务实体的轻量 Graph 状态。 */
  state: ReviewPlanGraphState;
  /** checkpoint 最近更新时间。 */
  updatedAt: number;
}
