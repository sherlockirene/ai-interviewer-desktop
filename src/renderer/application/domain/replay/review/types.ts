// Replay review domain types for card and session-level analysis.

import type { InterviewCard } from 'shared/interview-replay/types';
import type {
  ReviewCompleteness,
  ReviewDimensionsInput,
  ReviewScoreProfile,
} from '../scoring';
import type { CandidateSessionReviewReadyContract } from './candidateSessionReviewV2';

/** 复习优先级；用于抽卡复习排序和整场复盘聚合。 */
export type ReviewPriority = 'high' | 'medium' | 'low';

/** 输入完整度；决定是否允许生成候选人表现评价。 */
export type ReviewInputCompleteness =
  | 'question_only'
  | 'with_reference'
  | 'with_candidate_answer';

/** 安全错误信息；不得包含完整问题、完整回答或 provider 原始响应正文。 */
export type ReviewSafeError = {
  /** 稳定错误码；用于 UI 映射和重试判断。 */
  code: string;
  /** 可展示的简短错误信息；不得包含敏感内容。 */
  message: string;
  /** 是否建议用户重试。 */
  retryable: boolean;
};

/** 一次新的复盘尝试；失败信息不能覆盖已经可展示的正式结果。 */
export type ReviewAttemptMetadata = {
  /** 中文：当前这次复盘尝试的运行状态。 */
  status: 'generating' | 'error';
  /** 中文：本次尝试实际使用的输入摘要哈希。 */
  inputHash?: string;
  /** 中文：本次尝试的输入完整度。 */
  inputCompleteness?: ReviewInputCompleteness;
  /** 中文：开始本次尝试前已有正式结果的状态，用于失败后恢复。 */
  previousStatus?: 'ready' | 'stale';
  /** 中文：开始本次尝试前已有正式结果的输入哈希，用于失败后恢复新鲜度。 */
  previousInputHash?: string;
  /** 中文：开始本次尝试前已有正式结果的输入完整度，用于失败后恢复。 */
  previousInputCompleteness?: ReviewInputCompleteness;
  /** 中文：本次尝试的安全错误；只在 error 状态存在。 */
  error?: ReviewSafeError;
};

/** 候选人回答评价；只有存在实际回答文本时才允许生成。 */
export type CardCandidateAssessment = {
  /** 回答正确性分档；unknown 表示没有足够实际回答文本，不能评价表现。 */
  correctness: 'correct' | 'partial' | 'incorrect' | 'unknown';
  /** 0 到 100 的可选评分；仅用于有实际回答文本的单卡评价。 */
  score?: number;
  /** 回答中的优点；没有实际回答文本时必须为空或不返回。 */
  strengths: string[];
  /** 回答中的不足；没有实际回答文本时必须为空或不返回。 */
  weaknesses: string[];
  /** 参考答案与实际回答之间的差距说明；没有实际回答文本时不得生成断言式评价。 */
  gapAnalysis: string;
  /** 可执行的改进建议；应围绕本卡问题和实际回答给出。 */
  improvementAdvice: string[];
};

/** 面试者在单个评分维度下的改进闭环；允许低能力模型只返回部分字段。 */
export type CardReviewDimensionDetail = {
  /** 当前维度中值得保留的表现。 */
  strength?: string;
  /** 当前维度最影响回答效果的缺口。 */
  gap?: string;
  /** 下一次回答可直接执行的动作。 */
  improvementAction?: string;
  /** 只针对当前维度的短改写示例。 */
  rewriteExample?: string;
};

/** 面试者单卡五维评分与诊断的部分输出。 */
export type CardReviewDimensions =
  ReviewDimensionsInput<CardReviewDimensionDetail>;

/** 面试者单卡的全局结论和完整改写；允许模型只返回部分字段。 */
export type CardReviewOverall = {
  /** 当前回答的一句话全局总结。 */
  summary?: string;
  /** 基于整道题的单自然段完整改写。 */
  fullRewriteExample?: string;
};

