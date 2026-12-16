// 中文：实验雷达主图独立成卡，评分数据与选择状态由调用方传入。
import { Info } from 'lucide-react';
import { SingleCardChartPanel } from 'renderer/features/interview/ui/reviewInsights/SingleCardChartPanel';
import { SINGLE_CARD_OVERVIEW_TEXT as TEXT } from 'renderer/features/interview/ui/reviewInsights/singleCardOverviewText';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import {
  SingleCardReviewReadingFlowRadarPlot,
  type SingleCardReviewReadingFlowRadarPlotProps,
} from './SingleCardReviewReadingFlowRadarPlot';

/** 中文：仅包含雷达图所需的既有维度与选择状态。 */
export interface SingleCardReviewReadingFlowRadarProps
  extends SingleCardReviewReadingFlowRadarPlotProps {}

const SCORE_BANDS = [
  { label: '<60', score: 40 },
  { label: '60–74', score: 65 },
  { label: '75–89', score: 80 },
  { label: '90–100', score: 95 },
];
const RADAR_READING_HINT = '查看能力均衡度，点击得分查看诊断。';

/** 中文：雷达只承载整体轮廓，数字与文字解读在相邻卡片中呈现。 */
export const SingleCardReviewReadingFlowRadar = ({
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
  radarStyle,
}: SingleCardReviewReadingFlowRadarProps) => (
  <div data-reading-radar-panel>
    <SingleCardChartPanel
      className="reading-flow-radar"
      description={RADAR_READING_HINT}
      headerAccessory={
        <button
          aria-label={TEXT.radarDescription}
          className="reading-flow-radar__help"
          data-reading-radar-help
          title={TEXT.radarDescription}
          type="button"
        >
          <Info aria-hidden="true" size={16} />
        </button>
      }
      title={TEXT.radarTitle}
    >
      <div aria-label="评分档位" className="reading-flow-radar__scale">
        {SCORE_BANDS.map(({ label, score }) => (
          <span key={label}>
            <span
              aria-hidden="true"
              className="reading-flow-chart-swatch"
              style={{ background: getScoreColor(score) }}
            />
            {label}
          </span>
        ))}
      </div>
      <div className="reading-flow-radar__stage" data-single-card-radar-stage>
        <SingleCardReviewReadingFlowRadarPlot
          activeDimensionId={activeDimensionId}
          dimensions={dimensions}
          onDimensionSelect={onDimensionSelect}
          radarStyle={radarStyle}
          totalScore={totalScore}
        />
      </div>
    </SingleCardChartPanel>
  </div>
);
