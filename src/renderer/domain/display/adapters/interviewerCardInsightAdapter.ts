// 将面试官单题 v2 metadata 适配为高保真视觉模型。

import type {
  InterviewerAssessmentMetadata,
  InterviewerAssessmentResult,
} from 'renderer/application/domain/replay/interviewerReview/types';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';

/** 新版面试官单题视觉消费的稳定数据，不创建第二套业务状态机。 */
export interface InterviewerCardAssessmentInsightModel {
  /** 复用持久化的 ready 或 stale 状态。 */
  status: 'ready' | 'stale';
  /** 模型实际返回的部分五维、能力信号和决策。 */
  assessment: {
    /** 缺失维度保持缺失，合法分数由客户端归一化。 */
    dimensions: Partial<
      Record<
        (typeof REVIEW_DIMENSION_DEFINITIONS)[number]['id'],
        {
          score: number;
          evidence: string;
          detail: {
            positiveObservation: string;
            concern: string;
            followUpProbe: string;
            scoreRationale: string;
          };
        }
      >
    >;
    /** 当前回答的简短全局结论。 */
    summary: string;
    /** 当前题能够支持的能力定性信号。 */
    competencySignals: NonNullable<
      InterviewerAssessmentResult['competencySignals']
    >;
    /** 需要后续核验的风险。 */
    riskFlags: string[];
    /** 当前题之后的建议动作。 */
    suggestedDecision: InterviewerAssessmentResult['suggestedDecision'];
    /** 建议动作的证据化理由。 */
    decisionRationale: string;
  };
  /** 客户端固定权重派生的总分和档位。 */
  derived: { totalScore?: number; scoreBand: string };
  /** 0 到 100 的合法评分维度完整度。 */
  scoringCompleteness: number;
  /** 0 到 100 的丰富评分洞察完整度。 */
  insightCompleteness: number;
}

const SCORE_BAND_LABELS = {
  critical: '存在关键缺口',
  good: '表现良好',
  partial: '部分命中',
  strong: '表现扎实',
} as const;

const toCompletenessPercent = (/** 原始完整度比例。 */ ratio?: number) =>
  Math.round(Math.max(0, Math.min(1, ratio ?? 0)) * 100);

/** 将 v2 单题评分 metadata 适配到已验收视觉；旧评分走通用展示。 */
export const mapInterviewerAssessmentToInsight = (
  /** 卡片持久化的单题评分 metadata。 */ metadata: InterviewerAssessmentMetadata
): InterviewerCardAssessmentInsightModel | undefined => {
  if (
    metadata.version !== 2 ||
    (metadata.status !== 'ready' && metadata.status !== 'stale') ||
    !metadata.result
  ) {
    return undefined;
  }
  const dimensions: InterviewerCardAssessmentInsightModel['assessment']['dimensions'] =
    {};
  for (const definition of REVIEW_DIMENSION_DEFINITIONS) {
    const source = metadata.result.dimensions?.[definition.id];
    if (typeof source?.score !== 'number') continue;
    dimensions[definition.id] = {
      score: source.score,
      evidence: source.evidence?.trim() ?? '',
      detail: {
        positiveObservation: source.detail?.positiveObservation?.trim() ?? '',
        concern: source.detail?.concern?.trim() ?? '',
        followUpProbe: source.detail?.followUpProbe?.trim() ?? '',
        scoreRationale: source.detail?.scoreRationale?.trim() ?? '',
      },
    };
  }
  const scoreBand = metadata.scoreProfile?.scoreBand;
  return {
    status: metadata.status,
    assessment: {
      dimensions,
      summary: metadata.result.summary,
      competencySignals: metadata.result.competencySignals ?? [],
      riskFlags: metadata.result.riskFlags,
      suggestedDecision: metadata.result.suggestedDecision,
      decisionRationale: metadata.result.decisionRationale ?? '',
    },
    derived: {
      ...(metadata.scoreProfile
        ? { totalScore: metadata.scoreProfile.totalScore }
        : {}),
      scoreBand: scoreBand ? SCORE_BAND_LABELS[scoreBand] : '评分不完整',
    },
    scoringCompleteness: toCompletenessPercent(
      metadata.scoringCompleteness?.ratio
    ),
    insightCompleteness: toCompletenessPercent(
      metadata.insightCompleteness?.ratio
    ),
  };
};
