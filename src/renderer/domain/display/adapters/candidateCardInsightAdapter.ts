// 将面试者单卡 v2 metadata 适配为高保真视觉模型。

import type { CardReviewMetadata } from 'renderer/application/domain/replay/review';

/** 面试者单卡新版视觉消费的领域无关视图模型。 */
export interface ReplayCandidateCardInsightModel {
  /** 复用业务 ready/stale 状态，不在适配层创建第二套状态机。 */
  status: 'ready' | 'stale';
  /** 评分和诊断的部分结果；缺失字段保持缺失。 */
  review: {
    /** 模型对题目的理解与后续复习建议。 */
    context?: {
      /** 模型归纳的考察意图。 */
      intent?: string;
      /** 模型归纳的期望能力。 */
      expectedCapabilities?: string[];
      /** 模型建议的复习重点。 */
      reviewFocus?: string;
      /** 模型建议的复习优先级。 */
      priority?: 'high' | 'medium' | 'low';
    };
    /** 固定五维的部分分数、证据和诊断详情。 */
    dimensions: NonNullable<CardReviewMetadata['dimensions']>;
    /** 弱模型返回的全局兜底洞察；不归属于任何评分维度。 */
    globalDetail?: NonNullable<CardReviewMetadata['globalDetail']>;
    /** 全局总结与完整改写的部分结果。 */
    overall: NonNullable<CardReviewMetadata['overall']>;
  };
  /** 五维完整时由客户端生成的总分和本地化档位。 */
  derived?: {
    /** 客户端固定权重计算的单卡总分。 */
    totalScore: number;
    /** 面向用户的稳定档位文案。 */
    scoreBand: string;
  };
  /** 0 到 100 的合法评分维度完整度。 */
  scoringCompleteness: number;
  /** 0 到 100 的丰富诊断字段完整度。 */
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

/** 将 v2 单卡 metadata 适配到已验收视觉；v1 继续走旧展示。 */
export const mapReplayCardReviewToCandidateInsight = (
  /** 卡片持久化的单卡复盘 metadata。 */ review: Partial<CardReviewMetadata>
): ReplayCandidateCardInsightModel | undefined => {
  if (
    review.version !== 2 ||
    (review.status !== 'ready' && review.status !== 'stale')
  ) {
    return undefined;
  }
  const profile = review.scoreProfile;
  return {
    status: review.status,
    review: {
      context: {
        intent: review.intent,
        expectedCapabilities: review.expectedCapabilities,
        reviewFocus: review.reviewFocus,
        priority: review.priority,
      },
      dimensions: review.dimensions ?? {},
      ...(review.globalDetail ? { globalDetail: review.globalDetail } : {}),
      overall: review.overall ?? {},
    },
    ...(profile
      ? {
          derived: {
            totalScore: profile.totalScore,
            scoreBand: SCORE_BAND_LABELS[profile.scoreBand],
          },
        }
      : {}),
    scoringCompleteness: toCompletenessPercent(
      review.scoringCompleteness?.ratio
    ),
    insightCompleteness: toCompletenessPercent(
      review.insightCompleteness?.ratio
    ),
  };
};