/** 单卡复盘 AI 任务的结构化结果。 */
export type CardReviewResult = {
  /** 出题方的问题意图；即这张卡主要想考察什么。 */
  intent: string;
  /** 这张卡期望考察的能力点。 */
  expectedCapabilities: string[];
  /** 固定五维评分与改进诊断；无实际回答时必须省略。 */
  dimensions?: CardReviewDimensions;
  /** 弱模型未按维度返回时的全局兜底洞察；不得复制到任一维度。 */
  globalDetail?: CardReviewDimensionDetail;
  /** 当前回答的全局总结与完整改写；无实际回答时必须省略。 */
  overall?: CardReviewOverall;
  /** 候选人回答评价；只有存在 candidateAnswerText 时才允许生成。 */
  candidateAssessment?: CardCandidateAssessment;
  /** 抽卡复习时应重点关注的内容。 */
  reviewFocus: string;
  /** 复习优先级；用于抽卡复习排序和整场聚合。 */
  priority?: ReviewPriority;
};

/** 单卡复盘持久化元数据，写入 card.metadata.review。 */
export type CardReviewMetadata = CardReviewResult & {
  /** 复盘数据结构版本；用于未来兼容迁移。 */
  version: 1 | 2;
  /** 单卡复盘生成状态；stale 表示输入已变化，需要重新生成。 */
  status: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
  /** 本次复盘生成时间；仅 ready 或 error 状态写入。 */
  generatedAt?: number;
  /** 输入完整度；缺少候选人回答时不得生成表现优缺点评价。 */
  inputCompleteness: ReviewInputCompleteness;
  /** 输入摘要哈希；由问题、参考答案和候选人实际回答生成。 */
  inputHash: string;
  /** v2 完整五维合法时由客户端确定性生成的评分档案。 */
  scoreProfile?: ReviewScoreProfile;
  /** v2 合法评分维度占固定五维的比例。 */
  scoringCompleteness?: ReviewCompleteness;
  /** v2 面试者丰富洞察字段的返回比例。 */
  insightCompleteness?: ReviewCompleteness;
  /** 安全错误信息；不得包含完整问题、完整回答或 provider 原始响应正文。 */
  error?: ReviewSafeError;
  /** 中文：当前尝试的运行信息；不覆盖上一次已经可展示的复盘结果。 */
  attempt?: ReviewAttemptMetadata;
};

/** 包含单卡复盘信息的 metadata 对象。 */
export type CardReviewMetadataContainer = Record<string, unknown> & {
  /** 单卡复盘结果；由 CardReviewUseCase 生成或更新。 */
  review: CardReviewMetadata;
};

/** 整场复盘中的高优先级卡片摘要。 */
export type SessionReviewPriorityCard = {
  /** 对应的卡片 ID。 */
  cardId: string;
  /** 该卡在整场复盘中的复习理由。 */
  reason: string;
  /** 建议复习重点。 */
  reviewFocus: string;
  /** 复习优先级。 */
  priority: ReviewPriority;
};

/** 整场复盘 AI 任务的结构化结果。 */
export type SessionReviewResult = {
  /** 整轮面试的简短总评；有候选人回答评价时可包含表现趋势。 */
  overallSummary: string;
  /** 高频考察能力点；保留文本或对象数组以供通用展示组件选择合适视图。 */
  capabilityThemes: unknown[];
  /** 有实际回答文本时聚合出的优势；否则不得输出候选人表现优势。 */
  strengths: string[];
  /** 有实际回答文本时聚合出的短板；否则不得输出候选人表现短板。 */
  weaknesses: string[];
  /** 高优先级复习卡片；来自单卡 priority 和 reviewFocus。 */
  priorityCards: SessionReviewPriorityCard[];
  /** 下一步复习计划；保留文本或对象数组以供通用展示组件选择合适视图。 */
  nextStudyPlan: unknown[];
};

/** 复盘 AI 来源信息；来自现有 provider 返回，用于调试、审计和用户确认模型来源。 */
export type ReviewAiSourceMetadata = {
  /** 使用的 AI provider；缺失表示 provider 未返回或当前链路不可观测。 */
  provider?: { id: string; displayName?: string };
  /** 使用的 AI 模型；缺失表示 provider 未返回或当前链路不可观测。 */
  model?: string;
  /** 供应商结束原因；只保留安全枚举文本，不包含响应正文。 */
  completionReason?: string;
};

