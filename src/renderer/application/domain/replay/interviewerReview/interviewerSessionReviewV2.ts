// 面试官整轮评分 v2 的生产领域契约。
import type {
  ReviewCompleteness,
  ReviewDimensionId,
  ReviewScoreBand,
} from '../scoring';
import type { InterviewerSuggestedDecision } from './types';
import type { InterviewerReviewSafeError } from './types';

/** 整轮评分使用的完整五维分数。 */
export type InterviewerSessionDimensionScores = Record<
  ReviewDimensionId,
  number
>;

/** 单题未进入整轮确定性聚合的稳定原因。 */
export type InterviewerSessionCardExclusionReason =
  | 'stale'
  | 'incomplete'
  | 'legacy'
  | 'assessment_error'
  | 'unassessed';

/** 整轮聚合中所有单题快照共享的可展示字段。 */
interface InterviewerSessionCardSnapshotBase {
  /** 稳定卡片 ID，用于证据引用与图表联动。 */
  cardId: string;
  /** 面试中的稳定题目顺序。 */
  order: number;
  /** 图表和详情使用的简短题目标题。 */
  questionTitle: string;
  /** 单题 AI 洞察字段的原始完整度。 */
  sourceInsightCompleteness?: ReviewCompleteness;
  /** 单题评分的一句话结论。 */
  summary: string;
  /** 单题评分给出的下一步建议动作。 */
  decision: InterviewerSuggestedDecision;
  /** 当前题提供的岗位能力信号。 */
  competencySignals: Array<{
    /** 能力名称。 */
    competency: string;
    /** 当前证据方向。 */
    signal: 'positive' | 'mixed' | 'negative' | 'insufficient';
    /** 可核对的简短依据。 */
    evidence: string;
  }>;
  /** 当前题识别出的风险标签。 */
  riskFlags: string[];
}

/** 构建整轮结果前的一张单题聚合输入，禁止用零值伪造缺失评分。 */
export type InterviewerSessionCardAggregationInput =
  | (InterviewerSessionCardSnapshotBase & {
      /** 当前卡满足整轮 v2 聚合条件。 */
      included: true;
      /** 有效单题的完整五维分数。 */
      dimensions: InterviewerSessionDimensionScores;
      /** 单题已有的确定性总分；最终结果会按五维重新校验。 */
      totalScore?: number;
      /** 有效卡不得携带排除原因。 */
      exclusionReason?: never;
    })
  | (InterviewerSessionCardSnapshotBase & {
      /** 当前卡未进入整轮数值聚合。 */
      included: false;
      /** 未纳入聚合时的透明原因。 */
      exclusionReason: InterviewerSessionCardExclusionReason;
      /** 排除卡不得伪造五维分数。 */
      dimensions?: never;
      /** 排除卡不得伪造总分。 */
      totalScore?: never;
    });

/** 写入整轮 v2 结果的一张单题快照；有效卡一定具有确定性总分。 */
export type InterviewerSessionCardSnapshot =
  | (InterviewerSessionCardSnapshotBase & {
      /** 当前卡满足整轮 v2 聚合条件。 */
      included: true;
      /** 有效单题的完整五维分数。 */
      dimensions: InterviewerSessionDimensionScores;
      /** 单题固定权重确定性总分。 */
      totalScore: number;
      /** 有效卡不得携带排除原因。 */
      exclusionReason?: never;
    })
  | (InterviewerSessionCardSnapshotBase & {
      /** 当前卡未进入整轮数值聚合。 */
      included: false;
      /** 未纳入聚合时的透明原因。 */
      exclusionReason: InterviewerSessionCardExclusionReason;
      /** 排除卡不得伪造五维分数。 */
      dimensions?: never;
      /** 排除卡不得伪造总分。 */
      totalScore?: never;
    });

/** 单个维度跨有效题目的确定性分布统计。 */
export interface InterviewerSessionDimensionDistribution {
  /** 当前维度实际参与统计的题目数量。 */
  sampleCount: number;
  /** 样本数对应的统计解释边界。 */
  distributionQuality: 'insufficient' | 'limited' | 'usable';
  /** 与整轮聚合一致的算术平均分。 */
  average: number;
  /** 相邻秩插值得到的第 25 百分位。 */
  lowerQuartile: number;
  /** 相邻秩插值得到的第 75 百分位。 */
  upperQuartile: number;
  /** 本轮有效题目的最低分。 */
  minimum: number;
  /** 本轮有效题目的最高分。 */
  maximum: number;
  /** 当前维度跨有效题目的总体标准差。 */
  volatility: number;
}

/** 客户端从有效单题评分确定性生成的整轮聚合。 */
export interface InterviewerSessionAggregate {
  /** 固定五维评分规则版本。 */
  rubricVersion: 1;
  /** 会话全部卡片数量。 */
  totalCardCount: number;
  /** 实际纳入数值聚合的有效卡片数量。 */
  validCardCount: number;
  /** 有效卡片数除以总卡片数。 */
  coverageRatio: number;
  /** 单卡评分覆盖的确定性完整度。 */
  scoringCoverage: ReviewCompleteness;
  /** 纳入聚合的稳定卡片 ID。 */
  includedCardIds: string[];
  /** 被排除的稳定卡片 ID。 */
  excludedCardIds: string[];
  /** 五维跨有效卡片的算术平均值。 */
  dimensionAverages: InterviewerSessionDimensionScores;
  /** 五维对整轮综合分的实际加权贡献。 */
  contributions: InterviewerSessionDimensionScores;
  /** 固定权重加权得到的整轮综合分。 */
  overallScore: number;
  /** 综合分对应的稳定档位。 */
  scoreBand: ReviewScoreBand;
  /** 四类单题建议动作的有效卡片数量。 */
  decisionCounts: Record<InterviewerSuggestedDecision, number>;
}

