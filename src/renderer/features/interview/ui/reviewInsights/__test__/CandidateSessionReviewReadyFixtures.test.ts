import { describe, expect, it } from 'vitest';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import * as readyFixtures from '../__storybooks__/singleCardReadyFixtures';

describe('candidate session review ready fixture', () => {
  it('derives aggregate scores, coverage, trends and leverage from card snapshots', () => {
    const fixture = (
      readyFixtures as typeof readyFixtures & {
        candidateSessionReviewReadyFixture?: {
          report: {
            aggregate: {
              totalCardCount: number;
              validCardCount: number;
              coverageRatio: number;
              includedCardIds: string[];
              excludedCardIds: string[];
              dimensionAverages: Record<string, number>;
              contributions: Record<string, number>;
              overallScore: number;
            };
            cards: Array<{
              cardId: string;
              included: boolean;
              dimensions?: Record<string, number>;
            }>;
            statistics: {
              scoreTrend: Array<{ cardId: string; value: number }>;
              improvementLeverage: Array<{
                dimensionId: string;
                opportunity: number;
              }>;
            };
          };
        };
      }
    ).candidateSessionReviewReadyFixture;

    expect(fixture).toBeDefined();
    if (!fixture) return;

    const { aggregate, cards, statistics } = fixture.report;
    expect(aggregate.totalCardCount).toBe(9);
    expect(aggregate.validCardCount).toBe(8);
    expect(aggregate.coverageRatio).toBeCloseTo(8 / 9);
    expect(aggregate.includedCardIds).toHaveLength(8);
    expect(aggregate.excludedCardIds).toEqual(['card-6']);
    expect(statistics.scoreTrend.map(point => point.cardId)).toEqual(
      aggregate.includedCardIds
    );

    const includedCards = cards.filter(card => card.included);
    for (const dimensionId of Object.keys(
      aggregate.dimensionAverages
    ) as ReviewDimensionId[]) {
      const average = aggregate.dimensionAverages[dimensionId];
      const expectedAverage = Math.round(
        includedCards.reduce(
          (total, card) => total + (card.dimensions?.[dimensionId] ?? 0),
          0
        ) / includedCards.length
      );
      expect(average).toBe(expectedAverage);
    }
    expect(
      Math.round(
        Object.values(aggregate.contributions).reduce(
          (total, value) => total + value,
          0
        )
      )
    ).toBe(aggregate.overallScore);
    expect(statistics.improvementLeverage).toEqual(
      [...statistics.improvementLeverage].sort(
        (left, right) => right.opportunity - left.opportunity
      )
    );
  });

  it('provides evidence-backed narrative and a three-stage study plan', () => {
    const fixture = (
      readyFixtures as typeof readyFixtures & {
        candidateSessionReviewReadyFixture?: {
          report: {
            aggregate: { includedCardIds: string[] };
            narrative: {
              overallSummary: string;
              trendExplanation: string;
              stableStrengths: string[];
              recurringGaps: string[];
              dimensionInsights: Record<
                string,
                {
                  representativeEvidence: Array<{ cardId: string }>;
                  recurringGap: string;
                  nextAction: string;
                }
              >;
            };
          };
          studyPlan: {
            priorityCards: Array<{ cardId: string }>;
            phases: Array<{
              objective: string;
              actions: string[];
              relatedCardIds: string[];
              successCriteria: string;
            }>;
          };
        };
      }
    ).candidateSessionReviewReadyFixture;

    expect(fixture).toBeDefined();
    if (!fixture) return;
    const { aggregate, narrative } = fixture.report;
    expect(narrative.overallSummary.length).toBeGreaterThan(30);
    expect(narrative.trendExplanation.length).toBeGreaterThan(20);
    expect(narrative.stableStrengths.length).toBeGreaterThanOrEqual(2);
    expect(narrative.recurringGaps.length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(narrative.dimensionInsights)).toHaveLength(5);
    for (const insight of Object.values(narrative.dimensionInsights)) {
      expect(insight.recurringGap).not.toBe('');
      expect(insight.nextAction).not.toBe('');
      expect(insight.representativeEvidence.length).toBeGreaterThanOrEqual(2);
      expect(
        insight.representativeEvidence.every(item =>
          aggregate.includedCardIds.includes(item.cardId)
        )
      ).toBe(true);
    }
    expect(fixture.studyPlan.priorityCards).toHaveLength(3);
    expect(fixture.studyPlan.phases).toHaveLength(3);
    for (const phase of fixture.studyPlan.phases) {
      expect(phase.objective).not.toBe('');
      expect(phase.actions.length).toBeGreaterThanOrEqual(2);
      expect(phase.relatedCardIds.length).toBeGreaterThan(0);
      expect(phase.successCriteria).not.toBe('');
    }
  });

  it('为能力全景确定性派生四分位区间和前后半轮变化', () => {
    const fixture = readyFixtures.candidateSessionReviewReadyFixture;
    const distributions = fixture.report.statistics.dimensionDistributions;

    expect(distributions).toBeDefined();
    expect(distributions.relevance).toMatchObject({
      average: 79,
      minimum: 65,
      maximum: 95,
      firstHalfAverage: 73,
      secondHalfAverage: 86,
      change: 13,
    });
    expect(distributions.relevance.lowerQuartile).toBeCloseTo(73.75);
    expect(distributions.relevance.upperQuartile).toBe(85);
    expect(distributions.relevance.minimumCardId).toBe('card-1');
    expect(distributions.relevance.maximumCardId).toBe('card-8');
    expect(
      Object.values(distributions).every(
        item =>
          item.minimum <= item.lowerQuartile &&
          item.lowerQuartile <= item.average &&
          item.average <= item.upperQuartile &&
          item.upperQuartile <= item.maximum
      )
    ).toBe(true);
  });
});
