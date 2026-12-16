// 面试者整轮复盘的报告概览与诊断区块。
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  ImprovementLeverageChart,
  SessionTrendChart,
} from 'renderer/shared/ui/primitives/charts';

import {
  CANDIDATE_SESSION_DIMENSION_LABELS as DIMENSION_LABELS,
  CANDIDATE_SESSION_TREND_COLORS as DIMENSION_TREND_COLORS,
  CandidateSessionChartPanel as SessionChartPanel,
} from './CandidateSessionReviewPresentation';
import { CandidateSessionTrendNarrative } from './CandidateSessionTrendNarrative';

import { CandidateSessionAggregateCharts } from './CandidateSessionAggregateCharts';
import { CandidateSessionDimensionDiagnosis } from './CandidateSessionDimensionDiagnosis';
import { CandidateSessionMetrics } from './CandidateSessionMetrics';
import { CandidateSessionOverviewRadar } from './CandidateSessionOverviewRadar';
/** CandidateSessionReviewOverview 的展示与联动参数。 */
export interface CandidateSessionReviewOverviewProps {
  /** 已完成聚合与 AI 叙事映射的整轮复盘生产数据。 */
  review: CandidateSessionReviewReadyContract;
  /** 当前联动选中的题目 ID。 */
  activeCardId: string;
  /** 当前联动选中的五维评分 ID。 */
  activeDimensionId: ReviewDimensionId;
  /** 用户选择题目后更新入口层状态。 */
  onCardSelect: (/** 稳定题目 ID。 */ cardId: string) => void;
  /** 用户选择维度后更新入口层状态。 */
  onDimensionSelect: (
    /** 稳定五维评分 ID。 */ dimensionId: ReviewDimensionId
  ) => void;
}

/** 组合已确认的整轮概览，所有图表共用入口层联动状态。 */
export const CandidateSessionReviewOverview = ({
  review,
  activeCardId,
  activeDimensionId,
  onCardSelect,
  onDimensionSelect,
}: CandidateSessionReviewOverviewProps) => {
  const { t } = useTranslation('interview');
  const setActiveCardId = onCardSelect;
  const setActiveDimensionId = onDimensionSelect;
  const { cards, statistics, narrative } = review.report;
  const includedCards = cards.filter(card => card.included && card.dimensions);
  const activeCard =
    cards.find(card => card.cardId === activeCardId) ?? includedCards[0];
  const selectedTrendLabel = DIMENSION_LABELS[activeDimensionId];
  const activeDistribution =
    statistics.dimensionDistributions[activeDimensionId];

  const trendItems = statistics.scoreTrend.map(point => ({
    id: point.cardId,
    label: `Q${point.order}`,
    value: point.dimensions[activeDimensionId],
  }));
  const dimensionTrendSeries = REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: DIMENSION_LABELS[definition.id],
    color: DIMENSION_TREND_COLORS[definition.id],
    items: statistics.scoreTrend.map(point => ({
      id: point.cardId,
      label: `Q${point.order}`,
      value: point.dimensions[definition.id],
    })),
  }));
  const activeDimensionTrendStatistics = {
    scoreTrend: statistics.scoreTrend.map(point => ({
      ...point,
      value: point.dimensions[activeDimensionId],
    })),
    scoreVolatility: activeDistribution.volatility,
  };
  const trendNarrative = (
    <CandidateSessionTrendNarrative
      aiExplanation={narrative.trendExplanation}
      layout="separate-cards"
      statistics={activeDimensionTrendStatistics}
    />
  );

  return (
    <>
      <CandidateSessionMetrics review={review} />
      <CandidateSessionOverviewRadar
        review={review}
        activeDimensionId={activeDimensionId}
        onDimensionSelect={onDimensionSelect}
      />
      <CandidateSessionAggregateCharts review={review} />
      <div data-session-dimension-diagnosis>
        <CandidateSessionDimensionDiagnosis
          review={review}
          activeDimensionId={activeDimensionId}
        />
      </div>
      <section data-session-report-overview>
        <SessionChartPanel
          accessory={
            <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
              {t('sessionReview.currentPrefix', {
                value: selectedTrendLabel,
              })}
            </span>
          }
          className="xl:col-span-6"
          kind="trend"
          description={t('sessionReview.trendDescription')}
          title={t('sessionReview.trendTitle')}
        >
          <SessionTrendChart
            activeItemId={activeCard?.cardId}
            activeSeriesId={activeDimensionId}
            ariaLabel={t('sessionReview.trendAria', {
              dimension: selectedTrendLabel,
            })}
            height={248}
            focusSelectedSeries
            totalScoreSeries={{
              label: t('sessionReview.totalScoreSeriesTitle'),
              description: t('sessionReview.totalScoreSeriesDescription'),
              items: statistics.scoreTrend.map(point => ({
                id: point.cardId,
                label: `Q${point.order}`,
                value: point.value,
              })),
            }}
            items={trendItems}
            onSelect={setActiveCardId}
            onSeriesSelect={id => setActiveDimensionId(id as ReviewDimensionId)}
            series={dimensionTrendSeries}
            seriesLabel={selectedTrendLabel}
          />
        </SessionChartPanel>

        <div
          className="grid min-w-0 gap-x-3 gap-y-2 xl:col-span-7"
          data-session-review-trend-insights
        >
          <svg
            aria-hidden="true"
            className="h-[18px] w-full text-[color:var(--ui-border)]"
            data-session-review-trend-connector
            focusable="false"
            viewBox="0 0 100 18"
            preserveAspectRatio="none"
          >
            <path d="M25 0V18 M75 0V18" />
          </svg>
          <div
            className="grid min-w-0 gap-3 md:grid-cols-2"
            data-session-review-trend-insight-cards
          >
            {trendNarrative}
          </div>
        </div>

        <SessionChartPanel
          className="xl:col-span-6"
          kind="leverage"
          description={t('sessionReview.leverageDescription')}
          title={t('sessionReview.leverageTitle')}
        >
          <ImprovementLeverageChart
            ariaLabel={t('sessionReview.leverageAria')}
            height="100%"
            presentation="labeled"
            itemColors={DIMENSION_TREND_COLORS}
            items={statistics.improvementLeverage.map(item => ({
              id: item.dimensionId,
              label: DIMENSION_LABELS[item.dimensionId],
              weight: item.weight,
              scoreGap: item.scoreGap,
              opportunity: item.opportunity,
              score: item.score,
            }))}
            onSelect={id => setActiveDimensionId(id as ReviewDimensionId)}
          />
          <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {t('sessionReview.priorityLeverage', {
              amount: statistics.improvementLeverage[0].opportunity.toFixed(1),
              dimension:
                DIMENSION_LABELS[statistics.improvementLeverage[0].dimensionId],
            })}
          </p>
        </SessionChartPanel>
      </section>
      <section
        className="grid gap-3 md:grid-cols-3"
        data-session-report-conclusions
      >
        {[
          [t('sessionReview.overallConclusion'), narrative.overallSummary],
          [
            t('sessionReview.stableStrengths'),
            narrative.stableStrengths.join(t('sessionReview.listSeparator')),
          ],
          [
            t('sessionReview.recurringGaps'),
            narrative.recurringGaps.join(t('sessionReview.listSeparator')),
          ],
        ].map(([title, text]) => (
          <article
            className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3"
            key={title}
          >
            <h4 className="text-xs font-medium text-[var(--ui-text-primary)]">
              {title}
            </h4>
            <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
              {text}
            </p>
          </article>
        ))}
      </section>
    </>
  );
};
