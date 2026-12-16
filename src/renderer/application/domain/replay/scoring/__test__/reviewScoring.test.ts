import { describe, expect, it } from 'vitest';

import {
  REVIEW_DIMENSION_DEFINITIONS,
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateImprovementOpportunities,
  calculateInterviewerInsightCompleteness,
  calculateReviewScoringCompleteness,
  getReviewScoreBand,
} from '../reviewScoring';

const completeDimensions = {
  relevance: { score: 80, evidence: '回答围绕问题核心展开。' },
  reliability: { score: 75, evidence: '主要判断前后一致。' },
  coverage: { score: 65, evidence: '遗漏结果和复盘。' },
  substantiation: { score: 55, evidence: '缺少数据或事实支撑。' },
  clarity: { score: 75, evidence: '表达基本有序。' },
};

describe('reviewScoring', () => {
  it('uses one fixed five-dimension rubric and computes the weighted total deterministically', () => {
    const profile = buildReviewScoreProfile(completeDimensions);

    expect(REVIEW_DIMENSION_DEFINITIONS.map(item => [item.id, item.weight])).toEqual([
      ['relevance', 0.15],
      ['reliability', 0.3],
      ['coverage', 0.2],
      ['substantiation', 0.2],
      ['clarity', 0.15],
    ]);
    expect(profile).toMatchObject({
      rubricVersion: 1,
      totalScore: 70,
      scoreBand: 'partial',
    });
    expect(profile?.contributions).toEqual({
      relevance: 12,
      reliability: 22.5,
      coverage: 13,
      substantiation: 11,
      clarity: 11.25,
    });
  });

  it('归一化合法分数并允许证据缺失，但任一分数缺失时拒绝生成总分', () => {
    expect(
      buildReviewScoreProfile({
        ...completeDimensions,
        relevance: { score: 83, evidence: '仍然切题。' },
      })?.dimensions.relevance.score
    ).toBe(85);
    const scoreOnlyProfile = buildReviewScoreProfile({
      relevance: { score: 95 },
      reliability: { score: 90 },
      coverage: { score: 85 },
      substantiation: { score: 75 },
      clarity: { score: 80 },
    });
    expect(scoreOnlyProfile).toMatchObject({ totalScore: 85 });
    expect(scoreOnlyProfile?.dimensions.relevance).toEqual({ score: 95 });
    expect(
      buildReviewScoreProfile({
        ...completeDimensions,
        clarity: { evidence: '只有证据，没有分数。' },
      })
    ).toBeUndefined();
  });

  it('maps stable score bands and improvement opportunities from client-owned scores', () => {
    expect(getReviewScoreBand(95)).toBe('strong');
    expect(getReviewScoreBand(80)).toBe('good');
    expect(getReviewScoreBand(65)).toBe('partial');
    expect(getReviewScoreBand(50)).toBe('critical');
    expect(calculateImprovementOpportunities(completeDimensions)[0]).toEqual({
      dimensionId: 'substantiation',
      opportunity: 9,
    });
  });

  it('calculates scoring and candidate insight completeness independently', () => {
    expect(
      calculateReviewScoringCompleteness({
        relevance: completeDimensions.relevance,
        clarity: completeDimensions.clarity,
      })
    ).toEqual({ completed: 2, expected: 5, ratio: 0.4 });

    expect(
      calculateReviewScoringCompleteness({
        relevance: { score: 95 },
        reliability: { score: 90 },
        coverage: { score: 85 },
        substantiation: { score: 75 },
        clarity: { score: 80 },
      })
    ).toEqual({ completed: 5, expected: 5, ratio: 1 });

    expect(
      calculateCandidateInsightCompleteness({
        intent: '考察协作推进能力',
        expectedCapabilities: ['目标对齐'],
        dimensions: {
          relevance: {
            ...completeDimensions.relevance,
            detail: {
              strength: '能够回应主题。',
              gap: '职责不清。',
              improvementAction: '先说明职责。',
              rewriteExample: '我负责推动双方对齐目标。',
            },
          },
        },
        overall: { summary: '方向正确。' },
        reviewFocus: '补齐结果证据',
        priority: 'high',
      })
    ).toEqual({ completed: 10, expected: 31, ratio: 10 / 31 });
  });

  it('counts each global fallback field once without copying it across dimensions', () => {
    expect(
      calculateCandidateInsightCompleteness({
        dimensions: {
          relevance: { score: 90 },
          reliability: { score: 85 },
          coverage: { score: 75 },
          substantiation: { score: 70 },
          clarity: { score: 90 },
        },
        globalDetail: {
          strength: '缓存策略描述较完整。',
          gap: '缺少底层数据类型分析。',
          improvementAction: '补充数据类型选择依据。',
          rewriteExample: '先说明数据特征，再选择缓存策略。',
        },
      })
    ).toEqual({ completed: 4, expected: 31, ratio: 4 / 31 });
  });

  it('treats an excellent dimension with no improvement trio as semantically complete', () => {
    const completeDetail = {
      strength: '表现稳定。',
      gap: '仍有明确缺口。',
      improvementAction: '执行针对性改进。',
      rewriteExample: '这是维度短改写。',
    };

    expect(
      calculateCandidateInsightCompleteness({
        intent: '考察内存优化能力',
        expectedCapabilities: ['方案分析'],
        dimensions: {
          relevance: {
            score: 95,
            evidence: '回答直接覆盖题目核心。',
            detail: { strength: '回答高度切题。' },
          },
          reliability: {
            score: 85,
            evidence: '可靠性证据。',
            detail: completeDetail,
          },
          coverage: {
            score: 80,
            evidence: '完整度证据。',
            detail: completeDetail,
          },
          substantiation: {
            score: 70,
            evidence: '说服力证据。',
            detail: completeDetail,
          },
          clarity: {
            score: 80,
            evidence: '清晰度证据。',
            detail: completeDetail,
          },
        },
        overall: {
          summary: '整体表现良好。',
          fullRewriteExample: '这是完整改写。',
        },
        reviewFocus: '保持切题并补强依据',
        priority: 'medium',
      })
    ).toEqual({ completed: 31, expected: 31, ratio: 1 });
  });

  it('优秀单题评分可明确没有专项风险和追问而保持洞察完整', () => {
    const dimensions = Object.fromEntries(
      REVIEW_DIMENSION_DEFINITIONS.map(({ id }) => [
        id,
        {
          score: 95,
          evidence: `${id} 的回答证据`,
          detail: {
            positiveObservation: '当前表现稳定且证据充分。',
            scoreRationale: '证据足以支持优秀档判断。',
          },
        },
      ])
    );

    expect(
      calculateInterviewerInsightCompleteness({
        dimensions,
        summary: '当前回答完整可靠，无需为了完整度强行制造风险。',
        competencySignals: [
          {
            competency: '问题分析',
            signal: 'positive',
            evidence: '方案、依据和边界均可核对。',
          },
        ],
        suggestedDecision: 'pass',
        decisionRationale: '本题证据已经充分，可以进入下一题。',
      })
    ).toEqual({ completed: 29, expected: 29, ratio: 1 });
  });

  it('按五维证据、逐维决策详情和全局决策计算单题评分洞察完整度', () => {
    const detail = {
      positiveObservation: '回答给出了可保留的判断。',
      concern: '仍需核验边界条件。',
      followUpProbe: '请补充关键取舍依据。',
      scoreRationale: '当前证据支持该分数。',
    };

    expect(
      calculateInterviewerInsightCompleteness({
        dimensions: Object.fromEntries(
          REVIEW_DIMENSION_DEFINITIONS.map(({ id }) => [
            id,
            { score: 80, evidence: `${id} 的回答证据`, detail },
          ])
        ),
        summary: '候选人回答方向正确，但仍需核验关键边界。',
        competencySignals: [
          {
            competency: '风险判断',
            signal: 'mixed',
            evidence: '给出了方案，但缺少退出条件。',
          },
        ],
        suggestedDecision: 'follow_up',
        decisionRationale: '继续追问可以补齐当前最关键的证据缺口。',
      })
    ).toEqual({ completed: 29, expected: 29, ratio: 1 });

    expect(
      calculateInterviewerInsightCompleteness({
        dimensions: {
          relevance: {
            score: 80,
            evidence: '回答围绕问题展开。',
            detail: { positiveObservation: '方向正确。' },
          },
        },
        summary: '只返回了部分评分。',
        suggestedDecision: 'follow_up',
      })
    ).toEqual({ completed: 4, expected: 29, ratio: 4 / 29 });
  });
});
