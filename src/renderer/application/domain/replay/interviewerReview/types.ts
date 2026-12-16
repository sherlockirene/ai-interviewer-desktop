// 面试官模式评价领域类型。

import type {
  ReviewCompleteness,
  ReviewDimensionsInput,
  ReviewScoreProfile,
} from '../scoring';
import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { InterviewerSessionReviewReadyContract } from './interviewerSessionReviewV2';

/** 面试官单题评分正确性分档。 */
export type InterviewerAssessmentCorrectness =
  | 'excellent'
  | 'good'
  | 'partial'
  | 'poor'
  | 'unknown';

/** 面试官建议的当前题后续决策。 */
export type InterviewerSuggestedDecision =
  | 'pass'
  | 'follow_up'
  | 'change_topic'
  | 'risk';

/** 某一能力维度的评分和证据。 */
export type InterviewerCapabilityScore = {
  /** 能力维度名称，例如系统设计、编码基础、沟通表达。 */
  name: string;
  /** 0 到 100 的维度评分。 */
  score: number;
  /** 评分依据；不得包含完整原始音频或敏感信息。 */
  evidence: string;
};

/** 面试官在单个固定评分维度下的决策证据。 */
export type InterviewerAssessmentDimensionDetail = {
  /** 当前回答中可以确认的正向表现。 */
  positiveObservation?: string;
  /** 当前维度仍需核验的风险或缺口。 */
  concern?: string;
  /** 用于补齐证据的建议追问。 */
  followUpProbe?: string;
  /** 当前维度分数的证据化理由。 */
  scoreRationale?: string;
};

/** 当前题对某一岗位能力提供的定性信号，不参与五维总分。 */
export type InterviewerCompetencySignal = {
  /** 与当前题目和岗位上下文相关的能力名称。 */
  competency: string;
  /** 当前证据对能力判断的方向。 */
  signal: 'positive' | 'mixed' | 'negative' | 'insufficient';
  /** 来自候选人回答的简短可核对依据。 */
  evidence: string;
};

/** 单题候选人回答评分结果，写入 card.metadata.interviewerAssessment.result。 */
export type InterviewerAssessmentResult = {
  /** 新版固定五维评分；旧数据可能缺失。 */
  dimensions?: ReviewDimensionsInput<InterviewerAssessmentDimensionDetail>;
  /** 回答正确性分档。 */
  correctness: InterviewerAssessmentCorrectness;
  /** 0 到 100 的总体评分；模型未提供可靠分数时省略，避免伪造数值。 */
  score?: number;
  /** 单题表现摘要。 */
  summary: string;
  /** 候选人回答中的优点。 */
  strengths: string[];
  /** 候选人回答中的不足。 */
  weaknesses: string[];
  /** 与参考答案或评分标准之间的差距。 */
  gapAnalysis: string;
  /** 建议追问或改进方向。 */
  followUpAdvice: string[];
  /** 多维度能力评分。 */
  capabilityScores: InterviewerCapabilityScore[];
  /** 风险标记，例如表达含糊、经验不足、事实错误。 */
  riskFlags: string[];
  /** 面试官下一步建议。 */
  suggestedDecision: InterviewerSuggestedDecision;
  /** 当前题能够支持的岗位能力定性信号。 */
  competencySignals?: InterviewerCompetencySignal[];
  /** 建议动作的证据化理由。 */
  decisionRationale?: string;
};

/** 可展示的安全错误；不得包含 provider 原始响应全文。 */
export type InterviewerReviewSafeError = {
  /** 稳定错误码。 */
  code: string;
  /** 可展示的简短错误信息。 */
  message: string;
  /** 是否建议重试。 */
  retryable: boolean;
};

/** 单题评分持久化元数据，写入 card.metadata.interviewerAssessment。 */
export type InterviewerAssessmentMetadata = {
  /** 数据结构版本；旧评分没有该字段时按 v1 展示。 */
  version?: 1 | 2;
  /** 当前评分状态。 */
  status: 'generating' | 'ready' | 'stale' | 'error';
  /** 成功或 stale 时保留的评分结果。 */
  result?: InterviewerAssessmentResult;
  /** 生成该评分时使用的完整输入指纹。 */
  inputHash?: string;
  /** 五维齐全时由客户端固定权重确定性生成的评分档案。 */
  scoreProfile?: ReviewScoreProfile;
  /** 合法评分维度占固定五维的比例。 */
  scoringCompleteness?: ReviewCompleteness;
  /** 逐维证据、诊断和全局决策字段的返回比例。 */
  insightCompleteness?: ReviewCompleteness;
  /** 错误状态下的安全错误。 */
  error?: InterviewerReviewSafeError;
  /** 生成或状态变更时间。 */
  updatedAt: number;
};

