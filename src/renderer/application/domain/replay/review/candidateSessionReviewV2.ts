// 面试者整轮复盘 v2 的生产领域契约。

import type {
  ReviewCompleteness,
  ReviewDimensionId,
  ReviewScoreBand,
} from '../scoring';
import type { ReviewPriority, ReviewSafeError } from './types';

/** 整轮报告使用的完整五维分数。 */
export type CandidateSessionDimensionScores = Record<ReviewDimensionId, number>;

/** 单卡未进入整轮数值聚合的稳定原因。 */
export type CandidateSessionCardExclusionReason =
  | 'stale'
  | 'incomplete'
  | 'legacy'
  | 'review_error'
  | 'unreviewed'
  | 'no_candidate_answer'
  | 'rubric_mismatch';

/** 客户端从单卡复盘构造的整轮快照。 */
export interface CandidateSessionCardSnapshot {
  /** 稳定卡片 ID。 */
  cardId: string;
  /** 面试中的稳定题序。 */
  order: number;
  /** 图表和详情使用的题目文本。 */
  questionTitle: string;
  /** 当前卡是否进入数值聚合。 */
  included: boolean;
  /** 未纳入聚合的稳定原因。 */
  exclusionReason?: CandidateSessionCardExclusionReason;
  /** 有效单卡的完整五维分数。 */
  dimensions?: Partial<CandidateSessionDimensionScores>;
  /** 客户端确定性单卡总分。 */
  totalScore?: number;
  /** 复用单卡复盘的一句话总结。 */
  summary: string;
  /** 按确定性规则选择的主要优势。 */
  strength: string;
  /** 按改进杠杆选择的主要缺口。 */
  gap: string;
  /** 单卡已有复习重点。 */
  reviewFocus: string;
  /** 单卡已有复习优先级。 */
  priority: ReviewPriority;
  /** 单卡丰富洞察完整度。 */
  sourceInsightCompleteness?: ReviewCompleteness;
}

/** 客户端确定性计算的整轮聚合。 */
export interface CandidateSessionAggregate {
  /** 固定评分规则版本。 */
  rubricVersion: 1;
  /** 会话全部卡片数。 */
  totalCardCount: number;
  /** 纳入数值聚合的有效卡片数。 */
  validCardCount: number;
  /** 有效卡片数除以全部卡片数。 */
  coverageRatio: number;
  /** 纳入聚合的真实卡片 ID。 */
  includedCardIds: string[];
  /** 未纳入聚合的真实卡片 ID。 */
  excludedCardIds: string[];
  /** 五维跨有效卡片算术平均值。 */
  dimensionAverages: CandidateSessionDimensionScores;
  /** 五维对整轮总分的固定权重贡献。 */
  contributions: CandidateSessionDimensionScores;
  /** 固定权重生成的整轮综合分。 */
  overallScore: number;
  /** 综合分对应的稳定档位。 */
  scoreBand: ReviewScoreBand;
}

/** 按真实题序展示的一道题趋势点。 */
export interface CandidateSessionTrendPoint {
  /** 对应真实卡片 ID。 */
  cardId: string;
  /** 面试中的稳定题序。 */
  order: number;
  /** 图表使用的稳定短标签。 */
  label: string;
  /** 客户端确定性单卡总分。 */
  value: number;
  /** 当前题完整五维分数。 */
  dimensions: CandidateSessionDimensionScores;
}

/** 固定维度的改进杠杆。 */
export interface CandidateSessionLeverageItem {
  /** 固定五维 ID。 */
  dimensionId: ReviewDimensionId;
  /** 固定权重百分数。 */
  weight: number;
  /** 当前均分距离满分的缺口。 */
  scoreGap: number;
  /** 权重乘以分数缺口后的理论机会。 */
  opportunity: number;
  /** 当前维度整轮均分。 */
  score: number;
}

/** 一个维度在本轮有效题目中的确定性分布。 */
export interface CandidateSessionDimensionDistribution {
  /** 实际参与统计的题目数。 */
  sampleCount: number;
  /** 小样本边界提示。 */
  distributionQuality: 'insufficient' | 'limited' | 'usable';
  /** 跨题算术平均分。 */
  average: number;
  /** 第 25 百分位。 */
  lowerQuartile: number;
  /** 第 75 百分位。 */
  upperQuartile: number;
  /** 本轮最低分。 */
  minimum: number;
  /** 本轮最高分。 */
  maximum: number;
  /** 最低分来源卡片 ID。 */
  minimumCardId: string;
  /** 最高分来源卡片 ID。 */
  maximumCardId: string;
  /** 前半轮有效题均分。 */
  firstHalfAverage: number;
  /** 后半轮有效题均分。 */
  secondHalfAverage: number;
  /** 后半轮减前半轮的本轮变化。 */
  change: number;
  /** 跨题总体标准差。 */
  volatility: number;
}

