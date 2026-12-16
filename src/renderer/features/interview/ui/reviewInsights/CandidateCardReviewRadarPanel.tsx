import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import { CandidateCardReviewMetricRing } from './CandidateCardReviewMetricRing';
import { CandidateCardReviewRadarPlot } from './CandidateCardReviewRadarPlot';
// 雷达、指标与行动说明使用独立同级卡片，共享当前维度状态。
import { SingleCardChartPanel } from './SingleCardChartPanel';
import type { SingleCardOverviewDimension } from './SingleCardOverviewGrid';
import { SINGLE_CARD_OVERVIEW_TEXT as OVERVIEW_TEXT } from './singleCardOverviewText';

interface CandidateCardReviewRadarPanelProps {
  /** 按模式切换数据解释，不改变已确认的图表结构。 */
  mode?: 'candidate' | 'interviewer';
  dimensions: SingleCardOverviewDimension[];
  totalScore?: number;
  activeDimensionId: string;
  onDimensionSelect: (id: string) => void;
  guidance: string;
  opportunity?: number;
}

const TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.metrics',
  {
    insightTitle: '维度洞察',
    score: '当前得分',
    weight: '总分权重',
    opportunity: '理论空间',
    value: '改善价值',
    interviewerOpportunity: '加权差值',
    interviewerOpportunityDescription:
      '按当前得分与维度权重折算，{{opportunity}} 分尚未计入当前总分；该数值不代表未来提分。',
    interviewerNoForecast: '由当前得分与权重计算的分差，不是未来提分预测。',
    interviewerGuidanceMissing: '当前维度的建议追问暂缺。',
    maximum: '满分 100',
    scoreDenominator: '/100',
    weightBasis: '占总评分',
    noForecast: '理论上限，不是提分预测。',
    contribution: '贡献',
    description: '点击维度，查看得分、证据与改进建议。',
    scale: '评分档位',
    guidance: OVERVIEW_TEXT.guidance,
    guidanceMissing: OVERVIEW_TEXT.guidanceMissing,
  }
);

const SCORE_BANDS = [
  { label: '<60', value: 40 },
  { label: '60–74', value: 65 },
  { label: '75–89', value: 80 },
  { label: '90–100', value: 95 },
];

/** 避免小数精度噪声，并在值缺失时使用正式图表的暂缺文案。 */
const displayScore = (value?: number) =>
  typeof value === 'number'
    ? Number(value.toFixed(1))
    : OVERVIEW_TEXT.radarDimensionMissing;

