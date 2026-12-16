// 复习计划、不可变版本、阶段和新卡意图契约。

import type { ReviewPriority } from './commonTypes';
import type { ReviewPlanStagePolicy } from './stagePolicyTypes';

/** 用户选择的复习强度，用于映射 FSRS 目标保持率。 */
export type ReviewPlanIntensity = 'light' | 'standard' | 'intensive';

/** 自动判断阶段是否完成时允许使用的确定性规则。 */
export type StageSuccessRule = (
  | {
      /** 要求阶段内至少完成指定次数的练习。 */
      type: 'minimum_attempts';
      /** 阶段需要完成的最少练习次数。 */
      count: number;
    }
  | {
      /** 要求连续获得不低于指定自评。 */
      type: 'rating_streak';
      /** 连续自评允许使用的最低等级。 */
      rating: 'good' | 'easy';
      /** 需要连续达到的次数。 */
      count: number;
    }
  | {
      /** 要求 AI 分数和覆盖率同时达到阈值。 */
      type: 'ai_score_threshold';
      /** 需要达到的最低 AI 分数。 */
      score: number;
      /** AI 已评分练习占全部有效练习的最低比例。 */
      minimumCoverage: number;
    }
  | {
      /** 要求到期卡片完成率达到阈值。 */
      type: 'due_completion_rate';
      /** 需要达到的到期完成率。 */
      rate: number;
    }
  | {
      /** 要求阶段卡片覆盖率达到阈值。 */
      type: 'card_coverage';
      /** 至少练习过一次的阶段卡片比例。 */
      rate: number;
    }
) & {
  /** 规则来自 AI 规划，或由客户端执行策略确定性补齐。 */
  provenance?: 'ai' | 'system_policy';
};

/** AI 输出的单个计划阶段。 */
export interface ReviewPlanStageProposal {
  /** 阶段在计划中的稳定顺序，从 1 开始。 */
  order: number;
  /** 阶段名称。 */
  title: string;
  /** 阶段结束时应达到的训练目标。 */
  objective: string;
  /** 阶段需要集中的内容重点。 */
  focusAreas: string[];
  /** 当前阶段关联的 AI 短证据编号。 */
  relatedEvidenceIds: string[];
  /** 当前阶段允许自动判断的完成标准。 */
  successCriteria: StageSuccessRule[];
}

/** AI 输出的已有卡片分配建议。 */
export interface ReviewPlanCardAssignment {
  /** AI 请求中对应某张真实卡片的短证据编号。 */
  evidenceId: string;
  /** 目标阶段的顺序编号。 */
  stageOrder: number;
  /** 卡片在目标阶段中的业务优先级。 */
  priority: ReviewPriority;
  /** 将该卡片放入目标阶段的原因。 */
  reason: string;
}

/** 完整计划请求产生的新卡需求，不是可练习卡片。 */
export interface NewCardIntentProposal {
  /** 新卡生成后应归属的主阶段顺序。 */
  stageOrder: number;
  /** 需要补齐的知识或表达主题。 */
  topic: string;
  /** 现有卡片不足以覆盖该主题的原因。 */
  reason: string;
  /** 建议生成的新卡难度。 */
  difficulty: 'basic' | 'intermediate' | 'advanced';
  /** 新卡应该考察的具体重点。 */
  evaluationFocus: string[];
  /** 建议生成数量，业务校验必须限制其范围。 */
  suggestedCount: number;
}

/** 归一化计划 AI 产物时记录的机械丢弃原因。 */
export interface ReviewPlanProposalNormalizationWarning {
  /** 被丢弃的稳定原因码。 */
  code: 'unknown_evidence_id' | 'duplicate_evidence_id' | 'unknown_stage_order';
  /** 触发警告的证据短编号。 */
  evidenceId?: string;
  /** 触发警告的阶段顺序。 */
  stageOrder?: number;
}

/** 独立完整计划 AI 请求的结构化结果。 */
export interface ReviewPlanProposal {
  /** AI 建议的计划标题。 */
  title: string;
  /** AI 根据方向和证据形成的计划目标。 */
  goal: string;
  /** 采用该训练结构的依据。 */
  rationale: string;
  /** 建议持续天数，用户可以修改。 */
  suggestedDurationDays: number;
  /** 建议每日投入分钟数，用户可以修改。 */
  suggestedDailyMinutes: number;
  /** AI 生成的有序训练阶段。 */
  stages: ReviewPlanStageProposal[];
  /** 已有证据卡片的阶段分配。 */
  cardAssignments: ReviewPlanCardAssignment[];
  /** 现有卡片不能覆盖时产生的新卡意图。 */
  newCardIntents: NewCardIntentProposal[];
  /** 整体计划的可计算成功标准。 */
  successCriteria: StageSuccessRule[];
  /** 归一化阶段语义时被程序丢弃的字段警告。 */
  normalizationWarnings?: ReviewPlanProposalNormalizationWarning[];
}

/** 客户端对完整计划 AI 产物的确定性完整度判断。 */
export interface ReviewPlanCompleteness {
  /** 根据五组计划结构计算的 0–100 完整度。 */
  percentage: number;
  /** 完整、可执行但有缺失、存在阻塞执行的关键缺口。 */
  level: 'complete' | 'usable' | 'blocked';
  /** 面向用户展示的缺失项，不暴露内部字段名。 */
  missingLabels: string[];
  /** 是否存在阻止当前候选版本激活的关键缺口。 */
  hasCriticalMissing: boolean;
}

