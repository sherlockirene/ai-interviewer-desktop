/** 五维回答质量模型使用的稳定维度 ID。 */
export type ReviewDimensionId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

/** 单个固定维度的客户端评分定义。 */
export interface ReviewDimensionDefinition {
  /** 不随模型输出变化的维度 ID。 */
  id: ReviewDimensionId;
  /** 客户端计算总分时使用的固定权重。 */
  weight: number;
}

/** 模型提供的单维度部分输出。 */
export interface ReviewDimensionInput<TDetail = Record<string, unknown>> {
  /** 0 到 100 的原始维度分。 */
  score?: number;
  /** 支撑维度判断的简短可核对依据。 */
  evidence?: string;
  /** 模式专属的可选诊断详情。 */
  detail?: Partial<TDetail>;
}

/** 固定五维允许按字段缺失的模型输出。 */
export type ReviewDimensionsInput<TDetail = Record<string, unknown>> = Partial<
  Record<ReviewDimensionId, ReviewDimensionInput<TDetail>>
>;

/** 客户端生成的稳定分数档位。 */
export type ReviewScoreBand = 'critical' | 'partial' | 'good' | 'strong';

/** 评分或洞察字段完整度。 */
export interface ReviewCompleteness {
  /** 当前存在且合法的计数项。 */
  completed: number;
  /** 当前契约期望的计数项总数。 */
  expected: number;
  /** 0 到 1 的完整度比例。 */
  ratio: number;
}

/** 客户端校验并确定性计算后的完整五维评分档案。 */
export interface ReviewScoreProfile {
  /** 当前固定评分规则版本。 */
  rubricVersion: 1;
  /** 五个合法维度分；证据缺失时保持为空，不阻断确定性总分。 */
  dimensions: Record<ReviewDimensionId, { score: number; evidence?: string }>;
  /** 各维度对总分的实际加权贡献。 */
  contributions: Record<ReviewDimensionId, number>;
  /** 固定权重加权并四舍五入后的总分。 */
  totalScore: number;
  /** 由总分确定性映射的稳定档位。 */
  scoreBand: ReviewScoreBand;
}

/** 单维度的改进机会，用于排序而不改变总分。 */
export interface ReviewImprovementOpportunity {
  /** 对应的稳定维度 ID。 */
  dimensionId: ReviewDimensionId;
  /** 固定权重乘以当前失分比例后的机会值。 */
  opportunity: number;
}

/** 面试者维度或全局兜底使用的四类改进洞察。 */
export interface CandidateInsightDetail {
  /** 当前回答值得保留的表现。 */
  strength?: string;
  /** 当前回答的关键缺口。 */
  gap?: string;
  /** 下一次可执行的改进动作。 */
  improvementAction?: string;
  /** 当前回答的短改写示例。 */
  rewriteExample?: string;
}

/** 面试者洞察完整度计算所需的最小输入。 */
export interface CandidateInsightInput {
  /** 题目考察意图。 */
  intent?: string;
  /** 题目期望能力点。 */
  expectedCapabilities?: string[];
  /** 五维评分和面试者改进详情。 */
  dimensions?: ReviewDimensionsInput<CandidateInsightDetail>;
  /** 无法按五维拆分时保留的一份全局兜底洞察。 */
  globalDetail?: CandidateInsightDetail;
  /** 当前回答的全局总结和完整改写。 */
  overall?: {
    /** 一句话全局总结。 */
    summary?: string;
    /** 单自然段完整改写示例。 */
    fullRewriteExample?: string;
  };
  /** 后续复习重点。 */
  reviewFocus?: string;
  /** 当前卡片复盘优先级。 */
  priority?: 'high' | 'medium' | 'low';
}

/** 面试官单题评分在一个维度下的决策证据。 */
export interface InterviewerInsightDetail {
  /** 当前回答中可以确认的正向表现。 */
  positiveObservation?: string;
  /** 当前维度仍需核验的风险或缺口。 */
  concern?: string;
  /** 用于补齐关键证据的下一步追问。 */
  followUpProbe?: string;
  /** 解释当前分数为何成立的简短依据。 */
  scoreRationale?: string;
}

