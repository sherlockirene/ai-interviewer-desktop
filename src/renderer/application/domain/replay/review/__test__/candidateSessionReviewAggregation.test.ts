import { describe, expect, it } from 'vitest';
import { buildReviewScoreProfile } from '../../scoring';
import {
  buildCandidateSessionCardSources,
  buildCandidateSessionReviewV2,
} from '../candidateSessionReviewAggregation';
import type { CardReviewMetadata } from '../types';

const dimensions = {
  relevance: {
    score: 80,
    evidence: '回答围绕问题核心。',
    detail: { strength: '结论切题。', gap: '背景略长。' },
  },
  reliability: {
    score: 70,
    evidence: '方向合理但边界不足。',
    detail: { strength: '方案可行。', gap: '缺少失败条件。' },
  },
  coverage: {
    score: 65,
    evidence: '覆盖主要流程。',
    detail: { strength: '包含关键步骤。', gap: '缺少复盘。' },
  },
  substantiation: {
    score: 55,
    evidence: '缺少结果数据。',
    detail: { strength: '给出基本依据。', gap: '没有量化证据。' },
  },
  clarity: {
    score: 85,
    evidence: '表达清晰。',
    detail: { strength: '结构清楚。', gap: '可进一步精简。' },
  },
} as const;

const readyReview = (input?: {
  /** 覆盖单卡契约版本。 */
  version?: 1 | 2;
  /** 覆盖单卡复盘状态。 */
  status?: CardReviewMetadata['status'];
  /** 覆盖单卡输入完整度。 */
  inputCompleteness?: CardReviewMetadata['inputCompleteness'];
}): CardReviewMetadata => ({
  version: input?.version ?? 2,
  status: input?.status ?? 'ready',
  generatedAt: 100,
  inputCompleteness: input?.inputCompleteness ?? 'with_candidate_answer',
  inputHash: 'hash',
  intent: '考察方案分析能力。',
  expectedCapabilities: ['识别约束'],
  dimensions,
  overall: { summary: '方向成立，但证据闭环不足。' },
  reviewFocus: '补齐结果指标和失败边界。',
  priority: 'high',
  scoreProfile: buildReviewScoreProfile(dimensions),
  scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
  insightCompleteness: { completed: 24, expected: 26, ratio: 24 / 26 },
});

