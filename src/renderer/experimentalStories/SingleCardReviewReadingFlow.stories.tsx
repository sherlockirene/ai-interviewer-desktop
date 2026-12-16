// 中文：用生产图表和诊断组件探索内容自适应的多卡片布局。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review';
import {
  REVIEW_DIMENSION_DEFINITIONS,
  type ReviewDimensionId,
  calculateImprovementOpportunities,
} from 'renderer/application/domain/replay/scoring';
import { SingleCardChartPanel } from 'renderer/features/interview/ui/reviewInsights/SingleCardChartPanel';
import { buildDimensionEvidence } from 'renderer/features/interview/ui/reviewInsights/__storybooks__/singleCardReadyFixtures';
import { SINGLE_CARD_OVERVIEW_TEXT as CHART_TEXT } from 'renderer/features/interview/ui/reviewInsights/singleCardOverviewText';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateCardReviewFixtures } from 'renderer/videoStories/interview/journey-v1/candidateCardReviewFixtures';
import { SingleCardReviewReadingFlowContribution } from './SingleCardReviewReadingFlowContribution';
import { SingleCardReviewReadingFlowDetails } from './SingleCardReviewReadingFlowDetails';
import { SingleCardReviewReadingFlowDimensionInsights } from './SingleCardReviewReadingFlowDimensionInsights';
import { SingleCardReviewReadingFlowHeader } from './SingleCardReviewReadingFlowHeader';
import { SingleCardReviewReadingFlowLeverage } from './SingleCardReviewReadingFlowLeverage';
import { SingleCardReviewReadingFlowRadar } from './SingleCardReviewReadingFlowRadar';
import type { ReadingFlowRadarStyle } from './SingleCardReviewReadingFlowRadarChart';
import { SingleCardReviewReadingFlowScoreRing } from './SingleCardReviewReadingFlowScoreRing';
import { SingleCardReviewReadingFlowSummary } from './SingleCardReviewReadingFlowSummary';
import './singleCardReviewReadingFlow.css';
import './singleCardReviewReadingFlowGroups.css';
import './singleCardReviewReadingFlowCharts.css';
import './singleCardReviewReadingFlowUnifiedMaterial.css';

const TEXT = {
  preview: '视觉探索 · 单题复盘',
  title: '单题复盘 · 多卡片布局',
  description: '相同复盘数据，调整卡片比例、标题与阅读顺序。',
  scope: '单题复盘',
  question:
    'Q5 · 请讲一次你主导的跨团队协作，重点说明关键取舍、个人行动与最终结果。',
  priority: { high: '高优先级', medium: '中优先级', low: '低优先级' },
  exactDescription: '五维得分 0–100，点击图例切换诊断。',
  contributionDescription: '实际贡献 / 权重上限，点击维度查看诊断。',
  leverageDescription: '结合分数缺口与权重，定位优先改进的维度。',
} as const;

const reviewFixture = candidateCardReviewFixtures.medium;
const cardReview = mergeCardReviewReady(
  {},
  {
    inputHash: 'storybook-single-card-reading-flow',
    inputCompleteness: 'with_candidate_answer',
    result: reviewFixture.output,
    generatedAt: Date.UTC(2026, 9, 1),
  }
).review;
const completeness = cardReview.insightCompleteness;
const completenessPercent = Math.round((completeness?.ratio ?? 0) * 100);
const completenessDescription = `字段覆盖 ${completeness?.completed ?? 0}/${completeness?.expected ?? 31} 项；完整度反映字段返回情况，不代表回答质量。`;
const evidence = buildDimensionEvidence(reviewFixture.output.dimensions);
const dimensions = REVIEW_DIMENSION_DEFINITIONS.map(({ id, weight }) => ({
  id,
  label: evidence.find(item => item.id === id)?.label ?? id,
  score: cardReview.scoreProfile?.dimensions[id].score,
  weight: weight * 100,
}));
const opportunities = calculateImprovementOpportunities(
  cardReview.dimensions ?? {}
);
const contributionItems = dimensions.map(item => ({
  ...item,
  maxValue: item.weight,
  toneValue: item.score,
  value: cardReview.scoreProfile?.contributions[item.id],
}));
const leverageItems = dimensions.flatMap(item =>
  typeof item.score === 'number'
    ? [
        {
          ...item,
          score: item.score,
          scoreGap: 100 - item.score,
          opportunity:
            opportunities.find(entry => entry.dimensionId === item.id)
              ?.opportunity ?? 0,
        },
      ]
    : []
);

/** 中文：仅保留当前维度选择等展示状态，评分由生产领域函数派生。 */
type ReadingFlowPalette = 'unified-polished';
type ReadingFlowRadarSize = 'compact' | 'balanced' | 'expanded';