/** 面试官单题丰富洞察完整度计算所需的最小输入。 */
export interface InterviewerInsightInput {
  /** 固定五维评分和决策详情。 */
  dimensions?: ReviewDimensionsInput<InterviewerInsightDetail>;
  /** 当前回答的全局结论。 */
  summary?: string;
  /** 当前题能够支持的岗位能力定性信号。 */
  competencySignals?: Array<{
    /** 与题目和岗位上下文相关的能力名称。 */
    competency?: string;
    /** 正向、混合、负向或证据不足。 */
    signal?: string;
    /** 支撑信号方向的候选人回答依据。 */
    evidence?: string;
  }>;
  /** 当前题之后的建议动作。 */
  suggestedDecision?: string;
  /** 建议动作的证据化理由。 */
  decisionRationale?: string;
}

/** 客户端唯一的固定五维与权重定义。 */
export const REVIEW_DIMENSION_DEFINITIONS: readonly ReviewDimensionDefinition[] =
  [
    { id: 'relevance', weight: 0.15 },
    { id: 'reliability', weight: 0.3 },
    { id: 'coverage', weight: 0.2 },
    { id: 'substantiation', weight: 0.2 },
    { id: 'clarity', weight: 0.15 },
  ];

const hasText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/**
 * 将模型分数限制到合法区间并归一到最接近的 5 倍数。
 * @param score 模型返回的原始分数。
 */
export const normalizeReviewDimensionScore = (
  score: unknown
): number | undefined => {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return undefined;
  }
  return Math.round(Math.min(100, Math.max(0, score)) / 5) * 5;
};

/**
 * 根据客户端固定阈值返回分数档位。
 * @param score 已限制到 0 到 100 的分数。
 */
export const getReviewScoreBand = (score: number): ReviewScoreBand => {
  if (score >= 90) return 'strong';
  if (score >= 75) return 'good';
  if (score >= 60) return 'partial';
  return 'critical';
};

/**
 * 仅在五维均具有合法分数时创建确定性评分档案；证据完整度由洞察层独立表达。
 * @param dimensions 模型返回的固定五维部分输出。
 */
export const buildReviewScoreProfile = (
  dimensions: ReviewDimensionsInput
): ReviewScoreProfile | undefined => {
  const normalizedEntries = REVIEW_DIMENSION_DEFINITIONS.map(definition => {
    const dimension = dimensions[definition.id];
    const score = normalizeReviewDimensionScore(dimension?.score);
    const evidence = dimension?.evidence?.trim();
    return score === undefined
      ? undefined
      : ([
          definition.id,
          { score, ...(evidence ? { evidence } : {}) },
        ] as const);
  });
  if (normalizedEntries.some(entry => entry === undefined)) {
    return undefined;
  }
  const normalizedDimensions = Object.fromEntries(
    normalizedEntries as Array<
      readonly [ReviewDimensionId, { score: number; evidence?: string }]
    >
  ) as ReviewScoreProfile['dimensions'];
  const contributions = Object.fromEntries(
    REVIEW_DIMENSION_DEFINITIONS.map(definition => [
      definition.id,
      normalizedDimensions[definition.id].score * definition.weight,
    ])
  ) as ReviewScoreProfile['contributions'];
  const totalScore = Math.round(
    Object.values(contributions).reduce((total, value) => total + value, 0)
  );
  return {
    rubricVersion: 1,
    dimensions: normalizedDimensions,
    contributions,
    totalScore,
    scoreBand: getReviewScoreBand(totalScore),
  };
};

/**
 * 计算具有合法分数的维度占固定五维的比例；证据和诊断归入洞察完整度。
 * @param dimensions 模型返回的固定五维部分输出。
 */
export const calculateReviewScoringCompleteness = (
  dimensions: ReviewDimensionsInput
): ReviewCompleteness => {
  const completed = REVIEW_DIMENSION_DEFINITIONS.filter(definition => {
    const dimension = dimensions[definition.id];
    return normalizeReviewDimensionScore(dimension?.score) !== undefined;
  }).length;
  return { completed, expected: 5, ratio: completed / 5 };
};

/**
 * 按固定权重计算各维度改进机会并从高到低排序。
 * @param dimensions 模型返回的固定五维部分输出。
 */
