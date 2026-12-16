// 面试者整轮复盘 Ready Story 的生产级数据与客户端确定性派生。

import {
  REVIEW_DIMENSION_DEFINITIONS,
  type ReviewScoreBand,
  getReviewScoreBand,
} from 'renderer/application/domain/replay/scoring';
import type {
  CandidateSessionCardSnapshot,
  CandidateSessionDimensionScores,
  CandidateSessionNarrative,
  CandidateSessionReviewReadyContract,
  CandidateSessionStudyPlan,
} from './candidateSessionReviewReadyContracts';

const DIMENSION_IDS = REVIEW_DIMENSION_DEFINITIONS.map(
  definition => definition.id
);

const calculateAverage = (values: number[]): number =>
  Math.round(values.reduce((total, value) => total + value, 0) / values.length);

const calculateVolatility = (values: number[]): number => {
  const mean =
    values.reduce((total, value) => total + value, 0) / values.length;
  return Math.round(
    Math.sqrt(
      values.reduce((total, value) => total + (value - mean) ** 2, 0) /
        values.length
    )
  );
};

/** 使用相邻秩线性插值计算百分位，避免小样本直接跳档。 */
const calculatePercentile = (
  /** 待统计的有限分值。 */ values: number[],
  /** 0–1 的目标百分位。 */ percentile: number
): number => {
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * percentile;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lower = sorted[lowerIndex];
  const upper = sorted[upperIndex];
  if (lower === undefined || upper === undefined) {
    throw new Error('candidate_session_fixture_percentile_empty');
  }
  return Number((lower + (upper - lower) * (position - lowerIndex)).toFixed(2));
};

const readCompleteDimensions = (
  /** 必须满足五维完整性的有效卡片。 */ card: CandidateSessionCardSnapshot
): CandidateSessionDimensionScores => {
  const dimensions = card.dimensions;
  if (
    !dimensions ||
    DIMENSION_IDS.some(id => typeof dimensions[id] !== 'number')
  ) {
    throw new Error(
      `candidate_session_fixture_dimensions_incomplete:${card.cardId}`
    );
  }
  return dimensions as CandidateSessionDimensionScores;
};

const calculateTotalScore = (
  /** 单张有效卡的完整五维分数。 */ dimensions: CandidateSessionDimensionScores
): number =>
  Math.round(
    REVIEW_DIMENSION_DEFINITIONS.reduce(
      (total, definition) =>
        total + dimensions[definition.id] * definition.weight,
      0
    )
  );

