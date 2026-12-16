// 中文：用真实整轮复盘数据展示一张紧凑、图表驱动的当前维度诊断卡。
import { ChartNoAxesCombined } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import {
  type ReviewDimensionId,
  getReviewScoreBand,
} from 'renderer/application/domain/replay/scoring';
import { CANDIDATE_SESSION_DIMENSION_LABELS } from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

import { CapacityRing } from './CandidateSessionCapacityRing';
import { DistributionChart } from './CandidateSessionDistributionChart';
import { StageChangeChart } from './CandidateSessionStageChangeChart';
export const CandidateSessionDimensionDiagnosis = ({
  review,
  activeDimensionId,
}: {
  review: CandidateSessionReviewReadyContract;
  activeDimensionId: ReviewDimensionId;
}) => {
  const { t } = useTranslation('interview');
  const { cards, narrative, statistics } = review.report;
  const distribution = statistics.dimensionDistributions[activeDimensionId];
  const leverage = statistics.improvementLeverage.find(
    item => item.dimensionId === activeDimensionId
  );
  const score = leverage?.score ?? distribution.average;
  const scoreColor = getScoreColor(score);
  const scoreBand = getReviewScoreBand(score);
  const insight = narrative.dimensionInsights[activeDimensionId] ?? {
    summary: t('sessionReview.missingDimensionSummary'),
    nextAction: t('sessionReview.missingDimensionAction'),
  };
  const minimumSource = cards.find(
    card => card.cardId === distribution.minimumCardId
  )?.questionTitle;
  const maximumSource = cards.find(
    card => card.cardId === distribution.maximumCardId
  )?.questionTitle;
  const dimensionLabel = CANDIDATE_SESSION_DIMENSION_LABELS[activeDimensionId];
  const bandLabel = t(`sessionReview.scoreBand.${scoreBand}`);
  const dimensionSamples = cards
    .filter(
      card =>
        card.included &&
        typeof card.dimensions?.[activeDimensionId] === 'number'
    )
    .sort((left, right) => left.order - right.order)
    .map(card => ({
      cardId: card.cardId,
      order: card.order,
      questionTitle: card.questionTitle,
      score: card.dimensions?.[activeDimensionId] ?? 0,
    }));
  const hasDistribution =
    review.report.aggregate.validCardCount >= 4 &&
    distribution.sampleCount >= 4 &&
    dimensionSamples.length >= 4;

  return (
    <article className="session-dimension-diagnosis" data-diagnosis-card>
      <header className="session-dimension-diagnosis__header">
        <div>
          <h2>{t('sessionReview.currentDimensionDiagnosis')}</h2>
          <p>{dimensionLabel}</p>
        </div>
        <ChartNoAxesCombined
          aria-hidden="true"
          className="session-dimension-diagnosis__icon"
          size={18}
          strokeWidth={1.8}
        />
      </header>

      <div
        className="session-dimension-diagnosis__charts"
        data-diagnosis-equal-columns
      >
        <section
          className="session-dimension-diagnosis__chart-column"
          data-diagnosis-chart
        >
          <div className="session-dimension-diagnosis__chart-heading">
            <h3>{t('sessionReview.diagnosis.keyMetrics')}</h3>
            <span>{bandLabel}</span>
          </div>
          <div className="session-dimension-diagnosis__score-layout">
            <div className="session-dimension-diagnosis__capacity-metric">
              <CapacityRing
                ariaLabel={`${dimensionLabel} ${score} / 100`}
                color="var(--chart-2)"
                denominator="/100"
                fraction={score / 100}
                testId="score"
                value={String(score)}
                valueTestId="score"
              />
              <span>{t('sessionReview.diagnosis.currentScore')}</span>
            </div>
            <div className="session-dimension-diagnosis__capacity-metric">
              <CapacityRing
                ariaLabel={t('sessionReview.diagnosis.weightAria', {
                  value: leverage?.weight ?? 0,
                })}
                color="var(--chart-1)"
                denominator="/100%"
                fraction={(leverage?.weight ?? 0) / 100}
                testId="weight"
                value={`${leverage?.weight ?? 0}%`}
              />
              <span>{t('sessionReview.diagnosis.weight')}</span>
            </div>
            <div className="session-dimension-diagnosis__capacity-metric">
              <CapacityRing
                ariaLabel={t('sessionReview.diagnosis.opportunityAria', {
                  value: (leverage?.opportunity ?? 0).toFixed(1),
                  maximum: leverage?.weight ?? 0,
                })}
                color="var(--chart-3)"
                denominator={t('sessionReview.diagnosis.pointsDenominator', {
                  value: leverage?.weight ?? 0,
                })}
                fraction={
                  leverage?.weight
                    ? (leverage.opportunity ?? 0) / leverage.weight
                    : 0
                }
                testId="opportunity"
                value={(leverage?.opportunity ?? 0).toFixed(1)}
                valueTestId="opportunity"
              />
              <span>{t('sessionReview.diagnosis.opportunity')}</span>
            </div>
          </div>
        </section>

        {hasDistribution ? (
          <DistributionChart
            distribution={distribution}
            samples={dimensionSamples}
            maximumSource={maximumSource}
            minimumSource={minimumSource}
            scoreColor={scoreColor}
          />
        ) : (
          <section
            className="session-dimension-diagnosis__chart-column"
            data-diagnosis-chart
          >
            <h3>{t('sessionReview.diagnosis.rangeTitle')}</h3>
            <p className="session-dimension-diagnosis__insufficient">
              {t('sessionReview.capabilityInsufficient')}
            </p>
          </section>
        )}

        {hasDistribution ? (
          <StageChangeChart
            distribution={distribution}
            scoreColor={scoreColor}
          />
        ) : (
          <section
            className="session-dimension-diagnosis__chart-column"
            data-diagnosis-chart
          >
            <h3>{t('sessionReview.diagnosis.stageTitle')}</h3>
            <p className="session-dimension-diagnosis__insufficient">
              {t('sessionReview.capabilityInsufficient')}
            </p>
          </section>
        )}
      </div>

      <footer className="session-dimension-diagnosis__ai-band">
        <div data-diagnosis-ai-summary>
          <span data-diagnosis-ai-label>
            {t('sessionReview.diagnosis.aiInterpretation')}
          </span>
          <p>{insight.summary}</p>
        </div>
        <div data-diagnosis-ai-action>
          <span data-diagnosis-ai-label>{t('sessionReview.nextAction')}</span>
          <p>{insight.nextAction}</p>
        </div>
      </footer>
    </article>
  );
};