/** 下一题草稿中的参考答案结构。 */
export type NextQuestionReferenceAnswer = {
  /** 下一题参考答案摘要。 */
  summary: string;
  /** 下一题参考答案要点。 */
  keyPoints: string[];
  /** 下一题参考答案说明。 */
  explanation: string;
};

/** 下一题候选草稿，确认前不得创建卡片。 */
export type NextQuestionDraft = {
  /** 稳定草稿 ID；旧数据可能缺失，写入 ready 状态时必须补齐。 */
  draftId?: string;
  /** 草稿状态。 */
  status: 'generating' | 'ready' | 'confirmed' | 'error';
  /** 触发生成该下一题的来源卡 ID。 */
  sourceCardId: string;
  /** 本草稿按追问当前缺口还是切换能力主题生成。 */
  nextQuestionIntent?: NextQuestionGenerationIntent;
  /** 草稿来源；旧记录未保存时不得推断为 AI 建议。 */
  origin?: 'ai_recommendation' | 'manual';
  /** 初始建议及依据；人工改选后仍保留以供追溯。 */
  strategyDecision?: {
    /** 决策记录版本。 */ version: 1;
    /** 最初建议的方向。 */ recommendedDirection: NextQuestionGenerationIntent;
    /** 建议依据。 */ reason: string;
    /** 建议核实的考点。 */ target?: string;
  };
  /** 重生成或失败时保留的上一份未确认草稿。 */
  previousDraft?: Omit<NextQuestionDraft, 'previousDraft'>;
  /** 候选下一题文本。 */
  questionText?: string;
  /** 候选下一题参考答案。 */
  referenceAnswer?: NextQuestionReferenceAnswer;
  /** 推荐该题的原因。 */
  rationale?: string;
  /** 生成下一张卡时保留的可观察判分重点。 */
  evaluationFocus?: string[];
  /** 生成下一张卡时保留的稳定难度。 */
  difficulty?: 'basic' | 'intermediate' | 'advanced';
  /** 确认草稿后实际生成的目标卡片 ID。 */
  confirmedCardId?: string;
  /** 生成失败时的安全错误。 */
  error?: InterviewerReviewSafeError;
  /** 创建时间。 */
  createdAt: number;
  /** 更新时间。 */
  updatedAt: number;
};

/** 面试官整轮评价结果，写入 session.metadata.interviewerReview.result。 */
export type InterviewerSessionReviewResult = {
  /** 整场候选人表现摘要。 */
  overallSummary: string;
  /** 多维度综合评价。 */
  dimensionSummary: InterviewerCapabilityScore[];
  /** 明确优势。 */
  strengths: string[];
  /** 明确风险或不足。 */
  weaknesses: string[];
  /** 岗位匹配建议。 */
  hiringRecommendation: 'strong_yes' | 'yes' | 'mixed' | 'no' | 'unknown';
  /** 模型给出的录用建议说明；无法精确映射为枚举时仍保留其有效理由。 */
  hiringRecommendationDetail?: string;
  /** 下一轮或后续考察建议。 */
  nextRoundAdvice: string[];
};

/** 面试官整轮评价持久化元数据。 */
export type InterviewerSessionReviewMetadata = {
  /** 整轮评价状态。 */
  status: 'generating' | 'ready' | 'stale' | 'error';
  /** 成功或 stale 时保留的整轮评价结果。 */
  result?:
    | InterviewerSessionReviewResult
    | InterviewerSessionReviewReadyContract;
  /** 错误状态下的安全错误。 */
  error?: InterviewerReviewSafeError;
  /** 聚合使用的已评分卡片 ID。 */
  assessedCardIds: string[];
  /** 未纳入聚合的卡片 ID。 */
  unassessedCardIds: string[];
  /** 更新时间。 */
  updatedAt: number;
};