describe('candidate session review v2 aggregation', () => {
  it('只纳入同评分规则下完整且未过期的候选人单卡复盘', () => {
    const cards = buildCandidateSessionCardSources([
      {
        cardId: 'card-1',
        order: 1,
        questionText: '如何验证方案效果？',
        reviewInputMatches: true,
        review: readyReview(),
      },
      {
        cardId: 'card-2',
        order: 2,
        questionText: '过期题目',
        reviewInputMatches: false,
        review: readyReview(),
      },
      {
        cardId: 'card-3',
        order: 3,
        questionText: '没有候选人回答',
        reviewInputMatches: true,
        review: readyReview({ inputCompleteness: 'with_reference' }),
      },
    ]);

    expect(cards[0]).toMatchObject({
      included: true,
      totalScore: 70,
      strength: '结构清楚。',
      gap: '缺少失败条件。',
      reviewFocus: '补齐结果指标和失败边界。',
    });
    expect(cards.map(card => card.exclusionReason)).toEqual([
      undefined,
      'stale',
      'no_candidate_answer',
    ]);
  });

  it('由有效单卡确定性计算高保真报告所需数值和统计', () => {
    const cards = buildCandidateSessionCardSources(
      [60, 70, 80, 90].map((score, index) => {
        const cardDimensions = Object.fromEntries(
          Object.keys(dimensions).map(id => [
            id,
            { ...dimensions[id as keyof typeof dimensions], score },
          ])
        ) as typeof dimensions;
        return {
          cardId: `card-${index + 1}`,
          order: index + 1,
          questionText: `问题 ${index + 1}`,
          reviewInputMatches: true,
          review: {
            ...readyReview(),
            dimensions: cardDimensions,
            scoreProfile: buildReviewScoreProfile(cardDimensions),
          },
        };
      })
    );
    const result = buildCandidateSessionReviewV2({
      cards,
      narrative: {
        overallSummary: '本轮后半段回答更完整。',
        trendExplanation: '分数逐题提升，但只代表本轮表现。',
        stableStrengths: ['表达清楚'],
        recurringGaps: ['量化不足'],
        dimensionInsights: {},
      },
      studyPlan: { priorityCards: [], phases: [] },
    });

    expect(result).toMatchObject({
      contractVersion: 2,
      report: {
        aggregate: {
          totalCardCount: 4,
          validCardCount: 4,
          coverageRatio: 1,
          overallScore: 75,
        },
        statistics: {
          scoreChange: 30,
          strongestDimensionId: 'relevance',
          weakestDimensionId: 'clarity',
        },
      },
    });
    expect(
      result.report.statistics.dimensionDistributions.relevance
    ).toMatchObject({
      sampleCount: 4,
      distributionQuality: 'limited',
      minimum: 60,
      maximum: 90,
      firstHalfAverage: 65,
      secondHalfAverage: 85,
      change: 20,
    });
    expect(result.report.quality.narrativeCompleteness).toEqual({
      completed: 4,
      expected: 25,
      ratio: 4 / 25,
    });
  });

  it('将改进杠杆机会值稳定保留一位小数', () => {
    const scoreRows = [
      [95, 85, 80, 70, 90],
      [85, 70, 65, 50, 75],
      [95, 90, 85, 70, 90],
    ] as const;
    const cards = buildCandidateSessionCardSources(
      scoreRows.map((scores, index) => {
        const cardDimensions = {
          relevance: { ...dimensions.relevance, score: scores[0] },
          reliability: { ...dimensions.reliability, score: scores[1] },
          coverage: { ...dimensions.coverage, score: scores[2] },
          substantiation: {
            ...dimensions.substantiation,
            score: scores[3],
          },
          clarity: { ...dimensions.clarity, score: scores[4] },
        };
        return {
          cardId: `card-${index + 1}`,
          order: index + 1,
          questionText: '如何评估工程化效率？',
          reviewInputMatches: true,
          review: {
            ...readyReview(),
            dimensions: cardDimensions,
            scoreProfile: buildReviewScoreProfile(cardDimensions),
          },
        };
      })
    );

    const result = buildCandidateSessionReviewV2({
      cards,
      narrative: {
        overallSummary: '',
        trendExplanation: '',
        stableStrengths: [],
        recurringGaps: [],
        dimensionInsights: {},
      },
      studyPlan: { priorityCards: [], phases: [] },
    });

    expect(
      result.report.statistics.improvementLeverage.map(item => item.opportunity)
    ).toEqual([7.4, 5.4, 4.6, 2.3, 1.2]);
  });

  it('模型明确判断没有跨题重复缺口时不把空缺口列表判为漏答', () => {
    const cards = buildCandidateSessionCardSources(
      [1, 2, 3, 4].map(order => ({
        cardId: `card-${order}`,
        order,
        questionText: `问题 ${order}`,
        reviewInputMatches: true,
        review: readyReview(),
      }))
    );
    const dimensionInsights = Object.fromEntries(
      Object.keys(dimensions).map(id => [
        id,
        {
          summary: '该维度表现稳定。',
          representativeEvidence: [
            { cardId: 'card-1', evidence: '存在可核对证据。' },
          ],
          recurringGap: '未发现跨题重复缺口。',
          nextAction: '保持当前回答方式。',
        },
      ])
    );

    const result = buildCandidateSessionReviewV2({
      cards,
      narrative: {
        overallSummary: '本轮整体表现稳定。',
        trendExplanation: '各题分数变化有限。',
        stableStrengths: ['回答结构稳定'],
        recurringGaps: [],
        recurringGapStatus: 'none',
        dimensionInsights,
      } as Parameters<typeof buildCandidateSessionReviewV2>[0]['narrative'] & {
        recurringGapStatus: 'none';
      },
      studyPlan: {
        priorityCards: [],
        phases: [
          {
            order: 1,
            title: '保持稳定',
            objective: '保持现有优势。',
            actions: ['复述一遍当前回答'],
            relatedCardIds: ['card-1'],
            successCriteria: '能够稳定复现当前结构。',
          },
        ],
      },
    });

    expect(result.report.quality.narrativeCompleteness).toEqual({
      completed: 25,
      expected: 25,
      ratio: 1,
    });
  });
});

it('历史评分存在但实际回答已清空时标为无回答', () => {
  const cards = buildCandidateSessionCardSources([{ cardId: 'q', order: 1, questionText: '问题', reviewInputMatches: true, hasCandidateAnswer: false, review: readyReview() }]);
  expect(cards[0]).toMatchObject({ included: false, exclusionReason: 'no_candidate_answer' });
});