/** AI 综合多张单题能力信号后形成的证据主题。 */
export interface InterviewerSessionCompetencyTheme {
  /** 主题稳定 ID，用于图表和详情联动。 */
  id: string;
  /** 面向用户的能力主题名称。 */
  name: string;
  /** 当前证据支持的稳定判断。 */
  verdict: 'strength' | 'mixed' | 'risk' | 'insufficient';
  /** 对跨题能力证据的简短结论。 */
  summary: string;
  /** 支撑正向判断的有效卡片 ID。 */
  supportingCardIds: string[];
  /** 支撑风险或保留意见的有效卡片 ID。 */
  concernCardIds: string[];
  /** 下一轮补齐当前能力证据的追问方向。 */
  nextProbe: string;
}

/** AI 从单题风险标签与证据中归纳的风险主题。 */
export interface InterviewerSessionRiskTheme {
  /** 风险主题稳定 ID。 */
  id: string;
  /** 风险主题名称。 */
  title: string;
  /** 风险对录用判断的定性严重度。 */
  severity: 'high' | 'medium' | 'low';
  /** 风险跨题表现的简短说明。 */
  summary: string;
  /** 能够核对该风险的有效卡片 ID。 */
  evidenceCardIds: string[];
  /** 下一轮验证或排除风险的方式。 */
  verification: string;
}

/** AI 基于整轮证据给出的录用建议，不拥有客户端数值。 */
export interface InterviewerSessionRecommendation {
  /** 录用建议枚举；证据不足时必须为 unknown。 */
  decision: 'strong_yes' | 'yes' | 'mixed' | 'no' | 'unknown';
  /** 当前建议是否使用了岗位上下文。 */
  basis?: 'job_context' | 'interview_evidence_only';
  /** 推荐结论的证据化理由。 */
  rationale: string;
  /** 支撑当前建议的有效卡片 ID。 */
  supportingCardIds: string[];
  /** 当前建议仍需保留的关键意见。 */
  reservations: string[];
}

/** AI 只解释聚合结果并给出决策证据，不重新评分。 */
export interface InterviewerSessionNarrative {
  /** 整场候选人表现与判断边界的总评。 */
  overallSummary: string;
  /** 跨题归纳的岗位能力证据主题。 */
  competencyThemes: InterviewerSessionCompetencyTheme[];
  /** 模型对跨题风险是否存在的显式判断；旧结果可能缺失。 */
  riskStatus?: 'identified' | 'none' | 'insufficient';
  /** 跨题归纳的主要风险主题。 */
  riskThemes: InterviewerSessionRiskTheme[];
  /** 当前证据支持的录用建议。 */
  recommendation: InterviewerSessionRecommendation;
}

/** 下一轮考察计划中的一个可执行目标。 */
export interface InterviewerNextRoundPlanItem {
  /** 稳定计划 ID。 */
  id: string;
  /** 越小越优先的执行顺序。 */
  priority: number;
  /** 下一轮要补齐的决策问题。 */
  objective: string;
  /** 可直接使用或改写的建议问题。 */
  suggestedQuestion: string;
  /** 支持正向判断时应观察到的证据。 */
  positiveSignal: string;
  /** 支持风险判断时应观察到的证据。 */
  riskSignal: string;
}

/** 整轮报告规范化时产生的非阻断质量告警。 */
export type InterviewerSessionReviewQualityWarning =
  | {
      /** AI 引用了未纳入聚合或不存在的卡片。 */
      code: 'invalid_evidence_reference';
      /** 被拒绝采用的稳定卡片 ID。 */
      cardId: string;
    }
  | {
      /** 有效题目数或覆盖率不足以支持推进建议。 */
      code: 'insufficient_decision_evidence';
    };

/** 客户端对整轮 AI 结果计算的质量信息。 */
export interface InterviewerSessionReviewQuality {
  /** AI 跨题解读状态；失败不影响客户端确定性报告。 */
  narrativeStatus: 'ready' | 'partial' | 'error';
  /** AI 解读失败时的安全错误，不得包含供应商原始正文。 */
  narrativeError?: InterviewerReviewSafeError;
  /** 纳入卡片的单题洞察字段累计完整度。 */
  sourceInsightCompleteness: ReviewCompleteness;
  /** 总评、能力、风险、建议和行动五个区块的实际完整度。 */
  narrativeCompleteness: ReviewCompleteness;
  /** 解析成功但被客户端拒绝采用的字段告警。 */
  warnings: InterviewerSessionReviewQualityWarning[];
}

/** 面试官整轮评分 v2 的规范化生产结果。 */
export interface InterviewerSessionReviewReadyContract {
  /** 整轮评分生产契约版本。 */
  contractVersion: 2;
  /** 决策报告主体。 */
  report: {
    /** 客户端确定性聚合结果。 */
    aggregate: InterviewerSessionAggregate;
    /** 全部单题评分快照，包含未纳入卡片。 */
    cards: InterviewerSessionCardSnapshot[];
    /** 五维跨题分布。 */
    dimensionDistributions: Record<
      ReviewDimensionId,
      InterviewerSessionDimensionDistribution
    >;
    /** AI 生成的证据解释和建议。 */
    narrative: InterviewerSessionNarrative;
    /** 客户端验证 AI 叙述后生成的完整度和告警。 */
    quality: InterviewerSessionReviewQuality;
  };
  /** 报告之后展示的下一轮考察计划。 */
  nextRoundPlan: InterviewerNextRoundPlanItem[];
}
