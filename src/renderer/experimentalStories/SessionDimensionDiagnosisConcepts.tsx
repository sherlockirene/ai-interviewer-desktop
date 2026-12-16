// 中文：用真实整轮复盘数据展示一张紧凑、图表驱动的当前维度诊断卡。
import { ChartNoAxesCombined } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import {
  type ReviewDimensionId,
  getReviewScoreBand,
} from 'renderer/application/domain/replay/scoring';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS,
  formatCandidateSessionChange,
} from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

const clampPercent = (value: number) => Math.min(100, Math.max(0, value));
const CAPACITY_RING_CIRCUMFERENCE = 270.18;

type DimensionDistribution =
  CandidateSessionReviewReadyContract['report']['statistics']['dimensionDistributions'][ReviewDimensionId];

type DimensionSample = {
  cardId: string;
  order: number;
  questionTitle: string;
  score: number;
};

const CapacityRing = ({
  value,
  denominator,
  fraction,
  color,
  ariaLabel,
  testId,
  valueTestId,
}: {
  value: string;
  denominator: string;
  fraction: number;
  color: string;
  ariaLabel: string;
  testId: string;
  valueTestId?: string;
}) => (
  <div
    aria-label={ariaLabel}
    className="session-dimension-diagnosis__capacity-ring"
    data-diagnosis-capacity-ring
    data-diagnosis-ring-kind={testId}
    data-diagnosis-ring-size="large"
    data-diagnosis-score-ring={testId === 'score' ? '' : undefined}
    data-diagnosis-weight-chart={testId === 'weight' ? '' : undefined}
    data-diagnosis-opportunity-chart={testId === 'opportunity' ? '' : undefined}
    role="img"
  >
    <svg
      aria-hidden="true"
      className="session-dimension-diagnosis__ring"
      viewBox="0 0 100 100"
    >
      <circle
        className="session-dimension-diagnosis__ring-track"
        cx="50"
        cy="50"
        r="43"
      />
      <circle
        className="session-dimension-diagnosis__ring-value"
        cx="50"
        cy="50"
        r="43"
        stroke={color}
        strokeDasharray={CAPACITY_RING_CIRCUMFERENCE}
        strokeDashoffset={
          CAPACITY_RING_CIRCUMFERENCE * (1 - clampPercent(fraction * 100) / 100)
        }
        data-diagnosis-ring-fraction={fraction}
      />
    </svg>
    <span className="session-dimension-diagnosis__ring-center">
      <strong
        data-diagnosis-ring-value={valueTestId}
        data-diagnosis-score={testId === 'score' ? '' : undefined}
        data-diagnosis-weight={testId === 'weight' ? '' : undefined}
        data-diagnosis-opportunity={testId === 'opportunity' ? '' : undefined}
        style={{ color }}
      >
        {value}
      </strong>
      <small>{denominator}</small>
    </span>
  </div>
);

const DistributionChart = ({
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
    .map(sample => `${sample.questionTitle} ${sample.score} 分`)
    .join('，');
  const scoreOffset = (index: number) => ((index % 5) - 2) * 4;

  return (
    <section
      className="session-dimension-diagnosis__chart-column"
      data-diagnosis-chart
    >
      <div className="session-dimension-diagnosis__chart-heading">
        <h3>稳定范围</h3>
        <div className="session-dimension-diagnosis__range-meta">
          <span data-diagnosis-sample-count>
            {t('sessionReview.validSamples', {
              count: distribution.sampleCount,
            })}
          </span>
          <span data-diagnosis-volatility>波动 {distribution.volatility}</span>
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
        <span>均值 {distribution.average}</span>
      </p>
      <div
        aria-label={`逐题得分：${rangeDescription}。最小 ${distribution.minimum}${minimumSource ? `，来源 ${minimumSource}` : ''}，四分位区间 ${distribution.lowerQuartile.toFixed(1)} 至 ${distribution.upperQuartile.toFixed(1)}，平均 ${distribution.average}，最大 ${distribution.maximum}${maximumSource ? `，来源 ${maximumSource}` : ''}，波动 ${distribution.volatility}`}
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
                最低 {distribution.minimum}
                {minimumSource ? ` · ${minimumSource}` : ''}；最高{' '}
                {distribution.maximum}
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
                  {index === 0 ? '最低' : '最高'} {value} 分 ·{' '}
                  {index === 0
                    ? (minimumSource ?? '来源未知')
                    : (maximumSource ?? '来源未知')}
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
              <title>均值 {distribution.average}</title>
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
                {sample.questionTitle} · {sample.score} 分
              </title>
            </circle>
          ))}
        </svg>
      </div>
    </section>
  );
};

const StageChangeChart = ({
  distribution,
  scoreColor,
}: {
  distribution: DimensionDistribution;
  scoreColor: string;
}) => {
  const { t } = useTranslation('interview');
  const first = clampPercent(distribution.firstHalfAverage);
  const second = clampPercent(distribution.secondHalfAverage);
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
        <h3>前后变化</h3>
        <strong data-diagnosis-stage-change style={{ color: changeColor }}>
          {formatCandidateSessionChange(distribution.change)}
        </strong>
      </div>
      <svg
        aria-label={`前半段 ${distribution.firstHalfAverage}，后半段 ${distribution.secondHalfAverage}，${formatCandidateSessionChange(distribution.change)}`}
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

export const SessionDimensionDiagnosisCard = ({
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
    distribution.sampleCount >= 4 && dimensionSamples.length >= 4;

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
            <h3>关键指标</h3>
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
              <span>当前得分</span>
            </div>
            <div className="session-dimension-diagnosis__capacity-metric">
              <CapacityRing
                ariaLabel={`权重 ${leverage?.weight ?? 0}% / 总权重 100%`}
                color="var(--chart-1)"
                denominator="/100%"
                fraction={(leverage?.weight ?? 0) / 100}
                testId="weight"
                value={`${leverage?.weight ?? 0}%`}
              />
              <span>权重</span>
            </div>
            <div className="session-dimension-diagnosis__capacity-metric">
              <CapacityRing
                ariaLabel={`理论机会 ${(leverage?.opportunity ?? 0).toFixed(1)} / ${leverage?.weight ?? 0} 分`}
                color="var(--chart-3)"
                denominator={`/${leverage?.weight ?? 0}分`}
                fraction={
                  leverage?.weight
                    ? (leverage.opportunity ?? 0) / leverage.weight
                    : 0
                }
                testId="opportunity"
                value={(leverage?.opportunity ?? 0).toFixed(1)}
                valueTestId="opportunity"
              />
              <span>理论机会</span>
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
            <h3>稳定范围</h3>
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
            <h3>前后变化</h3>
            <p className="session-dimension-diagnosis__insufficient">
              {t('sessionReview.capabilityInsufficient')}
            </p>
          </section>
        )}
      </div>

      <footer className="session-dimension-diagnosis__ai-band">
        <div data-diagnosis-ai-summary>
          <span data-diagnosis-ai-label>AI 解读</span>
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

/** 中文：Storybook 中检查单张维度诊断卡的密度、图表对齐与主题材质。 */
export const SessionDimensionDiagnosisConcepts = ({
  review,
  activeDimensionId,
}: {
  review: CandidateSessionReviewReadyContract;
  activeDimensionId: ReviewDimensionId;
}) => (
  <main className="session-dimension-diagnosis-concepts">
    <SessionDimensionDiagnosisCard
      activeDimensionId={activeDimensionId}
      review={review}
    />
  </main>
);
