import { describe, expect, it } from 'vitest';
import {
  buildInterviewerSessionReviewReadyFixture,
  interviewerSessionReviewReadyFixture,
} from '../__storybooks__/interviewerSessionReviewReadyFixtures';

describe('interviewerSessionReviewReadyFixture', () => {
  it('从八张有效单题评分确定性生成五维、覆盖率和建议动作分布', () => {
    const { aggregate } = interviewerSessionReviewReadyFixture.report;

    expect(aggregate.validCardCount).toBe(8);
    expect(aggregate.totalCardCount).toBe(9);
    expect(aggregate.coverageRatio).toBeCloseTo(8 / 9);
    expect(aggregate.overallScore).toBe(72);
    expect(aggregate.scoreBand).toBe('partial');
    expect(aggregate.dimensionAverages).toEqual({
      relevance: 76,
      reliability: 74,
      coverage: 68,
      substantiation: 64,
      clarity: 78,
    });
    expect(aggregate.decisionCounts).toEqual({
      pass: 3,
      follow_up: 3,
      change_topic: 1,
      risk: 1,
    });
  });

  it('能力、风险和录用建议只引用已纳入聚合的稳定卡片 ID', () => {
    const { aggregate, narrative } = interviewerSessionReviewReadyFixture.report;
    const included = new Set(aggregate.includedCardIds);
    const referencedCardIds = [
      ...narrative.competencyThemes.flatMap(theme => [
        ...theme.supportingCardIds,
        ...theme.concernCardIds,
      ]),
      ...narrative.riskThemes.flatMap(theme => theme.evidenceCardIds),
      ...narrative.recommendation.supportingCardIds,
    ];

    expect(referencedCardIds.length).toBeGreaterThan(0);
    expect(referencedCardIds.every(cardId => included.has(cardId))).toBe(true);
    expect(JSON.stringify(interviewerSessionReviewReadyFixture)).not.toMatch(
      /jobDescription|岗位JD|职位描述/
    );
  });

  it('下一轮计划提供问题、正向判据和风险判据而不是空泛建议', () => {
    expect(interviewerSessionReviewReadyFixture.nextRoundPlan).toHaveLength(3);
    for (const item of interviewerSessionReviewReadyFixture.nextRoundPlan) {
      expect(item.objective.length).toBeGreaterThan(8);
      expect(item.suggestedQuestion.length).toBeGreaterThan(12);
      expect(item.positiveSignal.length).toBeGreaterThan(8);
      expect(item.riskSignal.length).toBeGreaterThan(8);
    }
  });

  it('分别表达单卡覆盖、逐维样本质量和整轮报告完整度', () => {
    const { aggregate, dimensionDistributions, quality } =
      interviewerSessionReviewReadyFixture.report;

    expect(aggregate).toMatchObject({
      scoringCoverage: { completed: 8, expected: 9, ratio: 8 / 9 },
    });
    expect(dimensionDistributions.relevance).toMatchObject({
      sampleCount: 8,
      distributionQuality: 'usable',
    });
    expect(quality).toMatchObject({
      narrativeCompleteness: { completed: 5, expected: 5, ratio: 1 },
      warnings: [],
    });
  });

  it('无岗位上下文时只给本轮证据建议，并剔除未纳入卡片和未知卡片引用', () => {
    const source = interviewerSessionReviewReadyFixture;
    const rebuilt = buildInterviewerSessionReviewReadyFixture({
      cards: source.report.cards,
      narrative: {
        ...source.report.narrative,
        competencyThemes: source.report.narrative.competencyThemes.map(
          (theme, index) =>
            index === 0
              ? {
                  ...theme,
                  supportingCardIds: ['card-3', 'card-7', 'missing-card'],
                }
              : theme
        ),
        recommendation: {
          ...source.report.narrative.recommendation,
          supportingCardIds: ['card-3', 'missing-card'],
        },
      },
      nextRoundPlan: source.nextRoundPlan,
    });

    expect(rebuilt.report.narrative.recommendation).toMatchObject({
      basis: 'interview_evidence_only',
      supportingCardIds: ['card-3'],
    });
    expect(
      rebuilt.report.narrative.competencyThemes[0]?.supportingCardIds
    ).toEqual(['card-3']);
    expect(rebuilt.report.quality.warnings).toEqual([
      { code: 'invalid_evidence_reference', cardId: 'card-7' },
      { code: 'invalid_evidence_reference', cardId: 'missing-card' },
    ]);
  });
});
