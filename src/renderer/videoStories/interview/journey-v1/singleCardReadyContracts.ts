// 单卡 ready 视觉验收使用的正式 Prompt 输出契约。

/** 五维回答质量模型的稳定维度 ID。 */
export type SingleCardDimensionId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

/** 模型输出的单个维度分数与可核对证据。 */
export interface SingleCardDimensionOutput<TDetail> {
  /** 0–100 的 5 倍数；实际接线时仍由客户端归一化。 */
  score: number;
  /** 直接来自候选人回答的简短依据。 */
  evidence: string;
  /** 当前模式下随维度整体切换的完整诊断。 */
  detail: TDetail;
}

/** 固定五维输出；模型不得增删或改名维度。 */
export type SingleCardDimensionsOutput<TDetail> = Record<
  SingleCardDimensionId,
  SingleCardDimensionOutput<TDetail>
>;

/** 面试者在单个维度下需要看到的改进闭环。 */
export interface CandidateDimensionDetail {
  /** 当前维度中值得保留的表现。 */
  strength: string;
  /** 当前维度最影响结果的缺口。 */
  gap: string;
  /** 下一次回答可直接执行的动作。 */
  improvementAction: string;
  /** 只针对当前维度的短改写示例。 */
  rewriteExample: string;
}

/** 面试官在单个维度下需要看到的决策证据。 */
export interface InterviewerDimensionDetail {
  /** 当前回答提供的正向观察。 */
  positiveObservation: string;
  /** 当前维度仍需核验的风险。 */
  concern: string;
  /** 用于补齐证据的建议追问。 */
  followUpProbe: string;
  /** 当前维度分数的证据化理由。 */
  scoreRationale: string;
}

/** 客户端根据固定权重派生的单卡分数信息。 */
export interface SingleCardDerivedScore {
  /** 客户端加权并四舍五入的总分。 */
  totalScore: number;
  /** 由总分映射的稳定档位文案。 */
  scoreBand: string;
}

/** 面试者单卡 Prompt 预期输出。 */
export interface CandidateCardReviewPromptOutput {
  /** 题目真正要考察的目标。 */
  intent: string;
  /** 理想回答应展示的最多 4 个能力点。 */
  expectedCapabilities: string[];
  /** 固定五维分数和证据。 */
  dimensions: SingleCardDimensionsOutput<CandidateDimensionDetail>;
  /** 基于整道题的全局结论与完整改写。 */
  overall: {
    /** 简短的全局表现总结。 */
    summary: string;
    /** 不按结构分段、不虚构经历的完整自然段示例。 */
    fullRewriteExample: string;
  };
  /** 后续学习或复习时的核心主题。 */
  reviewFocus: string;
  /** 复盘优先级。 */
  priority: 'high' | 'medium' | 'low';
}

/** 面试官单题 Prompt 预期输出。 */
export interface InterviewerCardAssessmentPromptOutput {
  /** 当前回答的证据化评分。 */
  assessment: {
    /** 固定五维分数和证据。 */
    dimensions: SingleCardDimensionsOutput<InterviewerDimensionDetail>;
    /** 当前回答的简短结论。 */
    summary: string;
    /** 最多 3 条岗位能力定性信号。 */
    competencySignals: Array<{
      /** 与当前题目和岗位相关的能力。 */
      competency: string;
      /** 证据方向；不参与五维计分。 */
      signal: 'positive' | 'mixed' | 'negative' | 'insufficient';
      /** 来自当前回答的依据。 */
      evidence: string;
    }>;
    /** 最多 2 条需要后续核验的风险。 */
    riskFlags: string[];
    /** 面试官的下一步建议。 */
    suggestedDecision: 'pass' | 'follow_up' | 'change_topic' | 'risk';
    /** 建议动作的证据化理由。 */
    decisionRationale: string;
  };
  /** 与评分同一次请求返回的完整下一题草稿。 */
  nextQuestion: {
    /** 下一题题干。 */
    questionText: string;
    /** 当前节点问该题的原因。 */
    rationale: string;
    /** 1–3 个可观察的判分重点。 */
    evaluationFocus: string[];
    /** 建卡所需的稳定难度。 */
    difficulty: 'basic' | 'intermediate' | 'advanced';
    /** 用于当场判分和追问的参考答案。 */
    referenceAnswer: {
      /** 参考答案核心结论。 */
      summary: string;
      /** 必须观察的关键要点。 */
      keyPoints: string[];
      /** 对评分边界的简短解释。 */
      explanation: string;
    };
  };
}

/** 用于验收不同分数档位的正式 fixture。 */
export interface SingleCardReadyFixture<TOutput> {
  /** 模型应返回的结构化数据。 */
  output: TOutput;
  /** 客户端将在解析后确定性派生的数据。 */
  derived: SingleCardDerivedScore;
}
