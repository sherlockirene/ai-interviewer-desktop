// 复习计划 AI 诊断的跨进程公共契约。

import type { ReviewPlanIntensity } from './planTypes';
import type { ReviewPlanStagePolicy } from './stagePolicyTypes';

/** 诊断请求内可供 AI 引用的短证据编号。 */
export type ReviewPlanDiagnosisEvidenceRef =
  `${'S' | 'C' | 'A' | 'M'}${number}`;

/** AI 诊断允许返回的稳定结果状态。 */
export const REVIEW_PLAN_AI_DIAGNOSIS_STATUSES = [
  'ready',
  'partial',
  'failed',
] as const;

/** AI 诊断结果状态。 */
export type ReviewPlanAiDiagnosisStatus =
  (typeof REVIEW_PLAN_AI_DIAGNOSIS_STATUSES)[number];

/** 诊断只能提出的声明式行动意图。 */
export const REVIEW_PLAN_AI_DIAGNOSIS_ACTION_KINDS = [
  'keep_plan',
  'reprioritize_cards',
  'remedial_branch',
  'request_ai_reviews',
  'new_card_intent',
] as const;

/** AI 诊断行动意图类型。 */
export type ReviewPlanAiDiagnosisActionKind =
  (typeof REVIEW_PLAN_AI_DIAGNOSIS_ACTION_KINDS)[number];

/** 判断未知值是否为合法的短证据编号。 */
export const isReviewPlanDiagnosisEvidenceRef = (
  value: unknown
): value is ReviewPlanDiagnosisEvidenceRef =>
  typeof value === 'string' && /^[SCAM][1-9]\d*$/.test(value);

/** 阶段退出规则的确定性结果。 */
export interface ReviewPlanDiagnosisRuleInput {
  /** 客户端支持的规则类型。 */
  type: string;
  /** 当前确定性数值。 */
  currentValue: number;
  /** 计划要求的目标数值。 */
  targetValue: number;
  /** 当前规则是否达成。 */
  satisfied: boolean;
}

/** 诊断请求中的计划阶段摘要。 */
export interface ReviewPlanDiagnosisStageInput {
  /** 本次请求内的阶段短编号。 */
  stageRef: ReviewPlanDiagnosisEvidenceRef;
  /** 阶段标题。 */
  title: string;
  /** 新阶段由程序确定的训练模板；旧计划缺失。 */
  stageTemplate?: ReviewPlanStagePolicy['template'];
  /** 新阶段的确定性评估范围；旧计划缺失。 */
  scope?: ReviewPlanStagePolicy['scope'];
  /** 阶段目标。 */
  objective: string;
  /** 主阶段或短期补救阶段。 */
  kind: 'main' | 'remedial';
  /** 完成、当前或等待状态。 */
  status: 'completed' | 'active' | 'pending';
  /** 阶段确定性进度。 */
  progressPercent: number;
  /** 每条退出规则的确定性结果。 */
  rules: ReviewPlanDiagnosisRuleInput[];
  /** 新阶段策略的固定门控结果；旧计划没有此字段。 */
  policyGates?: ReviewPlanDiagnosisRuleInput[];
}

/** 诊断请求中的确定性触发事实。 */
export interface ReviewPlanDiagnosisTriggerInput {
  /** 现有确定性诊断的稳定原因码。 */
  code: string;
  /** 重点处理、持续观察或稳定推进。 */
  tone: 'focus' | 'watch' | 'stable';
  /** 程序根据确定性事实生成的简短语义，帮助弱模型理解原因码。 */
  factSummary?: string;
  /** 支撑触发的短编号或聚合指标。 */
  evidenceRefs: ReviewPlanDiagnosisEvidenceRef[];
}

/** 诊断请求中必须逐条解释的紧凑事实清单。 */
export interface ReviewPlanDiagnosisRequiredFindingInput {
  /** 本次请求允许且必须覆盖的确定性触发器代码。 */
  code: string;
  /** 已由程序生成的事实描述，模型不得改写为新指标。 */
  fact: string;
  /** 支撑该事实的短引用。 */
  evidenceRefs: ReviewPlanDiagnosisEvidenceRef[];
}

