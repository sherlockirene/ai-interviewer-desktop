// 中文：维度指标与建议在独立弱卡中并列展示，复用同一选中维度。
import type { SingleCardOverviewDimension } from 'renderer/features/interview/ui/reviewInsights/SingleCardOverviewGrid';
import { SINGLE_CARD_OVERVIEW_TEXT as CHART_TEXT } from 'renderer/features/interview/ui/reviewInsights/singleCardOverviewText';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import { SingleCardReviewReadingFlowMetricRing } from './SingleCardReviewReadingFlowMetricRing';

const TEXT = {
  title: '维度洞察',
  currentDimension: CHART_TEXT.activeDimension,
  score: '当前得分',
  weight: CHART_TEXT.weight,
  opportunity: CHART_TEXT.improvementSpace,
  value: '改善价值',
  maximum: '满分 100',
  scoreDenominator: '/100',
  weightBasis: '占总评分',
  noForecast: '理论上限，不是提分预测。',
  contribution: CHART_TEXT.contributionScore,
  missing: CHART_TEXT.radarDimensionMissing,
  guidance: CHART_TEXT.guidance,
  guidanceMissing: CHART_TEXT.guidanceMissing,
  candidateLeverageSuffix: CHART_TEXT.candidateLeverageSuffix,
} as const;

/** 中文：展示所选维度的得分、权重、贡献与解释性内容。 */
export interface SingleCardReviewReadingFlowDimensionInsightsProps {
  dimensions: SingleCardOverviewDimension[];
  activeDimensionId: string;
  activeContribution?: number;
  activeOpportunity?: number;
  guidance: string;
}

/** 中文：保持计量单位与缺失值语义，缺值不伪装成零分。 */
const displayScore = (value?: number) =>
  typeof value === 'number' ? Number(value.toFixed(1)) : TEXT.missing;

/** 中文：指标与两段说明分层成卡，数据保持联动且不改变评分语义。 */
export const SingleCardReviewReadingFlowDimensionInsights = ({
  dimensions,
  activeDimensionId,
  activeContribution,
  activeOpportunity,
  guidance,
}: SingleCardReviewReadingFlowDimensionInsightsProps) => {
  const active = dimensions.find(item => item.id === activeDimensionId);
  const maximum = active?.weight;
  const dimensionLabel = active?.label ?? TEXT.missing;
  const scoreColor =
    typeof active?.score === 'number'
      ? getScoreColor(active.score)
      : 'var(--ui-text-subtle)';
  const scoreDescription = `${dimensionLabel}当前得分 ${displayScore(active?.score)}/100；颜色沿用原评分档位。`;
  const weightDescription = `${dimensionLabel}占总评分 ${displayScore(maximum)}%；该维度最多贡献 ${displayScore(maximum)} 分。权重是占比，不是完成进度。`;
  const opportunityDescription = `在 ${displayScore(maximum)} 分上限中，当前已贡献 ${displayScore(activeContribution)} 分，剩余理论空间 ${displayScore(activeOpportunity)} 分。${TEXT.noForecast}`;
  const opportunityDenominator =
    maximum === undefined ? undefined : `/${displayScore(maximum)}分`;

  return (
    <div
      className="reading-flow-dimension-insights"
      data-reading-dimension-insights
    >
      <section
        className="single-card-review-reading-flow__pane reading-flow-dimension-insights__metric-card"
        data-reading-metric-summary
      >
        <header>
          <h4>{TEXT.title}</h4>
          <p data-reading-insight-focus>
            <span>{TEXT.currentDimension}</span>
            <b>{dimensionLabel}</b>
          </p>
        </header>
        <aside
          aria-label="当前维度解读"
          className="reading-flow-radar__inspector"
          data-reading-radar-inspector
        >
          <div
            className="reading-flow-radar__metrics"
            data-reading-radar-metrics
          >
            <SingleCardReviewReadingFlowMetricRing
              caption={TEXT.maximum}
              color={scoreColor}
              denominator={TEXT.scoreDenominator}
              description={scoreDescription}
              kind="score"
              label={TEXT.score}
              maximum={100}
              value={active?.score}
              valueText={String(displayScore(active?.score))}
            />
            <SingleCardReviewReadingFlowMetricRing
              caption={`上限 ${displayScore(maximum)} 分`}
              color="var(--reading-weight-ink)"
              denominator={TEXT.weightBasis}
              description={weightDescription}
              kind="weight"
              label={TEXT.weight}
              maximum={100}
              value={maximum}
              valueText={
                maximum === undefined
                  ? TEXT.missing
                  : `${displayScore(maximum)}%`
              }
            />
            <SingleCardReviewReadingFlowMetricRing
              caption={
                <span>
                  {TEXT.contribution}{' '}
                  <b data-radar-active-contribution>
                    {displayScore(activeContribution)}
                  </b>
                  /{displayScore(maximum)} 分
                </span>
              }
              color="var(--ui-status-warning)"
              contribution={activeContribution}
              denominator={opportunityDenominator}
              description={opportunityDescription}
              kind="opportunity"
              label={TEXT.opportunity}
              maximum={maximum}
              value={activeOpportunity}
              valueText={String(displayScore(activeOpportunity))}
            />
          </div>
        </aside>
      </section>
      <div
        className="reading-flow-radar__explanations"
        data-reading-radar-explanations
      >
        <section
          className="single-card-review-reading-flow__pane reading-flow-radar__guidance"
          data-active-guidance
          data-reading-radar-explanation-card
        >
          <h5>{TEXT.guidance}</h5>
          <p>{guidance || TEXT.guidanceMissing}</p>
        </section>
        <section
          className="single-card-review-reading-flow__pane reading-flow-radar__opportunity"
          data-leverage-conclusion
          data-reading-radar-explanation-card
        >
          <h5>{TEXT.value}</h5>
          <p>
            {dimensionLabel}理论上还可释放约{' '}
            <b>{displayScore(activeOpportunity)}</b>
            {TEXT.candidateLeverageSuffix}
          </p>
          <small>{TEXT.noForecast}</small>
        </section>
      </div>
    </div>
  );
};