const SingleCardReviewReadingFlow = ({
  palette,
  radarSize = 'balanced',
  radarStyle = 'semrush',
}: {
  palette?: ReadingFlowPalette;
  radarSize?: ReadingFlowRadarSize;
  radarStyle?: ReadingFlowRadarStyle;
}) => {
  const [activeId, setActiveId] = useState<ReviewDimensionId>(
    opportunities[0]?.dimensionId ?? 'relevance'
  );
  const active = reviewFixture.output.dimensions[activeId];
  const activeLabel =
    dimensions.find(item => item.id === activeId)?.label ?? '';
  const selectDimension = (id: string) => {
    if (REVIEW_DIMENSION_DEFINITIONS.some(item => item.id === id)) {
      setActiveId(id as ReviewDimensionId);
    }
  };

  return (
    <main
      className="single-card-review-reading-flow"
      data-single-card-review-reading-flow
      data-reading-palette={palette}
      data-radar-size={radarSize}
      data-radar-style={radarStyle}
    >
      <header className="single-card-review-reading-flow__intro">
        <p>{TEXT.preview}</p>
        <h1>{TEXT.title}</h1>
        <span>{TEXT.description}</span>
      </header>
      <section
        aria-label={TEXT.scope}
        className="single-card-review-reading-flow__report"
        data-reading-flow-card
      >
        <SingleCardReviewReadingFlowHeader
          completenessDescription={completenessDescription}
          completenessPercent={completenessPercent}
          priorityLabel={TEXT.priority[reviewFixture.output.priority]}
          question={TEXT.question}
        />
        <div className="single-card-review-reading-flow__body">
          <SingleCardReviewReadingFlowSummary
            expectedCapabilities={reviewFixture.output.expectedCapabilities}
            intent={reviewFixture.output.intent}
            reviewFocus={reviewFixture.output.reviewFocus}
            summary={reviewFixture.output.overall.summary}
          />
          <div
            className="single-card-review-reading-flow__bento single-card-review-reading-flow__charts"
            data-reading-chart-layout
          >
            <div
              className="single-card-review-reading-flow__stack single-card-review-reading-flow__chart-column"
              data-reading-primary-column
            >
              <SingleCardReviewReadingFlowRadar
                activeDimensionId={activeId}
                dimensions={dimensions}
                onDimensionSelect={selectDimension}
                radarStyle={radarStyle}
                totalScore={cardReview.scoreProfile?.totalScore}
              />
              <SingleCardReviewReadingFlowDimensionInsights
                activeContribution={
                  cardReview.scoreProfile?.contributions[activeId]
                }
                activeDimensionId={activeId}
                activeOpportunity={
                  opportunities.find(item => item.dimensionId === activeId)
                    ?.opportunity
                }
                dimensions={dimensions}
                guidance={active.detail.improvementAction}
              />
            </div>
            <div
              className="single-card-review-reading-flow__stack single-card-review-reading-flow__chart-column"
              data-reading-supporting-column
            >
              <div
                className="single-card-review-reading-flow__stack"
                data-reading-secondary-charts
              >
                <SingleCardChartPanel
                  className="reading-flow-contribution-panel"
                  description={TEXT.contributionDescription}
                  title={CHART_TEXT.contributionTitle}
                >
                  <SingleCardReviewReadingFlowContribution
                    activeItemId={activeId}
                    ariaLabel={CHART_TEXT.aria.weightedContribution}
                    items={contributionItems}
                    onSelect={selectDimension}
                  />
                </SingleCardChartPanel>
                <SingleCardChartPanel
                  className="reading-flow-score-panel"
                  description={TEXT.exactDescription}
                  title={CHART_TEXT.exactTitle}
                >
                  <SingleCardReviewReadingFlowScoreRing
                    activeItemId={activeId}
                    ariaLabel={CHART_TEXT.aria.exactScore}
                    items={dimensions.map(item => ({
                      ...item,
                      value: item.score,
                    }))}
                    onSelect={selectDimension}
                  />
                </SingleCardChartPanel>
              </div>
              <div data-reading-leverage-panel>
                <SingleCardChartPanel
                  className="reading-flow-leverage-panel"
                  description={TEXT.leverageDescription}
                  title={CHART_TEXT.candidateModeTitle}
                >
                  <SingleCardReviewReadingFlowLeverage
                    ariaLabel={CHART_TEXT.aria.improvementLeverage}
                    items={leverageItems}
                    onSelect={selectDimension}
                  />
                </SingleCardChartPanel>
              </div>
            </div>
          </div>
          <SingleCardReviewReadingFlowDetails
            activeDimensionId={activeId}
            detail={active.detail}
            dimensions={dimensions}
            evidence={active.evidence}
            fullRewrite={reviewFixture.output.overall.fullRewriteExample}
            label={activeLabel}
            onDimensionSelect={selectDimension}
          />
        </div>
      </section>
    </main>
  );
};

const meta = {
  title: 'Experimental/Single Card Review/Reading Flow',
  component: SingleCardReviewReadingFlow,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
        className="min-h-screen bg-[var(--background)] text-[var(--foreground)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof SingleCardReviewReadingFlow>;

export default meta;
type Story = StoryObj<typeof meta>;
/** 中文：两列内容独立顺排，可切换明暗查看卡片比例与阅读层级。 */
export const CandidateReady: Story = {};
/** 中文：统一中性卡片表面，以细边缘与微层次提升材质，不更改图表语义色。 */
export const UnifiedPolishedMaterial: Story = {
  name: '材质对比 · 统一中性表面',
  args: { palette: 'unified-polished' },
};

/** 中文：比较雷达卡较紧凑的占比与绘图区上限。 */
export const RadarSizeCompact: Story = {
  name: '雷达尺寸 · 紧凑',
  args: { palette: 'unified-polished', radarSize: 'compact' },
};

/** 中文：当前基准比例，作为紧凑与加大方案之间的参照。 */
export const RadarSizeBalanced: Story = {
  name: '雷达尺寸 · 基准',
  args: { palette: 'unified-polished', radarSize: 'balanced' },
};

/** 中文：扩大雷达卡占比与绘图区，观察信息密度及右侧图表空间。 */
export const RadarSizeExpanded: Story = {
  name: '雷达尺寸 · 加大',
  args: { palette: 'unified-polished', radarSize: 'expanded' },
};

/** 中文：紧凑雷达使用当前评分语义色与生产泛光，网格和填充保持克制。 */
export const RadarSoftApple: Story = {
  name: '雷达视觉 · 紧凑柔光',
  args: {
    palette: 'unified-polished',
    radarSize: 'compact',
    radarStyle: 'apple-soft',
  },
};