export const calculateImprovementOpportunities = (
  dimensions: ReviewDimensionsInput
): ReviewImprovementOpportunity[] =>
  REVIEW_DIMENSION_DEFINITIONS.flatMap(definition => {
    const score = normalizeReviewDimensionScore(
      dimensions[definition.id]?.score
    );
    return score === undefined
      ? []
      : [
          {
            dimensionId: definition.id,
            opportunity: definition.weight * (100 - score),
          },
        ];
  }).sort((left, right) => right.opportunity - left.opportunity);

/**
 * 按 31 项正式契约计算面试者洞察完整度，不用默认文案补齐缺失项。
 * @param input 已解析的面试者单卡部分输出。
 */
export const calculateCandidateInsightCompleteness = (
  input: CandidateInsightInput
): ReviewCompleteness => {
  let completed = 0;
  completed += hasText(input.intent) ? 1 : 0;
  completed += (input.expectedCapabilities?.length ?? 0) > 0 ? 1 : 0;
  completed += REVIEW_DIMENSION_DEFINITIONS.filter(definition =>
    hasText(input.dimensions?.[definition.id]?.evidence)
  ).length;
  const detailFields: Array<keyof CandidateInsightDetail> = [
    'strength',
    'gap',
    'improvementAction',
    'rewriteExample',
  ];
  for (const field of detailFields) {
    const dimensionCompleted = REVIEW_DIMENSION_DEFINITIONS.filter(
      definition => {
        const dimension = input.dimensions?.[definition.id];
        if (hasText(dimension?.detail?.[field])) {
          return true;
        }
        if (
          field === 'strength' ||
          getReviewScoreBand(dimension?.score ?? 0) !== 'strong' ||
          !hasText(dimension?.evidence) ||
          !hasText(dimension?.detail?.strength)
        ) {
          return false;
        }
        return !(['gap', 'improvementAction', 'rewriteExample'] as const).some(
          improvementField => hasText(dimension?.detail?.[improvementField])
        );
      }
    ).length;
    completed += dimensionCompleted;
    completed +=
      dimensionCompleted < REVIEW_DIMENSION_DEFINITIONS.length &&
      hasText(input.globalDetail?.[field])
        ? 1
        : 0;
  }
  completed += hasText(input.overall?.summary) ? 1 : 0;
  completed += hasText(input.overall?.fullRewriteExample) ? 1 : 0;
  completed += hasText(input.reviewFocus) ? 1 : 0;
  completed += input.priority !== undefined ? 1 : 0;
  return { completed, expected: 31, ratio: completed / 31 };
};

/**
 * 按 29 项正式契约计算面试官单题洞察完整度，缺失字段不使用默认文案补齐。
 * @param input 已解析的面试官单题部分输出。
 */
export const calculateInterviewerInsightCompleteness = (
  input: InterviewerInsightInput
): ReviewCompleteness => {
  let completed = 0;
  const detailFields: Array<keyof InterviewerInsightDetail> = [
    'positiveObservation',
    'concern',
    'followUpProbe',
    'scoreRationale',
  ];
  for (const definition of REVIEW_DIMENSION_DEFINITIONS) {
    const dimension = input.dimensions?.[definition.id];
    completed += hasText(dimension?.evidence) ? 1 : 0;
    const excellentWithoutFollowUp =
      getReviewScoreBand(dimension?.score ?? 0) === 'strong' &&
      hasText(dimension?.evidence) &&
      hasText(dimension?.detail?.positiveObservation) &&
      hasText(dimension?.detail?.scoreRationale) &&
      !hasText(dimension?.detail?.concern) &&
      !hasText(dimension?.detail?.followUpProbe);
    for (const field of detailFields) {
      completed +=
        hasText(dimension?.detail?.[field]) ||
        (excellentWithoutFollowUp &&
          (field === 'concern' || field === 'followUpProbe'))
          ? 1
          : 0;
    }
  }
  completed += hasText(input.summary) ? 1 : 0;
  completed +=
    (input.competencySignals?.some(
      signal =>
        hasText(signal.competency) &&
        hasText(signal.signal) &&
        hasText(signal.evidence)
    ) ?? false)
      ? 1
      : 0;
  completed += hasText(input.suggestedDecision) ? 1 : 0;
  completed += hasText(input.decisionRationale) ? 1 : 0;
  return { completed, expected: 29, ratio: completed / 29 };
};