/** 客户端确定性派生的图表统计。 */
export interface CandidateSessionStatistics {
  /** 有效单卡的逐题趋势。 */
  scoreTrend: CandidateSessionTrendPoint[];
  /** 按理论机会降序排列的五维杠杆。 */
  improvementLeverage: CandidateSessionLeverageItem[];
  /** 最后一题与第一题总分差。 */
  scoreChange: number;
  /** 有效单卡总分总体标准差。 */
  scoreVolatility: number;
  /** 五维各自的跨题总体标准差。 */
  dimensionVolatility: CandidateSessionDimensionScores;
  /** 五维各自的分布与前后变化。 */
  dimensionDistributions: Record<
    ReviewDimensionId,
    CandidateSessionDimensionDistribution
  >;
  /** 整轮均分最高维度。 */
  strongestDimensionId: ReviewDimensionId;
  /** 整轮均分最低维度。 */
  weakestDimensionId: ReviewDimensionId;
  /** 四个客户端稳定分档下的有效题目数量。 */
  scoreBandCounts: Record<ReviewScoreBand, number>;
}

/** 一条可回溯到单题的 AI 代表证据。 */
export interface CandidateSessionEvidence {
  /** 真实卡片 ID；AI 传输阶段使用短编号并在客户端映射。 */
  cardId: string;
  /** 可供用户核对的简短证据。 */
  evidence: string;
}

/** AI 对一个固定维度的跨题解释。 */
export interface CandidateSessionDimensionInsight {
  /** 当前维度总体判断。 */
  summary: string;
  /** 来自有效单卡的代表证据。 */
  representativeEvidence: CandidateSessionEvidence[];
  /** 多题反复出现的主要缺口。 */
  recurringGap: string;
  /** 下一次回答可直接执行的动作。 */
  nextAction: string;
}

/** AI 只负责解释客户端结果，不拥有数值。 */
export interface CandidateSessionNarrative {
  /** 整轮表现总评。 */
  overallSummary: string;
  /** 对本轮逐题变化和波动的边界解释。 */
  trendExplanation: string;
  /** 多题稳定出现的优势。 */
  stableStrengths: string[];
  /** 模型是否识别到跨题重复缺口；旧结果可能缺失。 */
  recurringGapStatus?: 'identified' | 'none' | 'insufficient';
  /** 多题反复出现的系统性缺口。 */
  recurringGaps: string[];
  /** 弱模型允许只返回部分维度。 */
  dimensionInsights: Partial<
    Record<ReviewDimensionId, CandidateSessionDimensionInsight>
  >;
}

/** 当前阶段只展示、不执行的一段复习计划。 */
export interface CandidateSessionStudyPhase {
  /** 稳定阶段序号。 */
  order: number;
  /** 阶段名称。 */
  title: string;
  /** 本阶段核心目标。 */
  objective: string;
  /** 用户可直接执行的动作。 */
  actions: string[];
  /** 本阶段引用的真实卡片 ID。 */
  relatedCardIds: string[];
  /** 可观察的完成标准。 */
  successCriteria: string;
}

/** 报告之后展示的轻量复习计划。 */
export interface CandidateSessionStudyPlan {
  /** 客户端校验并排序的优先复习卡片。 */
  priorityCards: Array<{
    /** 对应真实卡片 ID。 */
    cardId: string;
    /** 当前卡优先复习的原因。 */
    reason: string;
    /** 建议先补齐的内容。 */
    reviewFocus: string;
    /** 稳定复习优先级。 */
    priority: ReviewPriority;
  }>;
  /** AI 生成并由客户端校验引用的复习阶段。 */
  phases: CandidateSessionStudyPhase[];
}

/** 整轮报告的质量告警。 */
export type CandidateSessionQualityWarning =
  | { code: 'invalid_evidence_reference'; evidenceId: string }
  | { code: 'invalid_study_reference'; evidenceId: string }
  | { code: 'provider_output_truncated' }
  | { code: 'insufficient_distribution_sample' };

/** 面试者整轮复盘 Ready 生产契约。 */
export interface CandidateSessionReviewReadyContract {
  /** 当前正式契约版本。 */
  contractVersion: 2;
  /** 图表主导的整轮报告。 */
  report: {
    /** 客户端确定性聚合。 */
    aggregate: CandidateSessionAggregate;
    /** 全部单卡快照。 */
    cards: CandidateSessionCardSnapshot[];
    /** 客户端确定性统计。 */
    statistics: CandidateSessionStatistics;
    /** AI 跨题解释。 */
    narrative: CandidateSessionNarrative;
    /** 来源和 AI 输出完整度。 */
    quality: {
      /** AI 跨题解读状态；不影响客户端确定性图表是否可读。 */
      narrativeStatus: 'ready' | 'partial' | 'error';
      /** AI 解读失败时的安全错误；不得包含供应商原文。 */
      narrativeError?: ReviewSafeError;
      /** 纳入单卡的丰富洞察完整度。 */
      sourceInsightCompleteness: ReviewCompleteness;
      /** AI 整轮解释字段完整度。 */
      narrativeCompleteness: ReviewCompleteness;
      /** 引用和样本质量告警。 */
      warnings: CandidateSessionQualityWarning[];
    };
  };
  /** 当前轻量复习计划。 */
  studyPlan: CandidateSessionStudyPlan;
}
