// 面试者整轮复盘 v2 的确定性分数、趋势与分布统计。

import { getReviewScoreBand, REVIEW_DIMENSION_DEFINITIONS } from '../scoring';
import type {
  CandidateSessionAggregate,
  CandidateSessionCardSnapshot,
  CandidateSessionDimensionScores,
  CandidateSessionStatistics,
} from './candidateSessionReviewV2';

const DIMENSION_IDS = REVIEW_DIMENSION_DEFINITIONS.map(item => item.id);

/** 计算非空数值集合的算术平均值并取整。 */
const calculateAverage = (/** 有限分值。 */ values: number[]): number =>
  Math.round(values.reduce((total, value) => total + value, 0) / values.length);

/** 计算总体标准差并取整。 */
const calculateVolatility = (/** 有限分值。 */ values: number[]): number => {
  const mean =
    values.reduce((total, value) => total + value, 0) / values.length;
  return Math.round(
    Math.sqrt(
      values.reduce((total, value) => total + (value - mean) ** 2, 0) /
        values.length
    )
  );
};

/** 使用相邻秩线性插值计算百分位。 */
const calculatePercentile = (
  /** 待统计的分值。 */ values: number[],
  /** 0–1 目标百分位。 */ percentile: number
): number => {
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * percentile;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lower = sorted[lowerIndex];
  const upper = sorted[upperIndex];
  if (lower === undefined || upper === undefined) {
    throw new Error('candidate_session_percentile_empty');
  }
  return Number((lower + (upper - lower) * (position - lowerIndex)).toFixed(2));
};

/** 根据样本数返回不夸大的分布质量。 */
const getDistributionQuality = (
  /** 当前实际样本数。 */ count: number
): 'insufficient' | 'limited' | 'usable' => {
  if (count <= 2) return 'insufficient';
  if (count <= 4) return 'limited';
  return 'usable';
};

/** 从单卡快照读取完整五维。 */
const readDimensions = (
  /** 已被判定为有效的单卡。 */ card: CandidateSessionCardSnapshot
): CandidateSessionDimensionScores => {
  if (
    !card.dimensions ||
    DIMENSION_IDS.some(id => typeof card.dimensions?.[id] !== 'number')
  ) {
    throw new Error(`candidate_session_dimensions_incomplete:${card.cardId}`);
  }
  return card.dimensions as CandidateSessionDimensionScores;
};

/** 从完整有效单卡确定性构建报告中的全部数值区域。 */
export const buildCandidateSessionStatistics = (
  /** 已按真实题序排序的全部单卡快照。 */ cards: CandidateSessionCardSnapshot[]
): {
  /** 整轮确定性聚合。 */
  aggregate: CandidateSessionAggregate;
  /** 图表使用的确定性统计。 */
  statistics: CandidateSessionStatistics;
} => {
  const includedCards = cards.filter(card => card.included);
  if (includedCards.length === 0) {
    throw new Error('candidate_session_requires_included_cards');
  }
  const dimensionsByCard = includedCards.map(readDimensions);
  const dimensionAverages = Object.fromEntries(
    DIMENSION_IDS.map(id => [
      id,
      calculateAverage(dimensionsByCard.map(dimensions => dimensions[id])),
    ])
  ) as CandidateSessionDimensionScores;
  const contributions = Object.fromEntries(
    REVIEW_DIMENSION_DEFINITIONS.map(definition => [
      definition.id,
      Number((dimensionAverages[definition.id] * definition.weight).toFixed(1)),
    ])
  ) as CandidateSessionDimensionScores;
  const overallScore = Math.round(
    Object.values(contributions).reduce((total, value) => total + value, 0)
  );
  const scoreTrend = includedCards.map(card => ({
    cardId: card.cardId,
    order: card.order,
    label: `第 ${card.order} 题`,
    value: card.totalScore ?? 0,
    dimensions: readDimensions(card),
  }));
  const scoreValues = scoreTrend.map(point => point.value);
  const firstScore = scoreValues[0];
  const lastScore = scoreValues.at(-1);
  if (firstScore === undefined || lastScore === undefined) {
    throw new Error('candidate_session_scores_empty');
  }
  const scoreBandCounts = { critical: 0, partial: 0, good: 0, strong: 0 };
  for (const score of scoreValues) {
    scoreBandCounts[getReviewScoreBand(score)] += 1;
  }
  const sortedDimensions = [...DIMENSION_IDS].sort(
    (left, right) => dimensionAverages[right] - dimensionAverages[left]
  );
  const strongestDimensionId = sortedDimensions[0];
  const weakestDimensionId = sortedDimensions.at(-1);
  if (!strongestDimensionId || !weakestDimensionId) {
    throw new Error('candidate_session_dimension_ranking_empty');
  }
  const halfIndex = Math.ceil(includedCards.length / 2);
  const dimensionDistributions = Object.fromEntries(
    DIMENSION_IDS.map(id => {
      const values = dimensionsByCard.map(dimensions => dimensions[id]);
      const minimum = Math.min(...values);
      const maximum = Math.max(...values);
      const minimumCard = includedCards[values.indexOf(minimum)];
      const maximumCard = includedCards[values.indexOf(maximum)];
      const firstHalfAverage = calculateAverage(values.slice(0, halfIndex));
      const secondHalfValues = values.slice(halfIndex);
      const secondHalfAverage = calculateAverage(
        secondHalfValues.length > 0 ? secondHalfValues : values
      );
      if (!minimumCard || !maximumCard) {
        throw new Error('candidate_session_extreme_card_missing');
      }
      return [
        id,
        {
          sampleCount: values.length,
          distributionQuality: getDistributionQuality(values.length),
          average: dimensionAverages[id],
          lowerQuartile: calculatePercentile(values, 0.25),
          upperQuartile: calculatePercentile(values, 0.75),
          minimum,
          maximum,
          minimumCardId: minimumCard.cardId,
          maximumCardId: maximumCard.cardId,
          firstHalfAverage,
          secondHalfAverage,
          change: secondHalfAverage - firstHalfAverage,
          volatility: calculateVolatility(values),
        },
      ];
    })
  ) as CandidateSessionStatistics['dimensionDistributions'];
  return {
    aggregate: {
      rubricVersion: 1,
      totalCardCount: cards.length,
      validCardCount: includedCards.length,
      coverageRatio: includedCards.length / cards.length,
      includedCardIds: includedCards.map(card => card.cardId),
      excludedCardIds: cards
        .filter(card => !card.included)
        .map(card => card.cardId),
      dimensionAverages,
      contributions,
      overallScore,
      scoreBand: getReviewScoreBand(overallScore),
    },
    statistics: {
      scoreTrend,
      improvementLeverage: REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
        dimensionId: definition.id,
        weight: definition.weight * 100,
        scoreGap: 100 - dimensionAverages[definition.id],
        opportunity: Number(
          (
            definition.weight *
            (100 - dimensionAverages[definition.id])
          ).toFixed(1)
        ),
        score: dimensionAverages[definition.id],
      })).sort((left, right) => right.opportunity - left.opportunity),
      scoreChange: lastScore - firstScore,
      scoreVolatility: calculateVolatility(scoreValues),
      dimensionVolatility: Object.fromEntries(
        DIMENSION_IDS.map(id => [
          id,
          calculateVolatility(
            dimensionsByCard.map(dimensions => dimensions[id])
          ),
        ])
      ) as CandidateSessionDimensionScores,
      dimensionDistributions,
      strongestDimensionId,
      weakestDimensionId,
      scoreBandCounts,
    },
  };
};
