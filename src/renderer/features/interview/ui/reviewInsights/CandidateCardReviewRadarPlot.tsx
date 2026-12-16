// 单题复盘主雷达图；按绘图区短边定尺寸，保留评分图表原有光晕。
import { useEffect, useRef, useState } from 'react';
import {
  RadarScoreChart,
  getScoreColor,
  getScoreTone,
} from 'renderer/shared/ui/primitives/charts';
import type { SingleCardOverviewDimension } from './SingleCardOverviewGrid';
import { SINGLE_CARD_OVERVIEW_TEXT as TEXT } from './singleCardOverviewText';

interface CandidateCardReviewRadarPlotProps {
  dimensions: SingleCardOverviewDimension[];
  totalScore?: number;
  activeDimensionId: string;
  onDimensionSelect: (id: string) => void;
}

/** 真实 RadarScoreChart 使用布局尺寸绘制，避免页面缩放造成图形与中心错位。 */
export const CandidateCardReviewRadarPlot = ({
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
}: CandidateCardReviewRadarPlotProps) => {
  const plotRef = useRef<HTMLDivElement>(null);
  const [plotSize, setPlotSize] = useState(360);
  const [plotWidth, setPlotWidth] = useState(480);
  const tone =
    typeof totalScore === 'number' ? getScoreTone(totalScore) : undefined;

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return undefined;
    const measure = () => {
      const width = plot.clientWidth;
      const size = Math.min(plot.clientWidth, plot.clientHeight);
      if (width > 0)
        setPlotWidth(current => (current === width ? current : width));
      if (size > 0) setPlotSize(current => (current === size ? current : size));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);
  const compactRadius = plotWidth <= 330 ? 45 : plotWidth <= 450 ? 50 : 72;

  return (
    <div
      className="candidate-card-review-radar__plot"
      data-single-card-radar-plot
      ref={plotRef}
    >
      <div className="candidate-card-review-radar__canvas">
        <RadarScoreChart
          activeItemId={activeDimensionId}
          ariaLabel={TEXT.aria.radar}
          compactRadius={compactRadius}
          emphasizeOuterBoundary
          emptyMessage={TEXT.radarEmpty}
          height={plotSize}
          items={dimensions.map(item => ({
            ...item,
            max: 100,
            value: item.score,
          }))}
          layout="compact"
          missingValueLabel={TEXT.radarDimensionMissing}
          onSelect={onDimensionSelect}
        />
      </div>
      <div
        aria-hidden="true"
        className="candidate-card-review-radar__center"
        data-radar-center
      >
        <span>{TEXT.totalScore}</span>
        <div data-total-score>
          <strong
            style={{
              color:
                typeof totalScore === 'number'
                  ? getScoreColor(totalScore)
                  : undefined,
            }}
          >
            {totalScore ?? TEXT.totalScoreMissing}
          </strong>
          <small>{TEXT.totalScoreMaximum}</small>
        </div>
        {tone ? <span>{TEXT.scoreBand[tone]}</span> : null}
      </div>
      <div className="sr-only" data-radar-summary>
        <span>{TEXT.totalScore}</span>
        <div data-total-score>
          {totalScore ?? TEXT.totalScoreMissing} {TEXT.totalScoreMaximum}
        </div>
        {tone ? <span>{TEXT.scoreBand[tone]}</span> : null}
      </div>
    </div>
  );
};