/** 诊断请求中的一次既有练习摘要。 */
export interface ReviewPlanDiagnosisAttemptInput {
  /** 本次请求内的练习短编号。 */
  attemptRef: ReviewPlanDiagnosisEvidenceRef;
  /** 正式排期或额外强化。 */
  mode: 'scheduled' | 'reinforcement';
  /** 用户最终自评。 */
  selfRating?: 'again' | 'hard' | 'good' | 'easy';
  /** 已有单卡复盘的确定性总分。 */
  aiTotalScore?: number;
  /** 已有单卡复盘的五维合法分数。 */
  dimensionScores?: Partial<
    Record<
      'relevance' | 'reliability' | 'coverage' | 'substantiation' | 'clarity',
      number
    >
  >;
  /** 已有单卡复盘给出的简短全局结论。 */
  reviewSummary?: string;
  /** 已有单卡复盘中按维度提取的缺口。 */
  gaps?: string[];
  /** 已有单卡复盘中按维度提取的可执行动作。 */
  improvementActions?: string[];
}

/** 诊断请求中的当前 FSRS 记忆摘要。 */
export interface ReviewPlanDiagnosisMemoryInput {
  /** 当前记忆阶段。 */
  state: 'new' | 'learning' | 'review' | 'relearning';
  /** 当前稳定度。 */
  stability: number;
  /** 当前难度。 */
  difficulty: number;
  /** 累计遗忘次数。 */
  lapses: number;
}

/** 诊断请求中的一张完整卡片证据。 */
export interface ReviewPlanDiagnosisCardInput {
  /** 本次请求内的卡片短编号。 */
  cardRef: ReviewPlanDiagnosisEvidenceRef;
  /** 所属阶段短编号。 */
  stageRef: ReviewPlanDiagnosisEvidenceRef;
  /** 卡片当前优先级。 */
  priority: 'high' | 'medium' | 'low';
  /** 完整保留的题目文本。 */
  questionTitle: string;
  /** 卡片进入计划时冻结的单卡总分。 */
  baselineScore?: number;
  /** 已有单卡复盘确定的复习重点。 */
  reviewFocus?: string;
  /** 当前 FSRS 记忆状态摘要。 */
  memory?: ReviewPlanDiagnosisMemoryInput;
  /** 按触发类型选择的最近少量练习证据。 */
  attempts: ReviewPlanDiagnosisAttemptInput[];
}

/** 一次计划级 AI 诊断请求的预算化输入。 */
export interface ReviewPlanDiagnosisTaskInput {
  /** 当前计划的稳定目标和投入约束。 */
  plan: {
    /** 当前计划标题。 */
    title: string;
    /** 当前计划目标。 */
    goal: string;
    /** 当前计划持续天数。 */
    durationDays: number;
    /** 用户计划的每日投入分钟数。 */
    dailyMinutes: number;
    /** 用户选择的复习强度。 */
    intensity: ReviewPlanIntensity;
    /** 由客户端日期计算得到的已进行天数。 */
    elapsedDays: number;
    /** 由客户端日期计算得到的剩余天数。 */
    remainingDays: number;
  };
  /** 客户端已确定性计算的计划执行摘要。 */
  execution: {
    /** 计划卡片至少练习过一次的比例。 */
    planProgress: number;
    /** 当前全部阶段规则的达成比例。 */
    stageTargetProgress: number;
    /** 今日正式安排的卡片数量。 */
    todayScheduledCount: number;
    /** 今日已完成的正式卡片数量。 */
    todayCompletedCount: number;
    /** 完成态练习中可用 AI 单卡复盘的比例。 */
    aiReviewCoverage: number;
    /** 当前计划全部卡片的有效练习覆盖率。 */
    coverage?: number;
    /** 当前计划有分数卡片的平均掌握度。 */
    mastery?: number;
    /** 当前计划低掌握卡片的比例。 */
    weakCardRate?: number;
    /** 当前计划完成间隔回忆的卡片比例。 */
    spacedRecallCoverage?: number;
    /** 当前计划仍处于风险状态的卡片数量。 */
    riskCardCount?: number;
    /** 当前卡片在 FSRS 四种记忆状态中的数量。 */
    memoryCounts: Record<'new' | 'learning' | 'review' | 'relearning', number>;
    /** 当前计划相关的队列数量摘要。 */
    queue: {
      /** 当前即可练习的卡片数。 */
      readyCount: number;
      /** 今天稍后到期的卡片数。 */
      laterCount: number;
      /** 因每日预算而顺延的卡片数。 */
      deferredCount: number;
      /** 已超过正式到期时间的卡片数。 */
      overdueCount: number;
    };
  };
  /** 当前版本全部阶段及其确定性规则结果。 */
  stages: ReviewPlanDiagnosisStageInput[];
  /** 触发本次评估且必须逐条解释的紧凑事实清单。 */
  requiredFindings?: ReviewPlanDiagnosisRequiredFindingInput[];
  /** 兼容旧快照；新请求不再发送重复的 triggers。 */
  triggers?: ReviewPlanDiagnosisTriggerInput[];
  /** 按触发原因和任务预算选择的完整卡片证据。 */
  evidenceCards: ReviewPlanDiagnosisCardInput[];
  /** 本次快照实际保留的数据覆盖情况。 */
  inputCompleteness: {
    /** 可用计划卡片数量。 */
    availableCardCount: number;
    /** 实际进入请求的卡片数量。 */
    includedCardCount: number;
    /** 可用完成态练习数量。 */
    availableAttemptCount: number;
    /** 实际进入请求的练习数量。 */
    includedAttemptCount: number;
    /** 是否因任务输入预算舍弃了低优先级证据。 */
    budgetLimited: boolean;
    /** 是否因证据选择策略而未纳入全部可用练习。 */
    selectionLimited?: boolean;
    /** 证据未完整纳入时的确定性原因。 */
    selectionReason?: 'priority_sampling' | 'budget' | 'budget_and_priority';
  };
}