/** 整场复盘持久化元数据，写入 session.metadata.review。 */
export type SessionReviewMetadata = {
  /** 整场复盘数据结构版本；用于未来兼容迁移。 */
  version: 1 | 2;
  /** 整场复盘生成状态；由单卡复盘聚合任务写入。 */
  status: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
  /** 整场复盘生成时间；仅 ready 或 error 状态写入。 */
  generatedAt?: number;
  /** 本次聚合使用的单卡总数；用于 UI 展示和过期判断。 */
  sourceCardCount: number;
  /** 本次聚合使用的单卡 ID；只使用已 ready 的 card review。 */
  sourceCardIds: string[];
  /** 尚未完成单卡复盘的卡片 ID；用于提示用户结果覆盖范围。 */
  unreviewedCardIds: string[];
  /** 使用的 AI provider 标识；来自现有 AI 返回或请求上下文。 */
  provider?: { id: string; displayName?: string };
  /** 使用的 AI 模型；来自现有 AI 返回或请求上下文。 */
  model?: string;
  /** 整场复盘结果；只聚合单卡结构化复盘，不直接脑补候选人表现。 */
  result?: SessionReviewResult | CandidateSessionReviewReadyContract;
  /** 安全错误信息；不得包含完整卡片内容、候选人回答或 provider 原始响应正文。 */
  error?: ReviewSafeError;
  /** 中文：当前尝试的运行信息；不覆盖上一次已经可展示的整轮结果。 */
  attempt?: ReviewAttemptMetadata;
};

/** 包含整场复盘信息的 session metadata 对象。 */
export type SessionReviewMetadataContainer = Record<string, unknown> & {
  /** 整场复盘结果；由 SessionReviewUseCase 生成或更新。 */
  review: SessionReviewMetadata;
};

/** 单卡复盘任务使用的参考答案快照。 */
export type CardReviewReferenceAnswer = {
  /** 参考答案摘要；来源于卡片已有 AI 回答 summary。 */
  summary?: string;
  /** 参考答案关键点；来源于卡片已有 AI 回答 keyPoints。 */
  keyPoints: string[];
  /** 参考答案解释；来源于卡片已有 AI 回答 explanation。 */
  explanation?: string;
  /** 参考答案推理；来源于卡片已有 AI 回答 reasoning。 */
  reasoning?: string;
};

/** 单卡复盘任务输入；由卡片数据和候选人实际回答组成。 */
export type CardReviewInput = {
  /** 当前面试场次 ID；用于后续写回 card metadata。 */
  sessionId: string;
  /** 当前卡片 ID；用于单卡复盘 request scope 和写回定位。 */
  cardId: string;
  /** 面试官或出题方提出的问题。 */
  questionText: string;
  /** 参考答案快照；缺失时只能生成问题意图和复习重点。 */
  referenceAnswer: CardReviewReferenceAnswer;
  /** 候选人的实际回答文本；缺失时不得生成表现优缺点评价。 */
  candidateAnswerText?: string;
  /** 输入完整度；用于约束 AI 输出和 UI 展示。 */
  inputCompleteness: ReviewInputCompleteness;
  /** 输入摘要哈希；用于判断已有复盘是否 stale。 */
  inputHash: string;
};

/** 可用于构建复盘输入的卡片类型。 */
export type ReviewableInterviewCard = Pick<
  InterviewCard,
  | 'cardId'
  | 'interviewId'
  | 'questionText'
  | 'summary'
  | 'keyPoints'
  | 'explanation'
  | 'reasoning'
  | 'createdAt'
  | 'metadata'
>;

/** 整场复盘聚合使用的已完成单卡复盘摘要。 */
export type ReviewedCardSummary = {
  /** 对应的卡片 ID。 */
  cardId: string;
  /** 单卡复盘输入完整度；用于整场复盘判断是否允许聚合候选人表现。 */
  inputCompleteness: ReviewInputCompleteness;
  /** 单卡问题意图。 */
  intent: string;
  /** 单卡考察能力点。 */
  expectedCapabilities: string[];
  /** 单卡候选人回答评价；缺失时整场复盘不得据此推断候选人表现。 */
  candidateAssessment?: CardCandidateAssessment;
  /** 单卡复习重点。 */
  reviewFocus: string;
  /** 单卡复习优先级。 */
  priority: ReviewPriority;
};
