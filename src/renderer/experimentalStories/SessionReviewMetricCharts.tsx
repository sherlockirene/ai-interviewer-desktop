// 中文：整轮顶部指标以独立弱卡呈现，图形只映射 Ready 合同中的现有统计。
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS,
  CANDIDATE_SESSION_SCORE_BAND_LABELS,
  formatCandidateSessionChange,
  formatCandidateSessionRatio,
  getCandidateSessionStabilityLabel,
} from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

interface SessionReviewMetricChartsProps {
  /** Ready 态整轮报告；不创建新的业务指标或模拟数据。 */
  review: CandidateSessionReviewReadyContract;
}

/** 中文：展示总分、覆盖、逐题变化、波动和当前强项五项既有指标。 */
export const SessionReviewMetricCharts = ({
  review,
}: SessionReviewMetricChartsProps) => {
  const { t } = useTranslation('interview');
  const { aggregate, statistics } = review.report;
  const totalScores = statistics.scoreTrend.map(point => point.value);
  const scoreMinimum = totalScores.length > 0 ? Math.min(...totalScores) : 0;
  const scoreMaximum = totalScores.length > 0 ? Math.max(...totalScores) : 0;
  const strongestScore =
    aggregate.dimensionAverages[statistics.strongestDimensionId];
  const dimensionScores = REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: CANDIDATE_SESSION_DIMENSION_LABELS[definition.id],
    score: aggregate.dimensionAverages[definition.id],
  }));
  const trendPoints = statistics.scoreTrend.map((point, index) => ({
    ...point,
    x:
      statistics.scoreTrend.length > 1
        ? 4 + (index / (statistics.scoreTrend.length - 1)) * 40
        : 24,
    y: 40 - (point.value / 100) * 32,
  }));
  const trendLine = trendPoints.map(point => `${point.x},${point.y}`).join(' ');
  const spreadPoints = statistics.scoreTrend.map((point, index) => ({
    ...point,
    x: 4 + (point.value / 100) * 40,
    y: 8 + (index % 4) * 10,
  }));
  const dimensionAriaLabel = dimensionScores
    .map(item => `${item.label} ${item.score}`)
    .join(' · ');

  return (
    <section
      aria-label={t('sessionReview.metricsAria')}
      className="session-review-kpi-grid"
      data-session-kpi-grid
    >
      <article data-session-kpi-card="metric">
        <div data-session-kpi-copy>
          <p data-session-kpi-label>{t('sessionReview.overallScore')}</p>
          <p data-session-kpi-value>{aggregate.overallScore}</p>
          <p data-session-kpi-detail>
            {CANDIDATE_SESSION_SCORE_BAND_LABELS[aggregate.scoreBand]}
          </p>
        </div>
        <div
          aria-label={`${t('sessionReview.overallScore')} ${aggregate.overallScore} / 100`}
          data-session-kpi-visual="overall-score"
          role="img"
        >
          <svg aria-hidden="true" viewBox="0 0 48 48">
            <circle
              cx="24"
              cy="24"
              data-session-kpi-ring-track
              pathLength="100"
              r="17.5"
            />
            <circle
              cx="24"
              cy="24"
              data-session-kpi-ring-progress
              pathLength="100"
              r="17.5"
              strokeDasharray={`${aggregate.overallScore} 100`}
              style={{ stroke: getScoreColor(aggregate.overallScore) }}
              transform="rotate(-90 24 24)"
            />
          </svg>
        </div>
      </article>

      <article data-session-kpi-card="metric">
        <div data-session-kpi-copy>
          <p data-session-kpi-label>{t('sessionReview.coverage')}</p>
          <p data-session-kpi-value>
            {formatCandidateSessionRatio(aggregate.coverageRatio)}
          </p>
          <p data-session-kpi-detail>
            {t('sessionReview.coverageKpiDetail', {
              excluded: aggregate.excludedCardIds.length,
              valid: aggregate.validCardCount,
              total: aggregate.totalCardCount,
            })}
          </p>
        </div>
        <div
          aria-label={`${t('sessionReview.coverage')} ${aggregate.validCardCount} / ${aggregate.totalCardCount}`}
          data-session-kpi-visual="coverage"
          role="img"
        >
          {review.report.cards.map(card => (
            <span
              data-session-kpi-coverage-dot
              data-included={card.included ? 'true' : 'false'}
              key={card.cardId}
            />
          ))}
        </div>
      </article>

      <article data-session-kpi-card="metric">
        <div data-session-kpi-copy>
          <p data-session-kpi-label>{t('sessionReview.sessionChange')}</p>
          <p data-session-kpi-value>
            {formatCandidateSessionChange(statistics.scoreChange)}
          </p>
          <p data-session-kpi-detail>
            {t('sessionReview.firstLastDifference')}
          </p>
        </div>
        <svg
          aria-label={statistics.scoreTrend
            .map(point => `Q${point.order} ${point.value}`)
            .join(', ')}
          data-session-kpi-visual="score-trend"
          role="img"
          viewBox="0 0 48 48"
        >
          <polyline data-session-kpi-line points={trendLine} />
          {trendPoints.map(point => (
            <circle
              cx={point.x}
              cy={point.y}
              data-session-kpi-point={point.cardId}
              data-score={point.value}
              key={point.cardId}
              r="1.8"
              style={{ fill: getScoreColor(point.value) }}
            />
          ))}
        </svg>
      </article>

      <article data-session-kpi-card="metric">
        <div data-session-kpi-copy>
          <p data-session-kpi-label>{t('sessionReview.stability')}</p>
          <p data-session-kpi-value>
            {getCandidateSessionStabilityLabel(statistics.scoreVolatility)}
          </p>
          <p data-session-kpi-detail>
            {t('sessionReview.standardDeviation', {
              value: statistics.scoreVolatility,
            })}
          </p>
        </div>
        <svg
          aria-label={`${t('sessionReview.stability')} ${scoreMinimum}–${scoreMaximum}; ${t('sessionReview.standardDeviation', { value: statistics.scoreVolatility })}`}
          data-session-kpi-visual="score-spread"
          role="img"
          viewBox="0 0 48 48"
        >
          <line
            data-session-kpi-range
            x1={4 + (scoreMinimum / 100) * 40}
            x2={4 + (scoreMaximum / 100) * 40}
            y1="24"
            y2="24"
          />
          {spreadPoints.map(point => (
            <circle
              cx={point.x}
              cy={point.y}
              data-session-kpi-point={point.cardId}
              data-score={point.value}
              key={point.cardId}
              r="2.3"
              style={{ fill: getScoreColor(point.value) }}
            />
          ))}
        </svg>
      </article>

      <article data-session-kpi-card="metric">
        <div data-session-kpi-copy>
          <p data-session-kpi-label>{t('sessionReview.currentStrength')}</p>
          <p data-session-kpi-value>
            {
              CANDIDATE_SESSION_DIMENSION_LABELS[
                statistics.strongestDimensionId
              ]
            }
          </p>
          <p data-session-kpi-detail>
            {t('sessionReview.currentStrengthScore', { value: strongestScore })}
          </p>
        </div>
        <svg
          aria-label={dimensionAriaLabel}
          data-session-kpi-visual="strongest-dimension"
          role="img"
          viewBox="0 0 48 48"
        >
          <line
            data-session-kpi-dimension-baseline
            x1="3"
            x2="45"
            y1="43"
            y2="43"
          />
          {dimensionScores.map((item, index) => {
            const height = (item.score / 100) * 31;
            return (
              <rect
                data-session-kpi-dimension-bar={item.id}
                height={height}
                key={item.id}
                rx="2"
                style={{ fill: getScoreColor(item.score) }}
                width="5"
                x={4 + index * 9}
                y={42 - height}
              />
            );
          })}
        </svg>
      </article>
    </section>
  );
};
