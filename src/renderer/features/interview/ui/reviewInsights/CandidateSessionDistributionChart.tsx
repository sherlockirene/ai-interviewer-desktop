import { useTranslation } from 'react-i18next';
import type {
  DimensionDistribution,
  DimensionSample,
} from './CandidateSessionDiagnosisTypes';
const clampPercent = (value: number) => Math.min(100, Math.max(0, value));
export const DistributionChart = ({
  distribution,
  samples,
  scoreColor,
  minimumSource,
  maximumSource,
}: {
  distribution: DimensionDistribution;
  samples: DimensionSample[];
  scoreColor: string;
  minimumSource?: string;
  maximumSource?: string;
}) => {
  const { t } = useTranslation('interview');
  const min = clampPercent(distribution.minimum);
  const max = clampPercent(distribution.maximum);
  const lowerQuartile = clampPercent(distribution.lowerQuartile);
  const upperQuartile = clampPercent(distribution.upperQuartile);
  const average = clampPercent(distribution.average);
  const domainMinimum = min >= 50 ? 50 : 0;
  const plot = { left: 22, right: 298, top: 14, bottom: 90 };
  const xFor = (value: number) =>
    plot.left +
    ((clampPercent(value) - domainMinimum) / (100 - domainMinimum)) *
      (plot.right - plot.left);
  const rangeDescription = samples
    .map(sample =>
      t('sessionReview.diagnosis.sample', {
        title: sample.questionTitle,
        score: sample.score,
      })
    )
    .join('，');
  const scoreOffset = (index: number) => ((index % 5) - 2) * 4;

  return (
    <section
      className="session-dimension-diagnosis__chart-column"
      data-diagnosis-chart
    >
      <div className="session-dimension-diagnosis__chart-heading">
        <h3>{t('sessionReview.diagnosis.rangeTitle')}</h3>
        <div className="session-dimension-diagnosis__range-meta">
          <span data-diagnosis-sample-count>
            {t('sessionReview.validSamples', {
              count: distribution.sampleCount,
            })}
          </span>
          <span data-diagnosis-volatility>
            {t('sessionReview.volatility')} {distribution.volatility}
          </span>
        </div>
      </div>
      <p
        className="session-dimension-diagnosis__range-caption"
        data-diagnosis-range-caption
      >
        <span>
          P25–P75 {distribution.lowerQuartile.toFixed(1)}–
          {distribution.upperQuartile.toFixed(1)}
        </span>
        <span>
          {t('sessionReview.diagnosis.average')} {distribution.average}
        </span>
      </p>
      <div
        aria-label={t('sessionReview.diagnosis.distributionAria', {
          samples: rangeDescription,
          minimum: distribution.minimum,
          minimumSource:
            minimumSource ?? t('sessionReview.diagnosis.unknownSource'),
          lower: distribution.lowerQuartile.toFixed(1),
          upper: distribution.upperQuartile.toFixed(1),
          average: distribution.average,
          maximum: distribution.maximum,
          maximumSource:
            maximumSource ?? t('sessionReview.diagnosis.unknownSource'),
          volatility: distribution.volatility,
        })}
        className="session-dimension-diagnosis__range-plot"
        data-diagnosis-range-plot
        role="img"
      >
        <svg aria-hidden="true" viewBox="0 0 320 120">
          {(domainMinimum === 50 ? [50, 75, 100] : [0, 50, 100]).map(tick => {
            const x = xFor(tick);
            return (
              <g key={tick}>
                <line
                  className="session-dimension-diagnosis__range-grid"
                  x1={x}
                  x2={x}
                  y1={plot.top}
                  y2={plot.bottom}
                />
                <text
                  className="session-dimension-diagnosis__range-axis-label"
                  data-diagnosis-range-tick={tick}
                  textAnchor="middle"
                  x={x}
                  y="111"
                >
                  {tick}
                </text>
              </g>
            );
          })}
          <g data-diagnosis-boxplot>
            <line
              className="session-dimension-diagnosis__range-whisker"
              data-diagnosis-range-whisker
              x1={xFor(min)}
              x2={xFor(max)}
              y1="52"
              y2="52"
            >
              <title>
                {t('sessionReview.diagnosis.minimum')} {distribution.minimum}
                {minimumSource ? ` · ${minimumSource}` : ''}；
                {t('sessionReview.diagnosis.maximum')} {distribution.maximum}
                {maximumSource ? ` · ${maximumSource}` : ''}
              </title>
            </line>
            {[min, max].map((value, index) => (
              <line
                className="session-dimension-diagnosis__range-whisker-cap"
                data-diagnosis-range-extreme={
                  index === 0 ? 'minimum' : 'maximum'
                }
                key={`${index}-${value}`}
                x1={xFor(value)}
                x2={xFor(value)}
                y1="43"
                y2="61"
              >
                <title>
                  {t(
                    index === 0
                      ? 'sessionReview.diagnosis.minimum'
                      : 'sessionReview.diagnosis.maximum'
                  )}{' '}
                  {value} ·{' '}
                  {index === 0
                    ? (minimumSource ??
                      t('sessionReview.diagnosis.unknownSource'))
                    : (maximumSource ??
                      t('sessionReview.diagnosis.unknownSource'))}
                </title>
              </line>
            ))}
            <rect
              className="session-dimension-diagnosis__range-iqr"
              data-diagnosis-iqr-band
              fill={scoreColor}
              height="22"
              rx="5"
              stroke={scoreColor}
              width={Math.max(3, xFor(upperQuartile) - xFor(lowerQuartile))}
              x={xFor(lowerQuartile)}
              y="41"
            />
            <line
              className="session-dimension-diagnosis__range-mean"
              data-diagnosis-mean-marker
              stroke={scoreColor}
              x1={xFor(average)}
              x2={xFor(average)}
              y1="34"
              y2="70"
            >
              <title>
                {t('sessionReview.diagnosis.average')} {distribution.average}
              </title>
            </line>
          </g>
          {samples.map((sample, index) => (
            <circle
              className="session-dimension-diagnosis__range-point"
              data-card-id={sample.cardId}
              data-diagnosis-sample-order={sample.order}
              data-diagnosis-sample-score={sample.score}
              key={sample.cardId}
              cx={xFor(sample.score)}
              cy={79 + scoreOffset(index)}
              fill={scoreColor}
              r="4.5"
            >
              <title>
                {t('sessionReview.diagnosis.sample', {
                  title: sample.questionTitle,
                  score: sample.score,
                })}
              </title>
            </circle>
          ))}
        </svg>
      </div>
    </section>
  );
};
