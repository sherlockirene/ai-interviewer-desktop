import { useTranslation } from 'react-i18next';
import type { DimensionDistribution } from './CandidateSessionDiagnosisTypes';
import { formatCandidateSessionChange } from './CandidateSessionReviewPresentation';
const clampPercent = (value: number) => Math.min(100, Math.max(0, value));
export const StageChangeChart = ({
  distribution,
  scoreColor,
}: {
  distribution: DimensionDistribution;
  scoreColor: string;
}) => {
  const { t } = useTranslation('interview');
  const plot = { top: 16, bottom: 92 };
  const yFor = (value: number) =>
    plot.bottom - (clampPercent(value) / 100) * (plot.bottom - plot.top);
  const bars = [
    {
      id: 'first',
      label: t('sessionReview.firstHalf'),
      value: distribution.firstHalfAverage,
      x: 96,
    },
    {
      id: 'second',
      label: t('sessionReview.secondHalf'),
      value: distribution.secondHalfAverage,
      x: 196,
    },
  ];
  const changeColor =
    distribution.change > 0
      ? 'var(--ui-status-success)'
      : distribution.change < 0
        ? 'var(--ui-status-error)'
        : 'var(--ui-text-secondary)';

  return (
    <section
      className="session-dimension-diagnosis__chart-column"
      data-diagnosis-chart
    >
      <div className="session-dimension-diagnosis__chart-heading">
        <h3>{t('sessionReview.diagnosis.stageTitle')}</h3>
        <strong data-diagnosis-stage-change style={{ color: changeColor }}>
          {formatCandidateSessionChange(distribution.change)}
        </strong>
      </div>
      <svg
        aria-label={t('sessionReview.diagnosis.stageAria', {
          before: distribution.firstHalfAverage,
          after: distribution.secondHalfAverage,
          change: formatCandidateSessionChange(distribution.change),
        })}
        className="session-dimension-diagnosis__stage-chart"
        role="img"
        viewBox="0 0 320 120"
      >
        {[0, 50, 100].map(tick => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                className="session-dimension-diagnosis__stage-grid"
                x1="38"
                x2="302"
                y1={y}
                y2={y}
              />
              <text
                className="session-dimension-diagnosis__stage-tick"
                textAnchor="end"
                x="30"
                y={y + 3}
              >
                {tick}
              </text>
            </g>
          );
        })}
        <line
          className="session-dimension-diagnosis__stage-baseline"
          x1="38"
          x2="302"
          y1={plot.bottom}
          y2={plot.bottom}
        />
        {bars.map(bar => {
          const y = yFor(bar.value);
          const height = plot.bottom - y;
          const center = bar.x + 26;
          return (
            <g key={bar.id}>
              <rect
                className={`session-dimension-diagnosis__stage-bar session-dimension-diagnosis__stage-bar--${bar.id}`}
                data-diagnosis-stage={bar.id}
                data-diagnosis-stage-bar
                data-diagnosis-stage-value={bar.value}
                fill={scoreColor}
                height={Math.max(2, height)}
                rx="5"
                width="52"
                x={bar.x}
                y={y}
              >
                <title>
                  {bar.label} · {bar.value}
                </title>
              </rect>
              <text
                className="session-dimension-diagnosis__stage-value"
                textAnchor="middle"
                x={center}
                y={Math.max(15, y - 8)}
              >
                {bar.value}
              </text>
              <text
                className="session-dimension-diagnosis__stage-label"
                textAnchor="middle"
                x={center}
                y="115"
              >
                {bar.label}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
};