/** 长期复习计划的身份和当前状态。 */
export interface ReviewPlan {
  /** 计划唯一标识。 */
  id: string;
  /** 计划生命周期状态。 */
  status:
    | 'generating'
    | 'generation_failed'
    | 'generation_cancelled'
    | 'active'
    | 'paused'
    | 'completed'
    | 'archived';
  /** 归档前的稳定状态；仅 archived 计划存在，用于无损恢复。 */
  archivedFromStatus?: Exclude<ReviewPlan['status'], 'archived' | 'generating'>;
  /** 当前生效的不可变计划版本；生成中可为空。 */
  currentVersionId?: string;
  /** 当前计划使用的 Graph 结构版本。 */
  graphSchemaVersion: number;
  /** 计划首次创建时间。 */
  createdAt: number;
  /** 计划最近一次状态或版本更新时间。 */
  updatedAt: number;
}

/** 查询计划目录时对归档数据的显式可见性约束。 */
export interface ReviewPlanListQuery {
  /** 是否在普通计划结果中同时包含归档计划。 */
  includeArchived?: boolean;
  /** 是否只读取归档计划；优先级高于 includeArchived。 */
  archivedOnly?: boolean;
}

/** 一次不可变的完整计划版本。 */
export interface ReviewPlanVersion {
  /** 计划版本唯一标识。 */
  id: string;
  /** 版本所属的长期计划。 */
  planId: string;
  /** 计划内单调递增的版本编号。 */
  versionNumber: number;
  /** 当前版本基于的上一个版本；初始版本可为空。 */
  baseVersionId?: string;
  /** 触发当前版本的方向提案。 */
  directionProposalId?: string;
  /** 生成当前版本的原始 AI 结构化产物，用于完整度和问题追溯。 */
  proposalArtifactId?: string;
  /** 当前版本的计划标题。 */
  title: string;
  /** 当前版本的计划目标。 */
  goal: string;
  /** 当前版本训练结构的依据。 */
  rationale: string;
  /** 当前版本计划持续天数。 */
  durationDays: number;
  /** 当前版本建议每日投入分钟数。 */
  dailyMinutes: number;
  /** 映射 FSRS 目标保持率的用户强度。 */
  intensity: ReviewPlanIntensity;
  /** 当前版本整体成功标准。 */
  successCriteria: StageSuccessRule[];
  /** 当前版本由谁创建。 */
  createdBy: 'ai' | 'user' | 'system';
  /** 当前不可变版本创建时间。 */
  createdAt: number;
}

/** 已通过校验并持久化的计划阶段。 */
export interface ReviewPlanStage {
  /** 阶段唯一标识。 */
  id: string;
  /** 阶段所属的不可变计划版本。 */
  planVersionId: string;
  /** 阶段在当前版本中的稳定顺序。 */
  order: number;
  /** 阶段标题。 */
  title: string;
  /** 阶段目标。 */
  objective: string;
  /** 阶段重点内容。 */
  focusAreas: string[];
  /** 阶段完成标准。 */
  successCriteria: StageSuccessRule[];
  /** 新计划使用的程序阶段策略；旧计划缺失时走 legacy 逻辑。 */
  policy?: ReviewPlanStagePolicy;
  /** 主阶段或短期补救分支。 */
  kind: 'main' | 'remedial';
  /** 补救分支完成后返回的主阶段。 */
  returnToStageId?: string;
  /** 补救分支允许持续的最大天数。 */
  maximumDurationDays?: number;
}

/** 某个计划版本对原子卡片的引用。 */
export interface ReviewPlanCard {
  /** 关系所属的不可变计划版本。 */
  planVersionId: string;
  /** 卡片所属阶段。 */
  stageId: string;
  /** 被计划引用的真实卡片标识。 */
  cardId: string;
  /** 卡片在当前版本中的优先级。 */
  priority: ReviewPriority;
  /** 当前版本纳入该卡片的原因。 */
  reason: string;
  /** 卡片来自已有卡池还是新卡意图。 */
  source: 'existing_card' | 'generated_card';
  /** 卡片加入当前计划版本时冻结的单卡总分；不得随原卡重新复盘漂移。 */
  baselineScore?: number;
}

/** 已持久化的新卡意图。 */
export interface NewCardIntent {
  /** 新卡意图唯一标识，也是生成请求幂等键。 */
  id: string;
  /** 意图所属的不可变计划版本。 */
  planVersionId: string;
  /** 意图所属的训练阶段。 */
  stageId: string;
  /** AI 生成并通过校验的新卡需求。 */
  proposal: NewCardIntentProposal;
  /** 新卡意图生命周期状态。 */
  status: 'pending' | 'generating' | 'draft' | 'accepted' | 'failed';
  /** 接受后产生的真实卡片标识。 */
  generatedCardId?: string;
  /** 新卡意图创建时间。 */
  createdAt: number;
  /** 最近一次生成失败的稳定错误码。 */
  errorCode?: string;
}

/** AI 生成、等待校验或用户确认的计划调整补丁。 */
export interface PendingReviewPlanPatch {
  /** 补丁唯一标识。 */
  id: string;
  /** 补丁目标计划。 */
  planId: string;
  /** 生成补丁时读取的基础版本。 */
  baseVersionId: string;
  /** 已持久化的完整 AI 调整产物。 */
  proposalArtifactId: string;
  /** 用户可理解的调整摘要。 */
  summary: string;
  /** 提出当前调整的证据化原因。 */
  rationale: string;
  /** 程序按稳定规则判定的变更等级。 */
  changeLevel: 'minor' | 'major';
  /** 补丁等待、应用、拒绝或冲突状态。 */
  status: 'pending' | 'applied' | 'rejected' | 'conflict' | 'failed';
  /** 补丁创建时间。 */
  createdAt: number;
  /** 补丁完成处理的时间。 */
  resolvedAt?: number;
  /** 补丁失败或阻塞时的稳定错误码，不保存底层异常正文。 */
  errorCode?: string;
}