/** 从单卡快照与解释文本构造互相一致的 Ready 视觉契约。 */
export const buildCandidateSessionReviewReadyFixture = (input: {
  /** 会话全部卡片快照。 */
  cards: CandidateSessionCardSnapshot[];
  /** 未来由 AI 生成的解释文本。 */
  narrative: CandidateSessionNarrative;
  /** 未来由 AI 生成的轻量复习计划。 */
  studyPlan: CandidateSessionStudyPlan;
}): CandidateSessionReviewReadyContract => {
  const cards = [...input.cards].sort(
    (left, right) => left.order - right.order
  );
  const includedCards = cards.filter(card => card.included);
  if (includedCards.length === 0) {
    throw new Error('candidate_session_fixture_requires_included_cards');
  }
  const dimensionsByCard = includedCards.map(readCompleteDimensions);
  const dimensionAverages = Object.fromEntries(
    DIMENSION_IDS.map(id => [
      id,
      calculateAverage(dimensionsByCard.map(dimensions => dimensions[id])),
    ])
  ) as CandidateSessionDimensionScores;
  const contributions = Object.fromEntries(
    REVIEW_DIMENSION_DEFINITIONS.map(definition => [
      definition.id,
      dimensionAverages[definition.id] * definition.weight,
    ])
  ) as CandidateSessionDimensionScores;
  const overallScore = Math.round(
    Object.values(contributions).reduce((total, value) => total + value, 0)
  );
  const scoreTrend = includedCards.map(card => {
    const dimensions = readCompleteDimensions(card);
    return {
      cardId: card.cardId,
      order: card.order,
      label: `第 ${card.order} 题`,
      value: calculateTotalScore(dimensions),
      dimensions,
    };
  });
  const scoreValues = scoreTrend.map(point => point.value);
  const scoreBandCounts: Record<ReviewScoreBand, number> = {
    critical: 0,
    partial: 0,
    good: 0,
    strong: 0,
  };
  for (const score of scoreValues)
    scoreBandCounts[getReviewScoreBand(score)] += 1;
  const sortedDimensions = [...DIMENSION_IDS].sort(
    (left, right) => dimensionAverages[right] - dimensionAverages[left]
  );
  const firstScore = scoreValues[0];
  const lastScore = scoreValues.at(-1);
  const strongestDimensionId = sortedDimensions[0];
  const weakestDimensionId = sortedDimensions.at(-1);
  if (
    firstScore === undefined ||
    lastScore === undefined ||
    strongestDimensionId === undefined ||
    weakestDimensionId === undefined
  ) {
    throw new Error('candidate_session_fixture_statistics_incomplete');
  }
  const halfIndex = Math.ceil(includedCards.length / 2);
  const dimensionDistributions = Object.fromEntries(
    DIMENSION_IDS.map(id => {
      const values = dimensionsByCard.map(dimensions => dimensions[id]);
      const minimum = Math.min(...values);
      const maximum = Math.max(...values);
      const minimumIndex = values.indexOf(minimum);
      const maximumIndex = values.indexOf(maximum);
      const minimumCard = includedCards[minimumIndex];
      const maximumCard = includedCards[maximumIndex];
      const firstHalfAverage = calculateAverage(values.slice(0, halfIndex));
      const secondHalfAverage = calculateAverage(values.slice(halfIndex));
      if (!minimumCard || !maximumCard) {
        throw new Error('candidate_session_fixture_distribution_card_missing');
      }
      return [
        id,
        {
          sampleCount: values.length,
          distributionQuality:
            values.length <= 2
              ? 'insufficient'
              : values.length <= 4
                ? 'limited'
                : 'usable',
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
  ) as CandidateSessionReviewReadyContract['report']['statistics']['dimensionDistributions'];

  return {
    contractVersion: 2,
    report: {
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
      cards,
      statistics: {
        scoreTrend,
        improvementLeverage: REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
          dimensionId: definition.id,
          weight: definition.weight * 100,
          scoreGap: 100 - dimensionAverages[definition.id],
          opportunity:
            definition.weight * (100 - dimensionAverages[definition.id]),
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
        scoreBandCounts,
        strongestDimensionId,
        weakestDimensionId,
      },
      narrative: input.narrative,
      quality: {
        narrativeStatus: 'ready',
        sourceInsightCompleteness: { completed: 0, expected: 0, ratio: 0 },
        narrativeCompleteness: { completed: 6, expected: 6, ratio: 1 },
        warnings: [],
      },
    },
    studyPlan: input.studyPlan,
  };
};

const cards: CandidateSessionCardSnapshot[] = [
  {
    cardId: 'card-1',
    order: 1,
    questionTitle: '缓存一致性设计',
    included: true,
    dimensions: {
      relevance: 65,
      reliability: 65,
      coverage: 55,
      substantiation: 55,
      clarity: 70,
    },
    summary: '能够说明缓存用途，但一致性边界和验证证据不足。',
    strength: '快速识别了缓存的性能目标。',
    gap: '没有说明失效、回源和一致性取舍。',
    reviewFocus: '补齐一致性边界与可观察指标。',
    priority: 'high',
  },
  {
    cardId: 'card-2',
    order: 2,
    questionTitle: '跨团队冲突处理',
    included: true,
    dimensions: {
      relevance: 75,
      reliability: 75,
      coverage: 65,
      substantiation: 65,
      clarity: 80,
    },
    summary: '结构清楚，但真实行动和结果证据偏少。',
    strength: '能围绕冲突目标组织回答。',
    gap: '缺少个人行动与量化结果。',
    reviewFocus: '用 STAR 补齐行动和结果。',
    priority: 'high',
  },
  {
    cardId: 'card-3',
    order: 3,
    questionTitle: '需求优先级判断',
    included: true,
    dimensions: {
      relevance: 80,
      reliability: 75,
      coverage: 70,
      substantiation: 65,
      clarity: 85,
    },
    summary: '判断框架可用，证据链仍可加强。',
    strength: '先澄清目标再比较收益与成本。',
    gap: '没有展示实际指标如何改变判断。',
    reviewFocus: '补充指标、取舍和复盘。',
    priority: 'medium',
  },
  {
    cardId: 'card-4',
    order: 4,
    questionTitle: '线上故障复盘',
    included: true,
    dimensions: {
      relevance: 70,
      reliability: 70,
      coverage: 60,
      substantiation: 60,
      clarity: 75,
    },
    summary: '能描述处理过程，但根因证据和长期动作不足。',
    strength: '处理顺序基本合理。',
    gap: '根因、验证和防复发措施没有闭环。',
    reviewFocus: '按发现、止损、根因、验证、预防复述。',
    priority: 'high',
  },
  {
    cardId: 'card-5',
    order: 5,
    questionTitle: '方案取舍沟通',
    included: true,
    dimensions: {
      relevance: 85,
      reliability: 80,
      coverage: 75,
      substantiation: 70,
      clarity: 90,
    },
    summary: '表达紧凑，能够说明主要取舍。',
    strength: '结论、依据和边界较完整。',
    gap: '缺少结果数据验证方案效果。',
    reviewFocus: '补充上线前后指标。',
    priority: 'medium',
  },
  {
    cardId: 'card-6',
    order: 6,
    questionTitle: '临时追问记录',
    included: false,
    exclusionReason: 'stale',
    dimensions: { relevance: 70 },
    summary: '单卡复盘已过期，不纳入整轮数值。',
    strength: '',
    gap: '',
    reviewFocus: '重新生成单卡复盘后再纳入。',
    priority: 'low',
  },
  {
    cardId: 'card-7',
    order: 7,
    questionTitle: '复杂项目推进',
    included: true,
    dimensions: {
      relevance: 80,
      reliability: 75,
      coverage: 70,
      substantiation: 70,
      clarity: 85,
    },
    summary: '主线明确，但风险与结果证据仍有限。',
    strength: '能拆分阶段和责任。',
    gap: '风险触发条件和量化结果不足。',
    reviewFocus: '加入风险阈值和结果指标。',
    priority: 'medium',
  },
  {
    cardId: 'card-8',
    order: 8,
    questionTitle: '客户异议回应',
    included: true,
    dimensions: {
      relevance: 95,
      reliability: 90,
      coverage: 90,
      substantiation: 85,
      clarity: 95,
    },
    summary: '结论明确，证据和边界完整。',
    strength: '能够复述诉求并用事实回应异议。',
    gap: '可以进一步说明长期跟踪机制。',
    reviewFocus: '保留当前结构并补充长期验证。',
    priority: 'low',
  },
  {
    cardId: 'card-9',
    order: 9,
    questionTitle: '个人复盘与成长',
    included: true,
    dimensions: {
      relevance: 85,
      reliability: 80,
      coverage: 75,
      substantiation: 70,
      clarity: 85,
    },
    summary: '反思方向清楚，但前后变化仍缺少数据。',
    strength: '能够主动识别方法上的不足。',
    gap: '没有用前后指标证明改进有效。',
    reviewFocus: '补充基线、动作和变化数据。',
    priority: 'medium',
  },
];

const narrative: CandidateSessionNarrative = {
  overallSummary:
    '本轮回答质量从关键证据不足逐步提升到结构完整、边界清楚，切题度和表达清晰度较稳定；可靠性与说服力仍会因缺少验证指标、风险阈值和结果数据而波动。',
  trendExplanation:
    '后半程多数题目进入良好档位，第八题表现扎实；第四题出现明显回落，说明故障复盘类问题仍容易遗漏根因验证和长期预防。题目主题不同，因此这里只表示本轮回答质量变化，不等同于长期成长。',
  stableStrengths: [
    '能够直接回应问题核心并快速给出结论',
    '表达结构清楚，复杂内容仍能保持可跟随性',
  ],
  recurringGaps: [
    '结果、指标和第三方反馈不足，削弱回答说服力',
    '风险阈值、异常边界和验证闭环出现不稳定',
  ],
  dimensionInsights: {
    relevance: {
      summary: '多数回答能够围绕题目核心展开。',
      representativeEvidence: [
        {
          cardId: 'card-3',
          evidence: '需求优先级回答直接围绕收益、成本和目标展开。',
        },
        {
          cardId: 'card-8',
          evidence: '客户异议回答持续围绕对方诉求和事实证据。',
        },
      ],
      recurringGap: '少数复杂题会被处理过程带偏。',
      nextAction: '开头先用一句话复述问题和结论。',
    },
    reliability: {
      summary: '方案方向基本可信，但验证与风险条件不够稳定。',
      representativeEvidence: [
        { cardId: 'card-1', evidence: '缓存方案没有交代失效和回源条件。' },
        { cardId: 'card-8', evidence: '异议回应同时说明事实依据和适用边界。' },
      ],
      recurringGap: '缺少失败条件、验证方式和回滚动作。',
      nextAction: '每个方案至少补充一个验证指标和一个失败处理。',
    },
    coverage: {
      summary: '常能覆盖背景与行动，结果和复盘更容易缺失。',
      representativeEvidence: [
        { cardId: 'card-2', evidence: '跨团队案例没有完整呈现结果与反思。' },
        { cardId: 'card-4', evidence: '故障处理缺少防复发闭环。' },
      ],
      recurringGap: '回答结束前没有检查结果、边界和复盘。',
      nextAction: '用“结论—行动—结果—边界”四项检查回答完整性。',
    },
    substantiation: {
      summary: '真实指标和结果证据是全轮最常见短板。',
      representativeEvidence: [
        { cardId: 'card-5', evidence: '方案取舍清楚，但没有上线前后指标。' },
        { cardId: 'card-9', evidence: '成长反思缺少基线和变化数据。' },
      ],
      recurringGap: '常用原则或过程代替可核对证据。',
      nextAction: '为每个关键判断补充数字、事实或他人反馈。',
    },
    clarity: {
      summary: '表达清楚，是本轮最稳定的优势之一。',
      representativeEvidence: [
        { cardId: 'card-5', evidence: '方案取舍结论和依据组织紧凑。' },
        { cardId: 'card-8', evidence: '复杂异议仍保持清晰主线。' },
      ],
      recurringGap: '低分题中背景偶尔挤占核心结论。',
      nextAction: '优先说结论，再补必要背景和证据。',
    },
  },
};

const studyPlan: CandidateSessionStudyPlan = {
  priorityCards: [
    {
      cardId: 'card-4',
      reason: '总分较低且暴露完整度、可靠性双重缺口。',
      reviewFocus: '补齐根因验证和防复发闭环。',
      priority: 'high',
    },
    {
      cardId: 'card-1',
      reason: '高权重可靠性维度证据不足。',
      reviewFocus: '明确缓存失效、回源和一致性取舍。',
      priority: 'high',
    },
    {
      cardId: 'card-2',
      reason: '案例结构可用，但结果证据不足。',
      reviewFocus: '补充个人行动、量化结果和复盘。',
      priority: 'medium',
    },
  ],
  phases: [
    {
      order: 1,
      title: '补结构',
      objective: '让每道题都具备可跟随的完整骨架。',
      actions: [
        '使用结论—行动—结果—边界四项检查',
        '重写卡片 1 和卡片 4 的回答提纲',
      ],
      relatedCardIds: ['card-1', 'card-4'],
      successCriteria: '两道题均能在 90 秒内完整覆盖四项结构。',
    },
    {
      order: 2,
      title: '强证据',
      objective: '用可核对事实替代原则性表述。',
      actions: ['为关键行动补充指标或反馈', '为每个方案补充验证与失败条件'],
      relatedCardIds: ['card-2', 'card-5', 'card-9'],
      successCriteria: '每个回答至少包含一条结果证据和一条判断依据。',
    },
    {
      order: 3,
      title: '模拟复述',
      objective: '稳定输出紧凑且证据完整的回答。',
      actions: ['随机抽取三张优先卡限时复述', '复述后按五维自行检查并记录缺口'],
      relatedCardIds: ['card-1', 'card-2', 'card-4'],
      successCriteria: '连续三次复述均无关键结构遗漏，且能明确说明结果和边界。',
    },
  ],
};

export const candidateSessionReviewReadyFixture =
  buildCandidateSessionReviewReadyFixture({ cards, narrative, studyPlan });