/** 读取新清单并兼容历史诊断快照。 */
export const resolveReviewPlanDiagnosisRequiredFindings = (
  /** 预算化诊断输入。 */
  input: Pick<ReviewPlanDiagnosisTaskInput, 'requiredFindings' | 'triggers'>
): ReviewPlanDiagnosisRequiredFindingInput[] =>
  input.requiredFindings ??
  (input.triggers ?? []).map(trigger => ({
    code: trigger.code,
    fact: trigger.factSummary ?? trigger.code,
    evidenceRefs: trigger.evidenceRefs,
  }));

/** AI 诊断给出的一条有证据洞察。 */
export interface ReviewPlanAiDiagnosisInsight {
  /** 用户可快速理解的结论。 */
  title: string;
  /** 解释跨卡片模式及其影响。 */
  detail: string;
  /** 重点处理、持续观察或保持。 */
  tone: 'focus' | 'watch' | 'stable';
  /** 本条洞察覆盖的确定性触发器代码；旧结果缺失时兼容为空。 */
  triggerCodes?: string[];
  /** 只能引用输入中存在的短编号。 */
  evidenceRefs: ReviewPlanDiagnosisEvidenceRef[];
}

/** 程序根据 AI 洞察与输入触发器计算出的覆盖度。 */
export interface ReviewPlanAiDiagnosisCoverage {
  /** 本次输入中需要解释的确定性触发器。 */
  requiredTriggerCodes: string[];
  /** AI 洞察实际覆盖的确定性触发器。 */
  coveredTriggerCodes: string[];
  /** 输入存在但 AI 未覆盖的确定性触发器。 */
  uncoveredTriggerCodes: string[];
  /** 已覆盖触发器占需要解释触发器的百分比。 */
  coveragePercent: number;
}

/** AI 诊断给出的声明式行动意图。 */
export interface ReviewPlanAiDiagnosisActionIntent {
  /** 意图类别，不代表计划已经修改。 */
  kind: ReviewPlanAiDiagnosisActionKind;
  /** 用户可理解的建议动作。 */
  summary: string;
  /** 当前动作解决什么证据化问题。 */
  rationale: string;
  /** 动作涉及的输入短编号。 */
  targetRefs: ReviewPlanDiagnosisEvidenceRef[];
}

/** AI 返回的计划级诊断提案。 */
export interface ReviewPlanAiDiagnosisProposal {
  /** 本轮跨卡片诊断的一句话结论。 */
  summary: string;
  /** 根据实际输入覆盖得出的诊断置信度。 */
  confidence: {
    /** 高、中、低置信度。 */
    level: 'high' | 'medium' | 'low';
    /** 说明影响置信度的证据覆盖。 */
    reason: string;
  };
  /** 有真实短编号证据支撑的 AI 洞察。 */
  insights: ReviewPlanAiDiagnosisInsight[];
  /** 后续可能转化为计划补丁的行动意图。 */
  actionIntents: ReviewPlanAiDiagnosisActionIntent[];
}

/** 解析、引用校验后的计划级 AI 诊断结果。 */
export interface ReviewPlanAiDiagnosisResult {
  /** 完整、部分可用或失败。 */
  status: ReviewPlanAiDiagnosisStatus;
  /** 完整或部分可用时保留的诊断提案。 */
  proposal?: ReviewPlanAiDiagnosisProposal;
  /** 失败时用于通知和重试的稳定错误码。 */
  errorCode?: string;
  /** 因不存在于输入而被丢弃的短证据引用。 */
  discardedEvidenceRefs?: string[];
  /** 因不存在于输入或证据不匹配而被丢弃的触发器代码。 */
  discardedTriggerCodes?: string[];
  /** 不依赖模型自报、由程序计算的洞察覆盖度。 */
  coverage?: ReviewPlanAiDiagnosisCoverage;
}