/** 展示独立雷达卡、三环洞察卡及两张同级行动说明卡。 */
export const CandidateCardReviewRadarPanel = ({
  mode = 'candidate',
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
  guidance,
  opportunity: calculatedOpportunity,
}: CandidateCardReviewRadarPanelProps) => {
  const active = dimensions.find(item => item.id === activeDimensionId);
  const maximum = active?.weight;
  const scoreColor =
    typeof active?.score === 'number'
      ? getScoreColor(active.score)
      : 'var(--ui-text-subtle)';
  const contribution =
    typeof active?.score === 'number' && typeof maximum === 'number'
      ? (active.score * maximum) / 100
      : undefined;
  const opportunity =
    calculatedOpportunity ??
    (typeof active?.score === 'number' && typeof maximum === 'number'
      ? (maximum * (100 - active.score)) / 100
      : undefined);
  const dimensionLabel = active?.label ?? OVERVIEW_TEXT.radarDimensionMissing;
  const weightCaption = translateI18nText(
    'interview',
    'reviewInsights.singleCard.metrics.weightCaption',
    '上限 {{maximum}} 分',
    { maximum: displayScore(maximum) }
  );
  const weightValueText =
    maximum === undefined
      ? String(OVERVIEW_TEXT.radarDimensionMissing)
      : translateI18nText(
          'interview',
          'reviewInsights.singleCard.metrics.weightPercent',
          '{{weight}}%',
          { weight: displayScore(maximum) }
        );
  const opportunityDenominator =
    maximum === undefined
      ? undefined
      : translateI18nText(
          'interview',
          'reviewInsights.singleCard.metrics.contributionDenominator',
          '/{{maximum}} 分',
          { maximum: displayScore(maximum) }
        );
  const contributionCaption = (
    <span>
      {TEXT.contribution} <b>{displayScore(contribution)}</b>
      {opportunityDenominator ?? ''}
    </span>
  );
  const scoreDescription = translateI18nText(
    'interview',
    'reviewInsights.singleCard.metrics.scoreDescription',
    '{{dimension}}当前得分 {{score}}/100；颜色沿用原评分档位。',
    { dimension: dimensionLabel, score: displayScore(active?.score) }
  );
  const weightDescription = translateI18nText(
    'interview',
    'reviewInsights.singleCard.metrics.weightDescription',
    '{{dimension}}占总评分 {{weight}}%；该维度最多贡献 {{maximum}} 分。权重是占比，不是完成进度。',
    {
      dimension: dimensionLabel,
      weight: displayScore(maximum),
      maximum: displayScore(maximum),
    }
  );
  const opportunityDescription = translateI18nText(
    'interview',
    mode === 'interviewer'
      ? 'reviewInsights.singleCard.metrics.interviewerOpportunityDescription'
      : 'reviewInsights.singleCard.metrics.opportunityDescription',
    mode === 'interviewer'
      ? '按当前得分与维度权重折算，{{opportunity}} 分尚未计入当前总分；该数值不代表未来提分。'
      : '在 {{maximum}} 分上限中，当前已贡献 {{contribution}} 分，剩余理论空间 {{opportunity}} 分。{{disclaimer}}',
    {
      maximum: displayScore(maximum),
      contribution: displayScore(contribution),
      opportunity: displayScore(opportunity),
      disclaimer: TEXT.noForecast,
    }
  );
  const opportunityPrefix = translateI18nText(
    'interview',
    'reviewInsights.singleCard.metrics.opportunityPrefix',
    '{{dimension}}理论上还可释放约 ',
    { dimension: dimensionLabel }
  );
  const opportunityTitle =
    mode === 'interviewer' ? TEXT.interviewerOpportunity : TEXT.opportunity;
  const opportunityNoForecast =
    mode === 'interviewer' ? TEXT.interviewerNoForecast : TEXT.noForecast;

  return (
    <div
      className="candidate-card-review-radar-layout"
      data-candidate-review-radar-layout
      data-review-mode={mode}
    >
      <SingleCardChartPanel
        className="candidate-card-review-radar"
        contentClassName="candidate-card-review-radar__content"
        description={TEXT.description}
        headerAccessory={
          <div
            aria-label={TEXT.scale}
            className="candidate-card-review-radar__scale"
          >
            {SCORE_BANDS.map(band => (
              <span key={band.label}>
                <span
                  aria-hidden="true"
                  className="candidate-card-review-radar__swatch"
                  style={{ background: getScoreColor(band.value) }}
                />
                {band.label}
              </span>
            ))}
          </div>
        }
        title={OVERVIEW_TEXT.radarTitle}
      >
        <div
          className="candidate-card-review-radar__stage"
          data-single-card-radar-stage
        >
          <CandidateCardReviewRadarPlot
            activeDimensionId={activeDimensionId}
            dimensions={dimensions}
            onDimensionSelect={onDimensionSelect}
            totalScore={totalScore}
          />
        </div>
      </SingleCardChartPanel>
      <SingleCardChartPanel
        className="candidate-card-review-radar__metrics-card"
        contentClassName="candidate-card-review-radar__metrics-content"
        headerAccessory={
          <div
            className="candidate-card-review-radar__focus"
            data-candidate-review-radar-focus
          >
            <span>{OVERVIEW_TEXT.activeDimension}</span>
            <strong>{dimensionLabel}</strong>
          </div>
        }
        title={TEXT.insightTitle}
      >
        <div
          className="candidate-card-review-radar__metrics"
          data-candidate-review-radar-metrics
        >
          <CandidateCardReviewMetricRing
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
          <CandidateCardReviewMetricRing
            caption={weightCaption}
            color="var(--reading-weight-ink)"
            denominator={TEXT.weightBasis}
            description={weightDescription}
            kind="weight"
            label={TEXT.weight}
            maximum={100}
            value={maximum}
            valueText={weightValueText}
          />
          <CandidateCardReviewMetricRing
            caption={contributionCaption}
            color="var(--ui-status-warning)"
            contribution={contribution}
            denominator={opportunityDenominator}
            description={opportunityDescription}
            kind="opportunity"
            label={opportunityTitle}
            maximum={maximum}
            value={opportunity}
            valueText={String(displayScore(opportunity))}
          />
        </div>
      </SingleCardChartPanel>
      <div className="candidate-card-review-radar__explanations">
        <section
          className="candidate-card-review-radar__explanation-card"
          data-active-guidance
          data-candidate-review-insight-card="guidance"
        >
          <h4>
            {mode === 'interviewer'
              ? OVERVIEW_TEXT.interviewerGuidance
              : OVERVIEW_TEXT.guidance}
          </h4>
          <p>
            {guidance ||
              (mode === 'interviewer'
                ? TEXT.interviewerGuidanceMissing
                : OVERVIEW_TEXT.guidanceMissing)}
          </p>
        </section>
        <section
          className="candidate-card-review-radar__explanation-card"
          data-candidate-review-insight-card="value"
          data-leverage-conclusion
        >
          <h4>{mode === 'interviewer' ? opportunityTitle : TEXT.value}</h4>
          {mode === 'interviewer' ? (
            <p>
              {OVERVIEW_TEXT.interviewerWeightedGapPrefix}
              <b>{dimensionLabel}</b>
              {OVERVIEW_TEXT.interviewerWeightedGapMiddle}
              <b>{displayScore(opportunity)}</b>
              {OVERVIEW_TEXT.interviewerWeightedGapSuffix}
            </p>
          ) : (
            <p>
              {opportunityPrefix}
              <b>{displayScore(opportunity)}</b>
              {OVERVIEW_TEXT.candidateLeverageSuffix}
            </p>
          )}
          <small>{opportunityNoForecast}</small>
        </section>
      </div>
    </div>
  );
};
