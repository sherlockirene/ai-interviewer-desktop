// 单题复盘图表区：主雷达与右侧三图使用同一维度选择状态。
import { useTranslation } from 'react-i18next';
import {
  ImprovementLeverageChart,
  ScoreRingChart,
  WeightedContributionChart,
} from 'renderer/shared/ui/primitives/charts';
import { CandidateCardReviewRadarPanel } from './CandidateCardReviewRadarPanel';
import { SingleCardChartPanel } from './SingleCardChartPanel';
import type { SingleCardOverviewDimension } from './SingleCardOverviewGrid';
import { SINGLE_CARD_OVERVIEW_TEXT as TEXT } from './singleCardOverviewText';

interface CandidateCardReviewOverviewProps {
  /** 图表数据的解释语义；布局视觉在候选人与面试官模式间共用。 */
  mode?: 'candidate' | 'interviewer';
  dimensions: SingleCardOverviewDimension[];
  totalScore?: number;
  activeDimensionId: string;
  onDimensionSelect: (id: string) => void;
  activeGuidance: { text: string };
  activeOpportunity?: number;
}

/** 采用已验证的贡献、精确分值和改进杠杆图表原语。 */
export const CandidateCardReviewOverview = ({
  mode = 'candidate',
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
  activeGuidance,
  activeOpportunity,
}: CandidateCardReviewOverviewProps) => {
  const { t } = useTranslation('interview');
  const scoredDimensions = dimensions.filter(
    (item): item is SingleCardOverviewDimension & { score: number } =>
      typeof item.score === 'number'
  );

  return (
    <section
      className="candidate-card-review-overview"
      data-candidate-review-overview
      data-single-card-overview
    >
      <div
        className="candidate-card-review-overview__charts"
        data-candidate-review-charts
      >
        <CandidateCardReviewRadarPanel
          activeDimensionId={activeDimensionId}
          dimensions={dimensions}
          guidance={activeGuidance.text}
          mode={mode}
          onDimensionSelect={onDimensionSelect}
          opportunity={activeOpportunity}
          totalScore={totalScore}
        />
        <div className="candidate-card-review-overview__stack">
          <div data-candidate-secondary-chart="contribution">
            <SingleCardChartPanel
              description={TEXT.contributionDescription}
              title={TEXT.contributionTitle}
            >
              <WeightedContributionChart
                ariaLabel={TEXT.aria.weightedContribution}
                height="100%"
                items={dimensions.map(item => ({
                  id: item.id,
                  label: item.label,
                  maxValue: item.weight,
                  toneValue: item.score,
                  value:
                    typeof item.score === 'number'
                      ? (item.score * item.weight) / 100
                      : undefined,
                }))}
                onSelect={onDimensionSelect}
              />
            </SingleCardChartPanel>
          </div>
          <div data-candidate-secondary-chart="score">
            <SingleCardChartPanel
              description={TEXT.exactDescription}
              title={TEXT.exactTitle}
            >
              <ScoreRingChart
                activeItemId={activeDimensionId}
                ariaLabel={TEXT.aria.exactScore}
                height="100%"
                items={dimensions.map(item => ({
                  id: item.id,
                  label: item.label,
                  value: item.score,
                }))}
                onSelect={onDimensionSelect}
              />
            </SingleCardChartPanel>
          </div>
          <div data-candidate-secondary-chart="leverage">
            <SingleCardChartPanel
              description={
                mode === 'interviewer'
                  ? TEXT.interviewerLeverageDescription
                  : TEXT.candidateModeDescription
              }
              title={
                mode === 'interviewer'
                  ? TEXT.interviewerLeverageTitle
                  : TEXT.candidateModeTitle
              }
            >
              <ImprovementLeverageChart
                ariaLabel={
                  mode === 'interviewer'
                    ? TEXT.aria.interviewerScoreGap
                    : TEXT.aria.improvementLeverage
                }
                height="100%"
                items={scoredDimensions.map(item => ({
                  id: item.id,
                  label: item.label,
                  opportunity: (item.weight * (100 - item.score)) / 100,
                  score: item.score,
                  scoreGap: 100 - item.score,
                  weight: item.weight,
                }))}
                onSelect={onDimensionSelect}
                opportunityTooltipLabel={
                  mode === 'interviewer'
                    ? t(
                        'reviewInsights.singleCard.overview.interviewerOpportunityTooltip'
                      )
                    : t(
                        'reviewInsights.singleCard.overview.candidateOpportunityTooltip'
                      )
                }
                presentation="labeled"
              />
            </SingleCardChartPanel>
          </div>
        </div>
      </div>
    </section>
  );
};
