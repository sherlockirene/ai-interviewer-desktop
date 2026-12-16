// 中文：整轮摘要微图只读取 Ready 合同中的确定性统计结果。
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS,
  formatCandidateSessionChange,
} from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

interface SessionReviewAggregateMicrochartsProps {
  /** Ready 态整轮报告；所有图形均映射其中的确定性聚合字段。 */
  review: CandidateSessionReviewReadyContract;
}

interface InsightSummary {
  label: string;
  value: string;
  detail: string;
}

const DIMENSION_LABELS = CANDIDATE_SESSION_DIMENSION_LABELS;

/** 展示强弱差距、稳定分布、阶段变化与收益杠杆四类既有统计。 */
export const SessionReviewAggregateMicrocharts = ({
  review,
}: SessionReviewAggregateMicrochartsProps) => {
  const { t } = useTranslation('interview');
  const { aggregate, statistics } = review.report;
  const strongestId = statistics.strongestDimensionId;
  const weakestId = statistics.weakestDimensionId;
  const strongestScore = aggregate.dimensionAverages[strongestId];
  const weakestScore = aggregate.dimensionAverages[weakestId];
  const strengthGap = strongestScore - weakestScore;
  const volatilityRanking = [...REVIEW_DIMENSION_DEFINITIONS].sort(
    (left, right) =>
      statistics.dimensionDistributions[left.id].volatility -
      statistics.dimensionDistributions[right.id].volatility
  );
  const mostStable = volatilityRanking[0];
  const mostVolatile = volatilityRanking.at(-1);
  const dimensionDistributions = REVIEW_DIMENSION_DEFINITIONS.map(
    definition => ({
      id: definition.id,
      label: DIMENSION_LABELS[definition.id],
      ...statistics.dimensionDistributions[definition.id],
    })
  );
  const improvingCount = dimensionDistributions.filter(
    item => item.change > 0
  ).length;
  const decliningCount = dimensionDistributions.filter(
    item => item.change < 0
  ).length;
  const largestStageChange = [...dimensionDistributions].sort(
    (left, right) => right.change - left.change
  )[0];
  const maximumAbsoluteStageChange = Math.max(
    0,
    ...dimensionDistributions.map(item => Math.abs(item.change))
  );
  const leverageItems = statistics.improvementLeverage;
  const highestLeverage = leverageItems[0];
  const maximumOpportunity = Math.max(
    0,
    ...leverageItems.map(item => item.opportunity)
  );

  const summaries: Record<
    'strength-gap' | 'stability' | 'momentum' | 'priority',
    InsightSummary
  > = {
    'strength-gap': {
      label: t('sessionReview.strengthGap'),
      value: `${DIMENSION_LABELS[strongestId]} ${strongestScore}`,
      detail: `${DIMENSION_LABELS[weakestId]} ${weakestScore} · ${t('sessionReview.gapPoints', { count: strengthGap })}`,
    },
    stability: {
      label: t('sessionReview.stabilityProfile'),
      value: mostStable
        ? `${DIMENSION_LABELS[mostStable.id]} ${t('sessionReview.mostStable')}`
        : t('sessionReview.insufficientValue'),
      detail: mostVolatile
        ? `${DIMENSION_LABELS[mostVolatile.id]} · ${t('sessionReview.volatility')} ${statistics.dimensionDistributions[mostVolatile.id].volatility}`
        : t('sessionReview.insufficientValue'),
    },
    momentum: {
      label: t('sessionReview.momentum'),
      value: t('sessionReview.riseFallCount', {
        rise: improvingCount,
        fall: decliningCount,
      }),
      detail: largestStageChange
        ? `${largestStageChange.label} ${formatCandidateSessionChange(largestStageChange.change)}`
        : t('sessionReview.insufficientValue'),
    },
    priority: {
      label: t('sessionReview.priorityDirection'),
      value: highestLeverage
        ? DIMENSION_LABELS[highestLeverage.dimensionId]
        : t('sessionReview.insufficientValue'),
      detail: highestLeverage
        ? t('sessionReview.potentialGain', {
            amount: highestLeverage.opportunity.toFixed(1),
          })
        : t('sessionReview.insufficientValue'),
    },
  };

  const strengthAriaLabel = `${summaries['strength-gap'].value}; ${summaries['strength-gap'].detail}`;
  const stabilityAriaLabel = dimensionDistributions
    .map(
      item =>
        `${item.label}: ${t('sessionReview.lowerQuartileLegend')} ${item.lowerQuartile}, ${t('sessionReview.sessionAverage')} ${item.average}, ${t('sessionReview.upperQuartileLegend')} ${item.upperQuartile}, ${t('sessionReview.volatility')} ${item.volatility}`
    )
    .join(' · ');
  const momentumAriaLabel = dimensionDistributions
    .map(
      item =>
        `${item.label}: ${item.firstHalfAverage} → ${item.secondHalfAverage} (${formatCandidateSessionChange(item.change)})`
    )
    .join(' · ');
  const leverageAriaLabel = leverageItems
    .map(
      item =>
        `${DIMENSION_LABELS[item.dimensionId]} ${item.opportunity.toFixed(1)}`
    )
    .join(' · ');

  return (
    <section
      aria-label={t('sessionReview.metricsAria')}
      className="session-review-insight-charts"
      data-session-insight-charts
    >
      <article
        className="session-review-insight-chart-card session-review-insight-chart-card--balanced"
        data-gap={strengthGap}
        data-session-insight-chart-card="strength-gap"
        data-strongest-score={strongestScore}
        data-weakest-score={weakestScore}
      >
        <InsightSummaryBlock summary={summaries['strength-gap']} />
        <div
          aria-label={strengthAriaLabel}
          className="session-review-insight-plot session-review-insight-plot--gap"
          data-session-insight-chart="strength-gap"
          role="img"
        >
          {[
            {
              id: 'strongest',
              label: DIMENSION_LABELS[strongestId],
              score: strongestScore,
            },
            {
              id: 'weakest',
              label: DIMENSION_LABELS[weakestId],
              score: weakestScore,
            },
          ].map(item => (
            <div
              data-insight-gap-item={item.id}
              data-score={item.score}
              key={item.id}
            >
              <span data-insight-gap-value>{item.score}</span>
              <span data-insight-gap-track>
                <span
                  data-insight-gap-bar
                  style={{
                    height: `${item.score}%`,
                    backgroundColor: getScoreColor(item.score),
                  }}
                />
              </span>
              <span data-insight-gap-label>{item.label}</span>
            </div>
          ))}
        </div>
      </article>

      <article
        className="session-review-insight-chart-card session-review-insight-chart-card--balanced"
        data-session-insight-chart-card="stability"
        data-session-insight-sample-count={aggregate.validCardCount}
      >
        <InsightSummaryBlock summary={summaries.stability} />
        <div
          aria-label={stabilityAriaLabel}
          className="session-review-insight-plot session-review-insight-plot--rows"
          data-session-insight-chart="stability"
          role="img"
        >
          {dimensionDistributions.map(item => (
            <div
              className="session-review-insight-range-row"
              data-average={item.average}
              data-dimension-id={item.id}
              data-lower={item.lowerQuartile}
              data-session-insight-volatility-row
              data-upper={item.upperQuartile}
              data-volatility={item.volatility}
              key={item.id}
            >
              <span data-insight-dimension-label>{item.label}</span>
              <svg
                aria-hidden="true"
                preserveAspectRatio="none"
                viewBox="0 0 100 12"
              >
                <line
                  data-insight-range
                  x1={item.lowerQuartile}
                  x2={item.upperQuartile}
                  y1="6"
                  y2="6"
                  style={{ stroke: getScoreColor(item.average) }}
                />
                <circle
                  cx={item.average}
                  cy="6"
                  data-insight-average
                  r="2.3"
                  style={{ fill: getScoreColor(item.average) }}
                />
              </svg>
              <span data-insight-volatility>{item.volatility}</span>
            </div>
          ))}
        </div>
        <p className="session-review-insight-chart-caption">
          {t('sessionReview.distributionChartCaption')}
        </p>
      </article>

      <article
        className="session-review-insight-chart-card session-review-insight-chart-card--balanced"
        data-session-insight-chart-card="momentum"
      >
        <InsightSummaryBlock summary={summaries.momentum} />
        <div
          aria-label={momentumAriaLabel}
          className="session-review-insight-plot session-review-insight-plot--momentum"
          data-session-insight-chart="momentum"
          role="img"
        >
          {dimensionDistributions.map(item => (
            <div
              className="session-review-insight-momentum-column"
              data-after={item.secondHalfAverage}
              data-before={item.firstHalfAverage}
              data-change={item.change}
              data-direction={
                item.change > 0 ? 'up' : item.change < 0 ? 'down' : 'steady'
              }
              data-dimension-id={item.id}
              data-session-insight-momentum-row
              key={item.id}
            >
              <span data-insight-change>
                {formatCandidateSessionChange(item.change)}
              </span>
              <span data-insight-momentum-track>
                <span data-insight-momentum-zero />
                <span
                  data-insight-momentum-bar
                  style={{
                    height:
                      maximumAbsoluteStageChange > 0
                        ? `${(Math.abs(item.change) / maximumAbsoluteStageChange) * 50}%`
                        : '0%',
                    ...(item.change < 0 ? { top: '50%' } : { bottom: '50%' }),
                  }}
                />
              </span>
              <span data-insight-dimension-label>{item.label}</span>
            </div>
          ))}
        </div>
      </article>

      <article
        className="session-review-insight-chart-card session-review-insight-chart-card--balanced"
        data-session-insight-chart-card="priority"
      >
        <InsightSummaryBlock summary={summaries.priority} />
        <div
          aria-label={leverageAriaLabel}
          className="session-review-insight-plot session-review-insight-plot--priority"
          data-session-insight-chart="leverage"
          role="img"
        >
          {leverageItems.map((item, index) => (
            <div
              className="session-review-insight-leverage-row"
              data-dimension-id={item.dimensionId}
              data-opportunity={item.opportunity}
              data-session-insight-leverage-row
              key={item.dimensionId}
            >
              <span data-insight-opportunity-value>
                {item.opportunity.toFixed(1)}
              </span>
              <span data-insight-leverage-track>
                <span
                  data-insight-leverage-bar
                  data-insight-leverage-fill={index === 0 ? 'priority' : 'peer'}
                  style={{
                    height:
                      maximumOpportunity > 0
                        ? `${(item.opportunity / maximumOpportunity) * 100}%`
                        : '0%',
                  }}
                />
              </span>
              <span data-insight-dimension-label>
                {DIMENSION_LABELS[item.dimensionId]}
              </span>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
};

const InsightSummaryBlock = ({ summary }: { summary: InsightSummary }) => (
  <header className="session-review-insight-chart-header">
    <p data-session-insight-label>{summary.label}</p>
    <p data-session-insight-value>{summary.value}</p>
    <p data-session-insight-detail>{summary.detail}</p>
  </header>
);
